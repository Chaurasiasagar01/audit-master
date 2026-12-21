import { describe, expect, it } from "vitest";
import { pnlAt, reconcile } from "@/engine/reconcile";
import { feeUsd, tradeFigures } from "@/engine/trades";
import { fill, fundingItem } from "./helpers";

describe("tradeFigures", () => {
  it("counts a closing fill as any fill with non-zero closedPnl, whatever its dir", () => {
    const figures = tradeFigures([
      fill({ closedPnl: "0.0", dir: "Close Long" }), // break-even close: not counted
      fill({ closedPnl: "5", dir: "Sell" }),
      fill({ closedPnl: "-2", dir: "Close Short" }),
      fill({ closedPnl: "0.0", dir: "Open Long" }),
    ]);
    expect(figures.fillsCount).toBe(4);
    expect(figures.closingFills).toBe(2);
    expect(figures.winRate).toBe(0.5);
  });

  it("has no win rate and no luck check without closing fills", () => {
    const figures = tradeFigures([fill(), fill()]);
    expect(figures.closingFills).toBe(0);
    expect(figures.winRate).toBeNull();
    expect(figures.luckCheck).toBeNull();
    expect(tradeFigures([])).toMatchObject({
      fillsCount: 0,
      fillsFrom: null,
      fillsTo: null,
      feesUsd: 0,
    });
  });

  it("luck check is the 3 largest closed PnLs over total closed PnL", () => {
    const figures = tradeFigures(
      ["10", "-5", "40", "30", "20", "5"].map((closedPnl) => fill({ closedPnl })),
    );
    expect(figures.totalClosedPnl).toBe(100);
    expect(figures.luckCheck).toBe(0.9); // (40 + 30 + 20) / 100
  });

  it("luck check uses all closing fills when there are fewer than 3", () => {
    expect(tradeFigures([fill({ closedPnl: "7" }), fill({ closedPnl: "3" })]).luckCheck).toBe(1);
  });

  it("luck check can exceed 1 when the rest of the fills lost money", () => {
    const figures = tradeFigures(
      ["100", "50", "50", "-150"].map((closedPnl) => fill({ closedPnl })),
    );
    expect(figures.luckCheck).toBe(4);
  });

  it("luck check is null when total closed PnL is zero or negative", () => {
    expect(
      tradeFigures([fill({ closedPnl: "5" }), fill({ closedPnl: "-5" })]).luckCheck,
    ).toBeNull();
    expect(
      tradeFigures([fill({ closedPnl: "5" }), fill({ closedPnl: "-9" })]).luckCheck,
    ).toBeNull();
  });

  it("sums fee over all fills, without adding builderFee, and nets rebates", () => {
    const figures = tradeFigures([
      fill({ fee: "1.5" }),
      fill({ fee: "0.6", builderFee: "0.5" }), // fee already includes the builder fee
      fill({ fee: "-0.1" }), // rebate
    ]);
    expect(figures.feesUsd).toBeCloseTo(2.0, 12);
    expect(figures.feesOtherTokensFillCount).toBe(0);
    expect(figures.feesUnconvertedFillCount).toBe(0);
  });

  describe("fees not paid in USDC (ADR 0033)", () => {
    it("counts a fee in another dollar token as that many dollars, whatever the fill", () => {
      for (const feeToken of ["USDH", "USDT0", "USDE"]) {
        // A perp on a market margined in the token: the price is BTC's, and is not used.
        const perp = fill({ fee: "0.4", feeToken, coin: "hyna:BTC", px: "90000" });
        expect(feeUsd(perp)).toBe(0.4);
      }
      expect(feeUsd(fill({ fee: "0.4", feeToken: "USDH", dir: "Sell", coin: "@254" }))).toBe(0.4);
    });

    it("values a spot buy's fee, paid in the coin bought, at the fill price", () => {
      const buy = fill({ fee: "0.0007", feeToken: "HYPE", dir: "Buy", coin: "@107", px: "59.315" });
      expect(feeUsd(buy)).toBeCloseTo(0.0415205, 12);
    });

    it("does not guess at anything else", () => {
      expect(feeUsd(fill({ fee: "0.002", feeToken: "HYPE", dir: "Open Long" }))).toBeNull();
      expect(
        feeUsd(fill({ fee: "0.002", feeToken: "HYPE", dir: "Sell", coin: "@107" })),
      ).toBeNull();
    });

    it("adds them to the total and says how much of it they are", () => {
      const figures = tradeFigures([
        fill({ fee: "1.5" }),
        fill({ fee: "0.25", feeToken: "USDE", coin: "hyna:BTC" }),
        fill({ fee: "0.01", feeToken: "HYPE", dir: "Buy", coin: "@107", px: "50" }),
        fill({ fee: "0.002", feeToken: "HYPE" }), // a perp fill: cannot be valued
      ]);
      expect(figures.feesUsd).toBeCloseTo(2.25, 12);
      expect(figures.feesOtherTokensUsd).toBeCloseTo(0.75, 12);
      expect(figures.feesOtherTokensFillCount).toBe(2);
      expect(figures.feesUnconvertedFillCount).toBe(1);
    });
  });

  it("reports the period the fills cover", () => {
    expect(
      tradeFigures([fill({ time: 10 }), fill({ time: 20 }), fill({ time: 30 })]),
    ).toMatchObject({
      fillsFrom: 10,
      fillsTo: 30,
    });
  });

  it("counts coins whose first fill starts from a non-zero position", () => {
    const figures = tradeFigures([
      fill({ coin: "BTC", startPosition: "1.0" }),
      fill({ coin: "BTC", startPosition: "0.9" }),
      fill({ coin: "ETH", startPosition: "0.0" }),
      fill({ coin: "ETH", startPosition: "2.0" }),
      fill({ coin: "@107", startPosition: "-3" }),
    ]);
    expect(figures.coinsStartingMidPosition).toBe(2);
  });
});

describe("reconcile", () => {
  const readings = [
    { t: 0, accountValue: "0.0", pnl: 0 },
    { t: 100, accountValue: "1000", pnl: 40 },
    { t: 200, accountValue: "1000", pnl: 100 },
  ];

  it("interpolates PnL linearly between readings and clamps outside them", () => {
    expect(pnlAt(readings, -5)).toBe(0);
    expect(pnlAt(readings, 50)).toBe(20);
    expect(pnlAt(readings, 100)).toBe(40);
    expect(pnlAt(readings, 150)).toBe(70);
    expect(pnlAt(readings, 999)).toBe(100);
  });

  it("records expected = closed − fees + funding and observed = PnL change since the first fill", () => {
    const result = reconcile(
      readings,
      [
        fill({ time: 50, closedPnl: "0.0", fee: "1" }),
        fill({ time: 150, closedPnl: "90", fee: "2" }),
        fill({ time: 160, closedPnl: "5", fee: "0.5", feeToken: "HYPE" }), // non-USDC fee not subtracted
        fill({ time: 250, closedPnl: "1000", fee: "9" }), // after the last reading: outside the window
      ],
      true,
      [fundingItem(60, "-4"), fundingItem(300, "50")],
      true,
    );
    expect(result).toEqual({ status: "not_checked", expectedUsd: 88, observedUsd: 80 });
  });

  it("is not_checked with no numbers when there are no fills or paging was incomplete", () => {
    const empty = { status: "not_checked", expectedUsd: null, observedUsd: null };
    expect(reconcile(readings, [], true, [], true)).toEqual(empty);
    expect(reconcile(readings, [fill({ time: 50 })], false, [], true)).toEqual(empty);
    expect(reconcile(readings, [fill({ time: 50 })], true, [], false)).toEqual(empty);
  });
});
