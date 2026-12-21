import { describe, expect, it } from "vitest";
import { fundingFigures } from "@/engine/funding";
import type { Fill, FundingItem } from "@/engine/inputs";
import { buildReport } from "@/engine/report";
import { loadFixtureInputs } from "../../fixtures/replay";

const fill = { time: 1_000 } as Fill;
const payment = (time: number, usdc: string): FundingItem => ({
  time,
  hash: "0x0",
  delta: { type: "funding", coin: "BTC", usdc, szi: "1", fundingRate: "0.0000125" },
});

describe("fundingFigures (ADR 0030)", () => {
  it("sums what was received and paid, negative when more was paid", () => {
    const figures = fundingFigures(
      [fill],
      [payment(2_000, "-1.5"), payment(3_000, "0.25"), payment(4_000, "-0.75")],
      true,
    );
    expect(figures).toEqual({ netUsd: -2, count: 3, from: 2_000, to: 4_000, capped: false });
  });

  it("is zero, not missing, when funding was read and there was none", () => {
    expect(fundingFigures([fill], [], true)).toEqual({
      netUsd: 0,
      count: 0,
      from: null,
      to: null,
      capped: false,
    });
  });

  it("is missing when there is no fill to read funding from", () => {
    expect(fundingFigures([], [], false)).toEqual({
      netUsd: null,
      count: 0,
      from: null,
      to: null,
      capped: false,
    });
  });

  it("says when the budget ran out", () => {
    expect(fundingFigures([fill], [payment(2_000, "1")], false).capped).toBe(true);
  });
});

describe("the report's funding section", () => {
  it("is the sum of the recorded payments, rounded, and changes no other figure", async () => {
    const inputs = await loadFixtureInputs("account-active");
    const report = buildReport(inputs);
    let sum = 0;
    for (const item of inputs.funding) sum += Number(item.delta.usdc);
    expect(inputs.funding.length).toBeGreaterThan(0);
    expect(report.funding.count).toBe(inputs.funding.length);
    expect(report.funding.netUsd).toBeCloseTo(sum, 6);
    expect(report.funding.capped).toBe(!inputs.fundingComplete);

    // Funding is inside the PnL already: the figure is beside the profit, never in it.
    const without = buildReport({ ...inputs, funding: [] });
    expect(without.figures).toEqual(report.figures);
    expect(without.trades).toEqual(report.trades);
  });
});
