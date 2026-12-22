import { FLOW_ESTIMATED_MIN_SHARE, MIN_STEP_CAPITAL_USD } from "./constants";
import type { Flow } from "./flows";
import { parseDecimal } from "./round";
import type { Reading } from "./stitch";

/** How one step was worked out; null at the first reading and for a skipped step. */
export type StepDetail = {
  /** Change in cumulative PnL over the step. */
  pnl: number;
  /** Money moved in (+) or out (−) over the step, from the readings. */
  netFlow: number;
  /** The part of `netFlow` the ledger dates. */
  ledgerFlow: number;
  /** The money at work over the step: what the PnL is divided by. */
  capital: number;
};

export type ReturnIndex = {
  /** The record: readings from the first one with a positive account value. */
  readings: Reading[];
  /** Index value at each record reading; `index[0]` is 1. */
  index: number[];
  /**
   * Step return into each reading; `steps[0]` is null (no step), and a
   * skipped step is null. A floored step holds −1.
   */
  steps: Array<number | null>;
  /** The working of each step; `details[0]` is null. A skipped step keeps its working. */
  details: Array<StepDetail | null>;
  /** Steps skipped because the money at work was under MIN_STEP_CAPITAL_USD. */
  skippedLowCapital: number;
  /** The profit or loss made in those skipped steps: in the dollar profit, not in the index. */
  skippedPnl: number;
  /** Steps in which a material part of the money moved is not dated by the ledger. */
  flowsEstimated: number;
  /** Steps whose return was below −100% and was floored at −100%. */
  floored: number;
};

/**
 * The return index (spec 03.2, ADR 0003 as changed by ADR 0026):
 *
 *   r_t = (PnL_t − PnL_{t−1}) / C_t,   I_0 = 1,   I_t = I_{t−1} × (1 + r_t)
 *
 * `C_t` is the money at work over the step: the account value at its start,
 * plus each deposit and minus each withdrawal inside it, weighted by the share
 * of the step the money was present.
 *
 *   F_t = (AccountValue_t − AccountValue_{t−1}) − (PnL_t − PnL_{t−1})
 *   C_t = AccountValue_{t−1} + Σ w_k × f_k + ½ × (F_t − Σ f_k)
 *   w_k = (t − t_k) / (t − t_{t−1})
 *
 * `F_t` is the money moved over the step, exact from the readings. The ledger
 * dates it (`f_k` at `t_k`, after the step's start and up to its end). Whatever
 * the ledger does not date is taken to have moved halfway through.
 *
 * - The record starts at the first reading with a positive account value.
 * - A step with `C_t` under MIN_STEP_CAPITAL_USD is skipped.
 * - A step return below −1 is floored at −1; the index reaches 0 and stays there.
 *
 * `flows` must be ascending by time. Returns null when no reading has a
 * positive account value.
 */
export function buildReturnIndex(stitched: Reading[], flows: Flow[]): ReturnIndex | null {
  const start = stitched.findIndex((reading) => parseDecimal(reading.accountValue) > 0);
  if (start < 0) return null;

  const readings = stitched.slice(start);
  const index: number[] = [1];
  const steps: Array<number | null> = [null];
  const details: Array<StepDetail | null> = [null];
  let skippedLowCapital = 0;
  let skippedPnl = 0;
  let flowsEstimated = 0;
  let floored = 0;

  // Flows at or before the record start belong to no step.
  let next = 0;
  const startTime = readings[0]!.t;
  while (next < flows.length && flows[next]!.t <= startTime) next += 1;

  for (let i = 1; i < readings.length; i += 1) {
    const previous = readings[i - 1]!;
    const reading = readings[i]!;
    const previousValue = parseDecimal(previous.accountValue);
    const previousIndex = index[i - 1]!;
    const pnl = reading.pnl - previous.pnl;
    const netFlow = parseDecimal(reading.accountValue) - previousValue - pnl;

    const length = reading.t - previous.t;
    let ledgerFlow = 0;
    let weighted = 0;
    while (next < flows.length && flows[next]!.t <= reading.t) {
      const flow = flows[next]!;
      ledgerFlow += flow.usd;
      weighted += (flow.usd * (reading.t - flow.t)) / length;
      next += 1;
    }
    const undated = netFlow - ledgerFlow;
    const capital = previousValue + weighted + undated / 2;
    details.push({ pnl, netFlow, ledgerFlow, capital });

    if (capital < MIN_STEP_CAPITAL_USD) {
      skippedLowCapital += 1;
      skippedPnl += pnl;
      steps.push(null);
      index.push(previousIndex);
      continue;
    }
    if (Math.abs(undated) > FLOW_ESTIMATED_MIN_SHARE * capital) flowsEstimated += 1;

    let stepReturn = pnl / capital;
    if (stepReturn < -1) {
      stepReturn = -1;
      floored += 1;
    }
    steps.push(stepReturn);
    index.push(previousIndex * (1 + stepReturn));
  }

  return {
    readings,
    index,
    steps,
    details,
    skippedLowCapital,
    skippedPnl,
    flowsEstimated,
    floored,
  };
}
