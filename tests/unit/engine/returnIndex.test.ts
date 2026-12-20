import { describe, expect, it } from "vitest";
import { buildReturnIndex } from "@/engine/returnIndex";
import type { Reading } from "@/engine/stitch";

const readings = (rows: Array<[number, string | number, number]>): Reading[] =>
  rows.map(([t, accountValue, pnl]) => ({ t, accountValue: String(accountValue), pnl }));

describe("buildReturnIndex", () => {
  it("chains step returns of PnL change over the previous account value", () => {
    const result = buildReturnIndex(
      readings([
        [1, 1000, 0],
        [2, 1100, 100], // +10%
        [3, 990, -10], // −110 / 1100 = −10%
      ]),
    )!;
    expect(result.steps).toEqual([null, 0.1, -0.1]);
    expect(result.index[0]).toBe(1);
    expect(result.index[1]).toBeCloseTo(1.1, 12);
    expect(result.index[2]).toBeCloseTo(0.99, 12);
    expect(result.skippedZeroValue).toBe(0);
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
    )!;
    expect(result.steps).toEqual([null, 0, 0.1, 0]);
    expect(result.index[3]).toBeCloseTo(1.1, 12);
  });

  it("starts the record at the first reading with a positive account value", () => {
    const result = buildReturnIndex(
      readings([
        [1, "0.0", 0],
        [2, "-5", 0],
        [3, 1000, 50],
        [4, 1100, 150],
      ]),
    )!;
    expect(result.readings.map((r) => r.t)).toEqual([3, 4]);
    expect(result.index).toEqual([1, 1.1]);
    // The dropped readings are not skipped steps.
    expect(result.skippedZeroValue).toBe(0);
  });

  it("skips a step whose previous account value is zero or negative, and counts it", () => {
    const result = buildReturnIndex(
      readings([
        [1, 1000, 0],
        [2, "0.0", 100], // +10%, then everything withdrawn
        [3, 500, 150], // previous value 0: skipped
        [4, -1, 150],
        [5, 500, 175], // previous value negative: skipped
        [6, 550, 225], // +10%
      ]),
    )!;
    expect(result.steps).toEqual([null, 0.1, null, 0, null, 0.1]);
    expect(result.skippedZeroValue).toBe(2);
    expect(result.index[2]).toBe(result.index[1]);
    expect(result.index[5]).toBeCloseTo(1.21, 12);
  });

  it("floors a step return below −100%, and the index stays at zero", () => {
    const result = buildReturnIndex(
      readings([
        [1, 1000, 0],
        [2, 500, -16000], // −1600%
        [3, 600, -15900], // +20%, but the index is already 0
      ]),
    )!;
    expect(result.steps).toEqual([null, -1, 0.2]);
    expect(result.floored).toBe(1);
    expect(result.index).toEqual([1, 0, 0]);
  });

  it("does not floor a step of exactly −100%", () => {
    const result = buildReturnIndex(
      readings([
        [1, 1000, 0],
        [2, 1, -1000],
      ]),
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
      ),
    ).toBeNull();
    expect(buildReturnIndex([])).toBeNull();
  });
});
