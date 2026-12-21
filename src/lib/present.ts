import type { FigureKey } from "@/content/figures";
import type { Flag, FlagCode, Report } from "@/engine/report";

/**
 * Pure helpers that turn a report into what the audit page shows. Nothing
 * here computes a figure: figures come from the engine, unchanged.
 */

export function findFlag(report: Report, code: FlagCode): Flag | undefined {
  return report.flags.find((flag) => flag.code === code);
}

/** Flags that can explain a missing figure, most specific first. */
const REASONS: Record<FigureKey, readonly FlagCode[]> = {
  return: ["step_floored", "not_computable"],
  profitUsd: [],
  vsBtc: ["step_floored", "not_computable", "btc_not_available"],
  worstDrop: ["step_floored", "not_computable"],
  daysUnderwater: ["step_floored", "not_computable"],
  worstWeek: ["step_floored", "not_computable", "worst_week_not_available"],
  worstPeriod: ["step_floored", "not_computable"],
  riskAdjustedReturn: ["step_floored", "not_computable", "zero_worst_drop"],
  luckCheck: ["no_closing_fills", "no_positive_closed_pnl"],
  winRate: ["no_closing_fills"],
  feesUsd: [],
  fundingUsd: [],
  recordLength: ["not_computable"],
};

/** BTC's own return is missing either because there is no record or no candle. */
export const BTC_RETURN_REASONS: readonly FlagCode[] = ["btc_not_available", "not_computable"];

/** The flag that explains why a figure is "n/a", or null when no flag on the report does. */
export function reasonFor(report: Report, candidates: readonly FlagCode[]): FlagCode | null {
  for (const code of candidates) {
    if (findFlag(report, code) !== undefined) return code;
  }
  return null;
}

export function figureReason(report: Report, figure: FigureKey): FlagCode | null {
  return reasonFor(report, REASONS[figure]);
}

/** True when the return index of this record cannot be used (ADR 0018, spec 04.4). */
export function indexUnusable(report: Report): boolean {
  return findFlag(report, "not_computable") !== undefined;
}

export type Period = { from: number; to: number };

/**
 * The periods in which the return index sits below its running high, for the
 * chart's shading. Same convention as the engine's days underwater (spec
 * 03.3): a period runs from the last reading at the high to the next reading
 * at or above it, or to the last reading if the index never recovers.
 */
export function underwaterPeriods(readings: Report["series"]["readings"]): Period[] {
  const periods: Period[] = [];
  const first = readings[0];
  if (first === undefined) return periods;
  let peak = first[3];
  let peakTime = first[0];
  let below = false;
  let lastTime = first[0];
  for (let i = 1; i < readings.length; i += 1) {
    const [time, , , index] = readings[i]!;
    lastTime = time;
    if (index >= peak) {
      if (below) periods.push({ from: peakTime, to: time });
      peak = index;
      peakTime = time;
      below = false;
    } else {
      below = true;
    }
  }
  if (below) periods.push({ from: peakTime, to: lastTime });
  return periods;
}

/** For the data table: whether each reading is below the running high of the index. */
export function belowHigh(readings: Report["series"]["readings"]): boolean[] {
  let peak = Number.NEGATIVE_INFINITY;
  return readings.map(([, , , index]) => {
    if (index >= peak) {
      peak = index;
      return false;
    }
    return true;
  });
}
