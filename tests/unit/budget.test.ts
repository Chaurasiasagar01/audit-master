import { describe, expect, it } from "vitest";
import { createWeightBudget } from "@/hyperliquid/budget";

function setup(perMinute = 1200) {
  let time = 1_000_000;
  const budget = createWeightBudget({ perMinute, now: () => time });
  return { budget, advance: (ms: number) => (time += ms) };
}

describe("createWeightBudget (ADR 0027)", () => {
  it("lets a full allowance be spent at once", () => {
    const { budget } = setup();
    for (let i = 0; i < 60; i += 1) expect(budget.take(20, 0)).toBe(0);
    expect(budget.available()).toBe(0);
  });

  it("makes the next caller wait until the allowance covers it", () => {
    const { budget } = setup();
    budget.charge(1200);
    // 20 weight comes back in one second at 1,200 a minute.
    expect(budget.take(20, 5_000)).toBe(1_000);
    expect(budget.available()).toBe(-20);
  });

  it("serves callers in the order they ask: each waits behind the one before", () => {
    const { budget } = setup();
    budget.charge(1200);
    expect(budget.take(20, 60_000)).toBe(1_000);
    expect(budget.take(60, 60_000)).toBe(4_000);
    expect(budget.take(20, 60_000)).toBe(5_000);
  });

  it("refuses, and takes nothing, when the wait is longer than the caller has", () => {
    const { budget } = setup();
    budget.charge(1200);
    expect(budget.take(60, 2_999)).toBeNull();
    expect(budget.available()).toBe(0);
    expect(budget.take(60, 3_000)).toBe(3_000);
  });

  it("comes back evenly over a minute and never above the full allowance", () => {
    const { budget, advance } = setup();
    budget.charge(1200);
    advance(15_000);
    expect(budget.available()).toBe(300);
    advance(45_000);
    expect(budget.available()).toBe(1200);
    advance(600_000);
    expect(budget.available()).toBe(1200);
  });

  it("charges weight learnt from the answer without waiting, into debt if need be", () => {
    const { budget, advance } = setup();
    budget.take(20, 0);
    budget.charge(100); // a full page of fills
    expect(budget.available()).toBe(1080);
    budget.charge(2000);
    expect(budget.available()).toBe(-920);
    advance(46_000);
    expect(budget.available()).toBe(0);
  });

  it("drains what is left on a 429, and keeps a debt", () => {
    const { budget } = setup();
    budget.take(20, 0);
    budget.drain();
    expect(budget.available()).toBe(0);
    budget.charge(50);
    budget.drain();
    expect(budget.available()).toBe(-50);
  });
});
