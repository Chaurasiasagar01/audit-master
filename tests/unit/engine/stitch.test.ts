import { describe, expect, it } from "vitest";
import { resolutionOf, stitchReadings } from "@/engine/stitch";
import { DAY, HOUR, portfolio, T0, window } from "./helpers";

describe("stitchReadings", () => {
  it("splices month, week and day over allTime and rebases their PnL through the shared end", () => {
    const end = T0 + 40 * DAY;
    const result = stitchReadings(
      portfolio(
        [
          [T0, 1000, 0],
          [T0 + 14 * DAY, 1100, 100],
          [T0 + 28 * DAY, 1300, 300],
          [end, 1500, 500],
        ],
        {
          // month PnL restarts at 0; at the end it is 250, so the offset is 500 − 250 = 250
          month: [
            [T0 + 20 * DAY, 1250, 0],
            [T0 + 30 * DAY, 1350, 100],
            [end, 1500, 250],
          ],
          // week: offset 500 − 60 = 440
          week: [
            [T0 + 35 * DAY, 1440, 0],
            [end, 1500, 60],
          ],
          // day: offset 500 − 10 = 490
          day: [
            [T0 + 39.5 * DAY, 1490, 0],
            [end, 1500, 10],
          ],
        },
      ),
    );
    expect(result.skippedWindows).toEqual([]);
    expect(result.readings.map((r) => [(r.t - T0) / DAY, r.accountValue, r.pnl])).toEqual([
      [0, "1000", 0],
      [14, "1100", 100],
      // allTime's day-28 reading is dropped: month starts at day 20
      [20, "1250", 250],
      [30, "1350", 350],
      // month's end reading is dropped: week starts at day 35
      [35, "1440", 440],
      [39.5, "1490", 490],
      [40, "1500", 500],
    ]);
  });

  it("skips a window whose last timestamp differs from allTime's, and reports it", () => {
    const end = T0 + 10 * DAY;
    const result = stitchReadings(
      portfolio(
        [
          [T0, 1000, 0],
          [end, 1100, 100],
        ],
        {
          week: [
            [T0 + 5 * DAY, 1050, 0],
            [end - 1, 1100, 50],
          ],
        },
      ),
    );
    expect(result.skippedWindows).toEqual(["week"]);
    expect(result.readings).toHaveLength(2);
  });

  it("skips a window that is missing or empty", () => {
    const base = portfolio([
      [T0, 1000, 0],
      [T0 + DAY, 1100, 100],
    ]);
    const withoutDay = base.filter(([name]) => name !== "day");
    expect(stitchReadings(withoutDay).skippedWindows).toEqual(["day"]);
    const emptyMonth = base.map(([name, w]) =>
      name === "month"
        ? ([name, window([])] as (typeof base)[number])
        : ([name, w] as (typeof base)[number]),
    );
    expect(stitchReadings(emptyMonth).skippedWindows).toEqual(["month"]);
  });

  it("keeps the account value as the raw string and rounds PnL to 6 decimals", () => {
    const result = stitchReadings(
      portfolio([
        [T0, "0.0", "0.0"],
        [T0 + DAY, "6803885.2221929999", "12.12345678"],
      ]),
    );
    expect(result.readings[1]).toEqual({
      t: T0 + DAY,
      accountValue: "6803885.2221929999",
      pnl: 12.123457,
    });
  });

  it("refuses a portfolio with no allTime readings", () => {
    expect(() => stitchReadings([["allTime", window([])]])).toThrow(/no allTime readings/);
    expect(() => stitchReadings([])).toThrow(/no allTime readings/);
  });
});

describe("resolutionOf", () => {
  it("gives the median and largest gap in hours", () => {
    const r = resolutionOf([0, 10 * HOUR, 40 * HOUR, 60 * HOUR]);
    expect(r.medianGapHours).toBe(20); // gaps 10, 30, 20
    expect(r.maxGapHours).toBe(30);
  });

  it("averages the two middle gaps when their number is even", () => {
    expect(resolutionOf([0, 10 * HOUR, 30 * HOUR]).medianGapHours).toBe(15);
  });

  it("starts the daily-resolution span after the last gap above 36 hours", () => {
    const times = [
      0,
      14 * DAY,
      28 * DAY,
      28 * DAY + 20 * HOUR,
      28 * DAY + 56 * HOUR,
      28 * DAY + 70 * HOUR,
    ];
    expect(resolutionOf(times).dailyResolutionFromIndex).toBe(2);
  });

  it("treats a gap of exactly 36 hours as daily resolution and anything above as not", () => {
    expect(resolutionOf([0, 36 * HOUR]).dailyResolutionFromIndex).toBe(0);
    expect(resolutionOf([0, 36 * HOUR + 1]).dailyResolutionFromIndex).toBe(1);
  });

  it("has no gaps to report for a single reading", () => {
    expect(resolutionOf([5])).toEqual({
      medianGapHours: null,
      maxGapHours: null,
      dailyResolutionFromIndex: 0,
    });
  });
});
