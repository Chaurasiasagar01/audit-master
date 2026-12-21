import { DOLLAR_FEE_TOKENS, FEE_TOKEN_USD, LUCK_CHECK_TOP_FILLS, SPOT_BUY_DIR } from "./constants";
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
  /** Every fee that could be valued in dollars (ADR 0033). */
  feesUsd: number;
  /** The part of `feesUsd` that was not paid in USDC, and the fills it came from. */
  feesOtherTokensUsd: number;
  feesOtherTokensFillCount: number;
  /** Fills whose fee is in a token that could not be valued. Not in `feesUsd`. */
  feesUnconvertedFillCount: number;
  /** Coins whose first retrievable fill starts from a non-zero position (ADR 0014). */
  coinsStartingMidPosition: number;
};

/**
 * A fill's fee in dollars, or null when it cannot be valued (ADR 0033).
 *
 * - Paid in a dollar token: the amount itself.
 * - A spot buy paid in another token: that token is the coin bought, and the
 *   fill's price is in a dollar token, so it is the fee times the price.
 * - Anything else is left alone, not guessed.
 */
export function feeUsd(fill: Fill): number | null {
  const fee = parseDecimal(fill.fee);
  if ((DOLLAR_FEE_TOKENS as readonly string[]).includes(fill.feeToken)) return fee;
  if (fill.dir === SPOT_BUY_DIR) return fee * parseDecimal(fill.px);
  return null;
}

/** Trade-level figures (spec 03.6). Sums run in the order the fills are given. */
export function tradeFigures(fills: Fill[]): TradeFigures {
  const closed: number[] = [];
  let totalClosedPnl = 0;
  let wins = 0;
  let feesUsd = 0;
  let feesOtherTokensUsd = 0;
  let feesOtherTokensFillCount = 0;
  let feesUnconvertedFillCount = 0;
  const firstStartByCoin = new Map<string, number>();

  for (const fill of fills) {
    const closedPnl = parseDecimal(fill.closedPnl);
    if (closedPnl !== 0) {
      closed.push(closedPnl);
      totalClosedPnl += closedPnl;
      if (closedPnl > 0) wins += 1;
    }
    // `fee` already includes any builder fee (ADR 0015).
    const fee = feeUsd(fill);
    if (fee === null) {
      feesUnconvertedFillCount += 1;
    } else {
      feesUsd += fee;
      if (fill.feeToken !== FEE_TOKEN_USD) {
        feesOtherTokensUsd += fee;
        feesOtherTokensFillCount += 1;
      }
    }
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
    feesOtherTokensUsd,
    feesOtherTokensFillCount,
    feesUnconvertedFillCount,
    coinsStartingMidPosition,
  };
}
