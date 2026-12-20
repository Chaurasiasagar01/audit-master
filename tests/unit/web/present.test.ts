import { describe, expect, it } from "vitest";
import type { Report } from "@/engine/report";
import { buildReport } from "@/engine/report";
import {
  fill,
  formatGap,
  formatSignedPercent,
  formatSignedPoints,
  formatUsd,
  shortAddress,
} from "@/lib/format";
import {
  belowHigh,
  BTC_RETURN_REASONS,
  figureReason,
  indexUnusable,
  reasonFor,
  underwaterPeriods,
} from "@/lib/present";
import { loadFixtureInputs } from "../../fixtures/replay";
import { DAY, inputs, portfolio, T0 } from "../engine/helpers";

type Readings = Report["series"]["readings"];
const readings = (index: number[]): Readings => index.map((value, i) => [i * 10, "1.0", 0, value]);

describe("underwaterPeriods", () => {
  it("runs from the last reading at the high to the recovery", () => {
    expect(underwaterPeriods(readings([1, 1.2, 1.1, 0.9, 1.2, 1.3]))).toEqual([
      { from: 10, to: 40 },
    ]);
  });
  it("runs to the last reading when the index never recovers", () => {
    expect(underwaterPeriods(readings([1, 0.9, 0.95]))).toEqual([{ from: 0, to: 20 }]);
  });
  it("starts at the last of several readings at the high", () => {
    expect(underwaterPeriods(readings([1, 1, 0.9, 1]))).toEqual([{ from: 10, to: 30 }]);
  });
  it("is empty for a record that never falls, and for no readings", () => {
    expect(underwaterPeriods(readings([1, 1.1, 1.1, 1.2]))).toEqual([]);
    expect(underwaterPeriods([])).toEqual([]);
  });
  it("marks the same readings as the table column", () => {
    expect(belowHigh(readings([1, 1.2, 1.1, 0.9, 1.2, 1.3]))).toEqual([
      false,
      false,
      true,
      true,
      false,
      false,
    ]);
  });
  it("agrees with the engine's days underwater on a recorded account", async () => {
    const report = buildReport(await loadFixtureInputs("account-active"));
    const longest = Math.max(
      ...underwaterPeriods(report.series.readings).map((p) => (p.to - p.from) / 86_400_000),
    );
    expect(longest).toBeCloseTo(report.figures.daysUnderwater!, 5);
  });
});

describe("n/a reasons come from the report's flags", () => {
  it("explains every null figure of a floored record", () => {
    // No recorded account is floored since ADR 0026: a loss larger than the money at work is made up here.
    const report = buildReport(
      inputs({
        portfolio: portfolio([
          [T0, 1000, 0],
          [T0 + DAY, 1000, -5000],
          [T0 + 40 * DAY, 1000, -4900],
        ]),
        ledger: [{ time: T0 + DAY / 2, hash: "0x1", delta: { type: "deposit", usdc: "5000" } }],
      }),
    );
    expect(indexUnusable(report)).toBe(true);
    for (const figure of [
      "return",
      "vsBtc",
      "worstDrop",
      "daysUnderwater",
      "worstWeek",
      "worstPeriod",
      "riskAdjustedReturn",
    ] as const) {
      expect(figureReason(report, figure)).toBe("step_floored");
    }
    expect(figureReason(report, "luckCheck")).toBe("no_closing_fills");
  });
  it("explains the trade figures of a vault with no fills", async () => {
    const report = buildReport(await loadFixtureInputs("vault-hlp"));
    expect(indexUnusable(report)).toBe(false);
    expect(figureReason(report, "winRate")).toBe("no_closing_fills");
    expect(figureReason(report, "luckCheck")).toBe("no_closing_fills");
    expect(reasonFor(report, BTC_RETURN_REASONS)).toBeNull();
  });
});

describe("formatting", () => {
  it("prints signed percents, points and dollars", () => {
    expect(formatSignedPercent(1.480822)).toBe("+148.1%");
    expect(formatSignedPercent(-0.567591)).toBe("−56.8%");
    expect(formatSignedPercent(0)).toBe("0.0%");
    expect(formatSignedPercent(-0.00001)).toBe("0.0%");
    expect(formatSignedPoints(1.75342)).toBe("+175.3");
    expect(formatUsd(42323.189021)).toBe("$42,323.19");
    expect(formatUsd(-750.651572)).toBe("−$750.65");
    expect(formatUsd(-0.001)).toBe("$0.00");
  });
  it("prints gaps in the unit that fits", () => {
    expect(formatGap(0.55)).toBe("33 minutes");
    expect(formatGap(4.333316)).toBe("4.3 hours");
    expect(formatGap(337.6)).toBe("14.1 days");
  });
  it("shortens addresses and fills slots", () => {
    expect(shortAddress("0xb8658b787e988494de815fec7f575cca79ab8980")).toBe("0xb865…8980");
    expect(fill("{a} and {b}", { a: 1 })).toBe("1 and {b}");
  });
});
