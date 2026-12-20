import { FEE_TOKEN_USD, LUCK_CHECK_TOP_FILLS } from "./constants";
import type { Fill } from "./inputs";
import { parseDecimal } from "./round";

export type TradeFigures = {
  fillsCount: number;
  fillsFrom: number | null;
  fillsTo: number | null;
  /** Fills whose `closedPnl` is not zero (ADR 0005). */
  closingFills: number;
  winRate: number | null;
  luckCheck: number | null;
  totalClosedPnl: number;
  feesUsd: number;
  feesNonUsdcFillCount: number;
  /** Coins whose first retrievable fill starts from a non-zero position (ADR 0014). */
  coinsStartingMidPosition: number;
};

/** Trade-level figures (spec 03.6). Sums run in the order the fills are given. */
export function tradeFigures(fills: Fill[]): TradeFigures {
  const closed: number[] = [];
  let totalClosedPnl = 0;
  let wins = 0;
  let feesUsd = 0;
  let feesNonUsdcFillCount = 0;
  const firstStartByCoin = new Map<string, number>();

  for (const fill of fills) {
    const closedPnl = parseDecimal(fill.closedPnl);
    if (closedPnl !== 0) {
      closed.push(closedPnl);
      totalClosedPnl += closedPnl;
      if (closedPnl > 0) wins += 1;
    }
    // `fee` already includes any builder fee (ADR 0015).
    if (fill.feeToken === FEE_TOKEN_USD) feesUsd += parseDecimal(fill.fee);
    else feesNonUsdcFillCount += 1;
    if (!firstStartByCoin.has(fill.coin)) {
      firstStartByCoin.set(fill.coin, parseDecimal(fill.startPosition));
    }
  }

  let luckCheck: number | null = null;
  if (closed.length > 0 && totalClosedPnl > 0) {
    const best = [...closed].sort((a, b) => b - a).slice(0, LUCK_CHECK_TOP_FILLS);
    let bestSum = 0;
    for (const value of best) bestSum += value;
    luckCheck = bestSum / totalClosedPnl;
  }

  let coinsStartingMidPosition = 0;
  for (const start of firstStartByCoin.values()) if (start !== 0) coinsStartingMidPosition += 1;

  return {
    fillsCount: fills.length,
    fillsFrom: fills[0]?.time ?? null,
    fillsTo: fills[fills.length - 1]?.time ?? null,
    closingFills: closed.length,
    winRate: closed.length === 0 ? null : wins / closed.length,
    luckCheck,
    totalClosedPnl,
    feesUsd,
    feesNonUsdcFillCount,
    coinsStartingMidPosition,
  };
}
