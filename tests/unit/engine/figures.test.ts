import { describe, expect, it } from "vitest";
import {
  btcComparison,
  dailyCloses,
  daysUnderwater,
  riskAdjustedReturn,
  worstDrop,
  worstPeriod,
  worstWeek,
} from "@/engine/figures";
import { candles, DAY, HOUR, T0 } from "./helpers";

const days = (...ds: number[]) => ds.map((d) => T0 + d * DAY);

describe("worstDrop", () => {
  it("is the largest fall from a running peak", () => {
    expect(worstDrop([1, 1.2, 0.9, 1.5, 1.2])).toBeCloseTo(0.25, 12); // 1.2 → 0.9
  });
  it("is zero for a record that never falls", () => {
    expect(worstDrop([1, 1, 1.1, 1.2])).toBe(0);
    expect(worstDrop([1])).toBe(0);
  });
  it("is 1 for an index floored to zero", () => {
    expect(worstDrop([1, 1.3, 0, 0])).toBe(1);
  });
  it("measures a fall from the starting value of 1", () => {
    expect(worstDrop([1, 0.8])).toBeCloseTo(0.2, 12);
  });
});

describe("daysUnderwater", () => {
  it("is the longest stretch from a peak to the next reading at or above it", () => {
    //            peak  below below  back  peak below  back
    const index = [1, 1.2, 1.0, 1.1, 1.2, 1.3, 1.25, 1.3];
    expect(daysUnderwater(days(0, 1, 2, 3, 11, 12, 13, 14), index)).toBe(10); // day 1 → day 11
  });
  it("runs to the last reading when the index never recovers", () => {
    expect(daysUnderwater(days(0, 5, 9, 30), [1, 1.5, 1.2, 1.4])).toBe(25);
  });
  it("is zero for a record that never falls, however far apart its readings are", () => {
    expect(daysUnderwater(days(0, 14, 28), [1, 1.1, 1.2])).toBe(0);
    expect(daysUnderwater(days(0, 14, 28), [1, 1, 1])).toBe(0);
  });
  it("starts the stretch at the last of several readings that sit at the peak", () => {
    // flat at the peak for 100 days, then below for 10
    expect(daysUnderwater(days(0, 50, 100, 105, 110), [1, 1, 1, 0.9, 0.95])).toBe(10);
  });
  it("counts a fall below the starting value", () => {
    expect(daysUnderwater(days(0, 3, 7), [1, 0.9, 1])).toBe(7);
  });
  it("is zero for a single reading", () => {
    expect(daysUnderwater(days(0), [1])).toBe(0);
  });
});

describe("worstPeriod", () => {
  it("is the lowest single step with its two dates", () => {
    expect(worstPeriod(days(0, 1, 2, 3), [null, 0.1, -0.3, -0.1])).toEqual({
      value: -0.3,
      from: T0 + DAY,
      to: T0 + 2 * DAY,
    });
  });
  it("can be a gain when the record never lost", () => {
    expect(worstPeriod(days(0, 1, 2), [null, 0.2, 0.1])?.value).toBe(0.1);
  });
  it("ignores skipped steps and is null when there is no step at all", () => {
    expect(worstPeriod(days(0, 1, 2), [null, null, 0.05])?.value).toBe(0.05);
    expect(worstPeriod(days(0, 1), [null, null])).toBeNull();
    expect(worstPeriod(days(0), [null])).toBeNull();
  });
  it("keeps the earliest of equal worst steps", () => {
    expect(worstPeriod(days(0, 1, 2), [null, -0.1, -0.1])?.to).toBe(T0 + DAY);
  });
});

describe("dailyCloses and worstWeek", () => {
  it("takes the index at the last reading at or before each 00:00 UTC in the span", () => {
    const times = [
      T0 + 6 * HOUR,
      T0 + 20 * HOUR,
      T0 + DAY,
      T0 + DAY + 12 * HOUR,
      T0 + 3 * DAY + HOUR,
    ];
    const index = [1, 1.1, 1.2, 1.3, 1.4];
    expect(dailyCloses(times, index, 0)).toEqual([
      { t: T0 + DAY, index: 1.2 }, // a reading exactly at midnight counts
      { t: T0 + 2 * DAY, index: 1.3 },
      { t: T0 + 3 * DAY, index: 1.3 },
    ]);
  });

  it("only looks inside the span", () => {
    const times = days(0, 14, 15, 16);
    expect(dailyCloses(times, [1, 2, 3, 4], 1).map((c) => c.index)).toEqual([2, 3, 4]);
  });

  it("is the lowest 7-day change, with its dates", () => {
    const index = [1, 1, 1, 1, 1, 1, 1, 0.9, 1.2, 0.6];
    const closes = index.map((value, d) => ({ t: T0 + d * DAY, index: value }));
    expect(worstWeek(closes)).toEqual({ value: 0.6 / 1 - 1, from: T0 + 2 * DAY, to: T0 + 9 * DAY });
  });

  it("is null with fewer than 8 daily closes", () => {
    const closes = Array.from({ length: 7 }, (_, d) => ({ t: T0 + d * DAY, index: 1 - d / 10 }));
    expect(worstWeek(closes)).toBeNull();
    expect(worstWeek([...closes, { t: T0 + 7 * DAY, index: 0.5 }])?.value).toBe(-0.5);
  });

  it("is null when the index is zero throughout, and skips pairs that start at zero", () => {
    const zero = Array.from({ length: 9 }, (_, d) => ({ t: T0 + d * DAY, index: 0 }));
    expect(worstWeek(zero)).toBeNull();
    const mixed = [1, 0, 0, 0, 0, 0, 0, 0, 0].map((value, d) => ({
      t: T0 + d * DAY,
      index: value,
    }));
    expect(worstWeek(mixed)).toEqual({ value: -1, from: T0, to: T0 + 7 * DAY });
  });
});

describe("btcComparison", () => {
  // Candle i opens at T0 + i days and closes 1 ms before T0 + (i + 1) days.
  const series = candles(T0, [100, 110, 80, 120, 150]);

  it("prices each end at the last candle that closed at or before it", () => {
    // start in day 1 → last closed candle is day 0 (100); end in day 4 → day 3 (120)
    const result = btcComparison(series, T0 + DAY + HOUR, T0 + 4 * DAY + HOUR)!;
    expect(result.btcReturn).toBeCloseTo(0.2, 12);
    expect(result.closes).toEqual([
      [T0 + DAY - 1, "100"],
      [T0 + 2 * DAY - 1, "110"],
      [T0 + 3 * DAY - 1, "80"],
      [T0 + 4 * DAY - 1, "120"],
    ]);
  });

  it("does not use a candle that is still open", () => {
    const result = btcComparison(series, T0 + DAY, T0 + 5 * DAY - 2)!; // 2 ms before day 4 closes
    expect(result.closes[result.closes.length - 1]).toEqual([T0 + 4 * DAY - 1, "120"]);
  });

  it("uses a candle that closes exactly at the time", () => {
    const result = btcComparison(series, T0 + DAY - 1, T0 + 2 * DAY - 1)!;
    expect(result.closes).toEqual([
      [T0 + DAY - 1, "100"],
      [T0 + 2 * DAY - 1, "110"],
    ]);
  });

  it("flags a peak-to-trough fall of 20% or more in daily closes inside the window", () => {
    expect(btcComparison(series, T0 + DAY, T0 + 5 * DAY)!.includesFall).toBe(true); // 110 → 80
    expect(btcComparison(candles(T0, [100, 80]), T0 + DAY, T0 + 2 * DAY)!.includesFall).toBe(true); // exactly 20%
    expect(btcComparison(candles(T0, [100, 80.01]), T0 + DAY, T0 + 2 * DAY)!.includesFall).toBe(
      false,
    );
    expect(btcComparison(candles(T0, [100, 110, 120]), T0 + DAY, T0 + 3 * DAY)!.includesFall).toBe(
      false,
    );
  });

  it("is zero when both ends fall in the same candle", () => {
    const result = btcComparison(series, T0 + DAY + 1, T0 + DAY + 2)!;
    expect(result.btcReturn).toBe(0);
    expect(result.closes).toHaveLength(1);
  });

  it("is null when no candle had closed by the start, or there are no candles", () => {
    expect(btcComparison(series, T0 + HOUR, T0 + 3 * DAY)).toBeNull();
    expect(btcComparison([], T0, T0 + DAY)).toBeNull();
  });
});

describe("riskAdjustedReturn", () => {
  it("is return divided by worst drop, and keeps the sign of a loss", () => {
    expect(riskAdjustedReturn(0.12, 0.31)).toBeCloseTo(0.387097, 6);
    expect(riskAdjustedReturn(-0.2, 0.4)).toBe(-0.5);
  });
  it("is null when the worst drop is zero", () => {
    expect(riskAdjustedReturn(0.5, 0)).toBeNull();
  });
});
