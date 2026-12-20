import { BASE_WINDOW, DAILY_RESOLUTION_MAX_GAP_HOURS, HOUR_MS, STITCH_WINDOWS } from "./constants";
import type { Portfolio, PortfolioWindow } from "./inputs";
import { parseDecimal, round6 } from "./round";

/** One reading of the stitched series. */
export type Reading = {
  t: number;
  /** Account value, as the string the API returned. */
  accountValue: string;
  /** Cumulative PnL on the `allTime` basis, rounded to 6 decimals. */
  pnl: number;
};

export type StitchResult = {
  readings: Reading[];
  /** Windows that could not be spliced (spec 03.1 precondition). */
  skippedWindows: string[];
};

function windowNamed(portfolio: Portfolio, name: string): PortfolioWindow | undefined {
  return portfolio.find(([windowName]) => windowName === name)?.[1];
}

function toReadings(window: PortfolioWindow, offset: number): Reading[] {
  return window.accountValueHistory.map(([t, accountValue], i) => {
    const pnlPoint = window.pnlHistory[i];
    if (pnlPoint === undefined || pnlPoint[0] !== t) {
      throw new Error("Portfolio window has mismatched account value and PnL readings.");
    }
    return { t, accountValue, pnl: round6(parseDecimal(pnlPoint[1]) + offset) };
  });
}

/**
 * Builds one readings series (spec 03.1, ADR 0004): `allTime`, with `month`,
 * then `week`, then `day` spliced in over the period each covers, their PnL
 * rebased onto the `allTime` basis through the shared end point:
 *
 *   pnl_allTime(t) = pnl_window(t) + (pnl_allTime(end) − pnl_window(end))
 */
export function stitchReadings(portfolio: Portfolio): StitchResult {
  const base = windowNamed(portfolio, BASE_WINDOW);
  if (base === undefined || base.accountValueHistory.length === 0) {
    throw new Error(`Portfolio has no ${BASE_WINDOW} readings.`);
  }
  let readings = toReadings(base, 0);
  const baseEnd = readings[readings.length - 1]!;
  const basePnlEnd = parseDecimal(base.pnlHistory[base.pnlHistory.length - 1]![1]);
  const skippedWindows: string[] = [];

  for (const name of STITCH_WINDOWS) {
    const window = windowNamed(portfolio, name);
    const last = window?.pnlHistory[window.pnlHistory.length - 1];
    if (window === undefined || last === undefined || last[0] !== baseEnd.t) {
      skippedWindows.push(name);
      continue;
    }
    const spliced = toReadings(window, basePnlEnd - parseDecimal(last[1]));
    const from = spliced[0]!.t;
    readings = [...readings.filter((reading) => reading.t < from), ...spliced];
  }

  for (let i = 1; i < readings.length; i += 1) {
    if (readings[i]!.t <= readings[i - 1]!.t) {
      throw new Error("Stitched readings are not strictly increasing in time.");
    }
  }
  return { readings, skippedWindows };
}

export type Resolution = {
  medianGapHours: number | null;
  maxGapHours: number | null;
  /** Position in `times` where the daily-resolution span starts. */
  dailyResolutionFromIndex: number;
};

/**
 * Stated resolution (spec 03.1): the median and largest gap, and the start of
 * the daily-resolution span, which is the longest run of readings ending at
 * the last reading in which every gap is at most 36 hours.
 */
export function resolutionOf(times: number[]): Resolution {
  const gaps: number[] = [];
  for (let i = 1; i < times.length; i += 1) gaps.push(times[i]! - times[i - 1]!);

  let from = times.length - 1;
  while (from > 0 && gaps[from - 1]! <= DAILY_RESOLUTION_MAX_GAP_HOURS * HOUR_MS) from -= 1;

  if (gaps.length === 0) {
    return {
      medianGapHours: null,
      maxGapHours: null,
      dailyResolutionFromIndex: from < 0 ? 0 : from,
    };
  }
  const sorted = [...gaps].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  const median =
    sorted.length % 2 === 1 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2;
  return {
    medianGapHours: median / HOUR_MS,
    maxGapHours: sorted[sorted.length - 1]! / HOUR_MS,
    dailyResolutionFromIndex: from,
  };
}
