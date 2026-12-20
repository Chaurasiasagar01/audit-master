import { BTC_FALL_THRESHOLD, DAY_MS, WORST_WEEK_DAYS } from "./constants";
import type { Candle } from "./inputs";
import { parseDecimal } from "./round";

export type DatedValue = { value: number; from: number; to: number };

/** Worst drop: `max over t of (1 − I_t / max_{s≤t} I_s)` (spec 03.3). */
export function worstDrop(index: number[]): number {
  let peak = index[0] ?? 1;
  let worst = 0;
  for (const value of index) {
    if (value > peak) peak = value;
    const drop = 1 - value / peak;
    if (drop > worst) worst = drop;
  }
  return worst;
}

/**
 * Days underwater (spec 03.3): the longest time from a reading at the running
 * peak to the next reading at or above it, or to the last reading if the
 * index never recovers. Only stretches with a reading below the peak count.
 */
export function daysUnderwater(times: number[], index: number[]): number {
  let peak = index[0] ?? 1;
  let peakTime = times[0] ?? 0;
  let below = false;
  let longest = 0;
  for (let i = 1; i < index.length; i += 1) {
    const value = index[i]!;
    const time = times[i]!;
    if (value >= peak) {
      if (below && time - peakTime > longest) longest = time - peakTime;
      peak = value;
      peakTime = time;
      below = false;
    } else {
      below = true;
    }
  }
  const lastTime = times[times.length - 1] ?? peakTime;
  if (below && lastTime - peakTime > longest) longest = lastTime - peakTime;
  return longest / DAY_MS;
}

/** Worst period between readings: the lowest single-step return, with its two dates. */
export function worstPeriod(times: number[], steps: Array<number | null>): DatedValue | null {
  let worst: DatedValue | null = null;
  for (let i = 1; i < steps.length; i += 1) {
    const step = steps[i];
    if (step === null || step === undefined) continue;
    if (worst === null || step < worst.value)
      worst = { value: step, from: times[i - 1]!, to: times[i]! };
  }
  return worst;
}

export type DailyClose = { t: number; index: number };

/**
 * Daily closes inside a span (spec 03.5): for each 00:00 UTC from the span's
 * first reading to its last, the index at the last reading at or before it.
 */
export function dailyCloses(times: number[], index: number[], fromIndex: number): DailyClose[] {
  const closes: DailyClose[] = [];
  const spanStart = times[fromIndex];
  const spanEnd = times[times.length - 1];
  if (spanStart === undefined || spanEnd === undefined) return closes;
  let cursor = fromIndex;
  for (
    let midnight = Math.ceil(spanStart / DAY_MS) * DAY_MS;
    midnight <= spanEnd;
    midnight += DAY_MS
  ) {
    while (cursor + 1 < times.length && times[cursor + 1]! <= midnight) cursor += 1;
    closes.push({ t: midnight, index: index[cursor]! });
  }
  return closes;
}

/**
 * Worst week (spec 03.5): the lowest 7-day change in the daily-close index.
 * Null with fewer than 8 daily closes, or when no 7-day pair has a positive
 * starting index (an index floored to zero has no later change to measure).
 */
export function worstWeek(closes: DailyClose[]): DatedValue | null {
  let worst: DatedValue | null = null;
  for (let d = WORST_WEEK_DAYS; d < closes.length; d += 1) {
    const from = closes[d - WORST_WEEK_DAYS]!;
    const to = closes[d]!;
    if (from.index <= 0) continue;
    const change = to.index / from.index - 1;
    if (worst === null || change < worst.value) worst = { value: change, from: from.t, to: to.t };
  }
  return worst;
}

export type BtcComparison = {
  btcReturn: number;
  includesFall: boolean;
  /** `[candle close time, close]` from the candle pricing the start to the one pricing the end. */
  closes: Array<[number, string]>;
};

/**
 * BTC over the same window (spec 03.4). The price at a time is the close of
 * the last daily candle that closed at or before it, so only completed
 * candles are used. Null when no candle had closed by the record start.
 */
export function btcComparison(candles: Candle[], start: number, end: number): BtcComparison | null {
  let startAt = -1;
  let endAt = -1;
  for (let i = 0; i < candles.length; i += 1) {
    const closeTime = candles[i]!.T;
    if (closeTime <= start) startAt = i;
    if (closeTime <= end) endAt = i;
  }
  if (startAt < 0 || endAt < startAt) return null;

  const window = candles.slice(startAt, endAt + 1);
  const startPrice = parseDecimal(window[0]!.c);
  const endPrice = parseDecimal(window[window.length - 1]!.c);
  if (startPrice <= 0) return null;

  // Compared as `close ≤ peak × (1 − threshold)`, so a fall of exactly 20% counts.
  let peak = startPrice;
  let includesFall = false;
  for (const candle of window) {
    const close = parseDecimal(candle.c);
    if (close > peak) peak = close;
    if (close <= peak * (1 - BTC_FALL_THRESHOLD)) includesFall = true;
  }

  return {
    btcReturn: endPrice / startPrice - 1,
    includesFall,
    closes: window.map((candle) => [candle.T, candle.c]),
  };
}

/** Risk-adjusted return: `Return ÷ Worst drop`; null when the worst drop is zero. */
export function riskAdjustedReturn(totalReturn: number, drop: number): number | null {
  return drop === 0 ? null : totalReturn / drop;
}
