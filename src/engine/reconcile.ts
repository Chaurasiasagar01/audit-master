import { FEE_TOKEN_USD } from "./constants";
import type { Fill, FundingItem } from "./inputs";
import { parseDecimal } from "./round";
import type { Reading } from "./stitch";

export type ReconciliationStatus = "ok" | "mismatch" | "not_checked";

export type Reconciliation = {
  status: ReconciliationStatus;
  expectedUsd: number | null;
  observedUsd: number | null;
};

/** Cumulative PnL at a time, linearly interpolated between readings (spec 03.7). */
export function pnlAt(readings: Reading[], t: number): number {
  const first = readings[0]!;
  const last = readings[readings.length - 1]!;
  if (t <= first.t) return first.pnl;
  if (t >= last.t) return last.pnl;
  for (let i = 1; i < readings.length; i += 1) {
    const right = readings[i]!;
    if (t <= right.t) {
      const left = readings[i - 1]!;
      return left.pnl + ((right.pnl - left.pnl) * (t - left.t)) / (right.t - left.t);
    }
  }
  return last.pnl;
}

/**
 * ADR 0017: every v1 report is `not_checked`. The formula only matches PnL
 * when unrealised PnL is added, the fills are complete and no spot is held,
 * none of which a report can establish. A later rule replaces this function.
 */
export function reconciliationStatus(
  _expectedUsd: number | null,
  _observedUsd: number | null,
): ReconciliationStatus {
  return "not_checked";
}

/**
 * Reconciliation numbers (spec 03.7), from the first retrieved fill to the
 * last reading: `expected = Σ closedPnl − Σ fees + Σ funding`, and
 * `observed = PnL(end) − PnL(first fill)`. Recorded only when there are
 * fills and both fills and funding were paged to the end.
 */
export function reconcile(
  stitched: Reading[],
  fills: Fill[],
  fillsComplete: boolean,
  funding: FundingItem[],
  fundingComplete: boolean,
): Reconciliation {
  const firstFill = fills[0];
  const last = stitched[stitched.length - 1];
  if (firstFill === undefined || last === undefined || !fillsComplete || !fundingComplete) {
    return { status: reconciliationStatus(null, null), expectedUsd: null, observedUsd: null };
  }
  let expected = 0;
  for (const fill of fills) {
    if (fill.time > last.t) continue;
    expected += parseDecimal(fill.closedPnl);
    if (fill.feeToken === FEE_TOKEN_USD) expected -= parseDecimal(fill.fee);
  }
  for (const item of funding) {
    if (item.time > last.t) continue;
    expected += parseDecimal(item.delta.usdc);
  }
  const observed = last.pnl - pnlAt(stitched, firstFill.time);
  return {
    status: reconciliationStatus(expected, observed),
    expectedUsd: expected,
    observedUsd: observed,
  };
}
