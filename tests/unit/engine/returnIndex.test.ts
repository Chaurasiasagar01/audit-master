import { describe, expect, it } from "vitest";
import type { Flow } from "@/engine/flows";
import { buildReturnIndex } from "@/engine/returnIndex";
import type { Reading } from "@/engine/stitch";

const readings = (rows: Array<[number, string | number, number]>): Reading[] =>
  rows.map(([t, accountValue, pnl]) => ({ t, accountValue: String(accountValue), pnl }));

const NO_FLOWS: Flow[] = [];

describe("buildReturnIndex", () => {
  it("chains step returns of PnL change over the money at work", () => {
    const result = buildReturnIndex(
      readings([
        [1, 1000, 0],
        [2, 1100, 100], // +10%
        [3, 990, -10], // −110 / 1100 = −10%
      ]),
      NO_FLOWS,
    )!;
    expect(result.steps).toEqual([null, 0.1, -0.1]);
    expect(result.index[0]).toBe(1);
    expect(result.index[1]).toBeCloseTo(1.1, 12);
    expect(result.index[2]).toBeCloseTo(0.99, 12);
    expect(result.skippedLowCapital).toBe(0);
    expect(result.flowsEstimated).toBe(0);
    expect(result.floored).toBe(0);
  });

  it("ignores deposits and withdrawals: account value moves, PnL does not", () => {
    const result = buildReturnIndex(
      readings([
        [1, 1000, 0],
        [2, 6000, 0], // deposit of 5000
        [3, 6600, 600], // +10% on 6000
        [4, 600, 600], // withdrawal
      ]),
      NO_FLOWS,
    )!;
    expect(result.steps).toEqual([null, 0, 0.1, 0]);
    expect(result.index[3]).toBeCloseTo(1.1, 12);
  });

  describe("a deposit inside a step (ADR 0026)", () => {
    // $100 at the start. $900 arrives, and the step ends with $1,100: a profit of $100.
    const step = readings([
      [0, 100, 0],
      [100, 1100, 100],
    ]);

    it("counts the deposit for the share of the step it was there", () => {
      // Deposited a quarter of the way through: 100 + 900 × 0.75 = 775 at work.
      const result = buildReturnIndex(step, [{ t: 25, usd: 900 }])!;
      expect(result.details[1]).toEqual({ pnl: 100, netFlow: 900, ledgerFlow: 900, capital: 775 });
      expect(result.steps[1]).toBeCloseTo(100 / 775, 12);
      expect(result.flowsEstimated).toBe(0);
    });

    it("no longer reads the gain as made on the starting value alone", () => {
      // The old formula: 100 / 100 = +100%.
      const result = buildReturnIndex(step, [{ t: 1, usd: 900 }])!;
      expect(result.steps[1]).toBeCloseTo(100 / (100 + 900 * 0.99), 12);
      expect(result.steps[1]!).toBeLessThan(0.11);
    });

    it("gives a deposit at the very end of the step no weight", () => {
      const result = buildReturnIndex(step, [{ t: 100, usd: 900 }])!;
      expect(result.details[1]!.capital).toBe(100);
      expect(result.steps[1]).toBe(1);
    });

    it("takes money the ledger does not date to have moved halfway through, and counts the step", () => {
      const result = buildReturnIndex(step, NO_FLOWS)!;
      expect(result.details[1]).toEqual({ pnl: 100, netFlow: 900, ledgerFlow: 0, capital: 550 });
      expect(result.steps[1]).toBeCloseTo(100 / 550, 12);
      expect(result.flowsEstimated).toBe(1);
    });

    it("dates what the ledger holds and puts only the remainder halfway", () => {
      // The ledger dates 500 of the 900 at t=20: 100 + 500 × 0.8 + 400 / 2 = 700.
      const result = buildReturnIndex(step, [{ t: 20, usd: 500 }])!;
      expect(result.details[1]!.capital).toBe(700);
      expect(result.flowsEstimated).toBe(1);
    });

    it("takes the amount from the readings when the ledger disagrees with them", () => {
      // The ledger says 1,000 came in; the readings say 900. The 100 too many is taken back at mid-step.
      const result = buildReturnIndex(step, [{ t: 50, usd: 1000 }])!;
      expect(result.details[1]!.capital).toBe(100 + 500 - 50);
    });

    it("does not count a step as estimated for a remainder within the tolerance", () => {
      // 5 undated on 775 + 2.5 at work is under 1%.
      const result = buildReturnIndex(
        readings([
          [0, 100, 0],
          [100, 1105, 100],
        ]),
        [{ t: 25, usd: 900 }],
      )!;
      expect(result.details[1]!.capital).toBe(777.5);
      expect(result.flowsEstimated).toBe(0);
    });

    it("weighs a withdrawal the same way: the money was at work until it left", () => {
      // 1,000 at the start, 600 withdrawn three quarters of the way through, 40 lost.
      const result = buildReturnIndex(
        readings([
          [0, 1000, 0],
          [100, 360, -40],
        ]),
        [{ t: 75, usd: -600 }],
      )!;
      expect(result.details[1]!.capital).toBe(1000 - 600 * 0.25);
      expect(result.steps[1]).toBeCloseTo(-40 / 850, 12);
    });

    it("puts a flow in the step that ends at or after it, never in two steps", () => {
      const result = buildReturnIndex(
        readings([
          [0, 100, 0],
          [100, 1000, 0],
          [200, 1000, 0],
        ]),
        [{ t: 100, usd: 900 }],
      )!;
      expect(result.details[1]!.ledgerFlow).toBe(900);
      expect(result.details[2]!.ledgerFlow).toBe(0);
    });

    it("ignores flows at or before the record start", () => {
      const result = buildReturnIndex(step, [
        { t: -5, usd: 100 },
        { t: 0, usd: 50 },
        { t: 25, usd: 900 },
      ])!;
      expect(result.details[1]!.ledgerFlow).toBe(900);
    });
  });

  it("starts the record at the first reading with a positive account value", () => {
    const result = buildReturnIndex(
      readings([
        [1, "0.0", 0],
        [2, "-5", 0],
        [3, 1000, 50],
        [4, 1100, 150],
      ]),
      NO_FLOWS,
    )!;
    expect(result.readings.map((r) => r.t)).toEqual([3, 4]);
    expect(result.index).toEqual([1, 1.1]);
    // The dropped readings are not skipped steps.
    expect(result.skippedLowCapital).toBe(0);
  });

  it("skips a step with less than $1 at work, and counts it", () => {
    const result = buildReturnIndex(
      readings([
        [1, 1000, 0],
        [2, 1100, 100], // +10%
        [3, "0.000003", 100], // everything withdrawn, dated below
        [4, "0.000003", 100.01], // a cent on dust: +333,333% by the old formula
        [5, "0.0", 100.01],
        [6, "-0.5", 100.01],
        [7, "0.000003", 100.01],
      ]),
      [{ t: 3, usd: -1100 }],
    )!;
    expect(result.steps).toEqual([null, 0.1, 0, null, null, null, null]);
    expect(result.skippedLowCapital).toBe(4);
    expect(result.index[6]).toBeCloseTo(1.1, 12);
    // A skipped step keeps its working, for the readings CSV.
    expect(result.details[3]!.capital).toBeLessThan(1);
  });

  it("computes a step that starts empty when money arrives inside it", () => {
    const result = buildReturnIndex(
      readings([
        [0, 1000, 0],
        [100, "0.0", 0],
        [200, 550, 50],
      ]),
      [
        { t: 100, usd: -1000 },
        { t: 100, usd: 0 },
        { t: 150, usd: 500 }, // half the step: 250 at work
      ],
    )!;
    expect(result.steps[2]).toBeCloseTo(0.2, 12);
    expect(result.skippedLowCapital).toBe(0);
  });

  it("floors a step return below −100%, and the index stays at zero", () => {
    const result = buildReturnIndex(
      readings([
        [1, 1000, 0],
        [2, 500, -16000],
        [3, 600, -15900], // a gain, but the index is already 0
      ]),
      [{ t: 1.5, usd: 15500 }],
    )!;
    // 16,000 lost on 1,000 + 15,500 / 2 at work.
    expect(result.steps[1]).toBe(-1);
    expect(result.floored).toBe(1);
    expect(result.index).toEqual([1, 0, 0]);
  });

  it("does not floor a step of exactly −100%", () => {
    const result = buildReturnIndex(
      readings([
        [1, 1000, 0],
        [2, "0.0", -1000],
      ]),
      NO_FLOWS,
    )!;
    expect(result.steps[1]).toBe(-1);
    expect(result.floored).toBe(0);
  });

  it("returns null when no reading has a positive account value", () => {
    expect(
      buildReturnIndex(
        readings([
          [1, "0.0", 0],
          [2, "0.0", 0],
        ]),
        NO_FLOWS,
      ),
    ).toBeNull();
    expect(buildReturnIndex([], NO_FLOWS)).toBeNull();
  });
});
