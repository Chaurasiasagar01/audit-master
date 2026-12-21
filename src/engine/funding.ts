import type { Fill, FundingItem } from "./inputs";
import { parseDecimal } from "./round";

export type FundingFigures = {
  /**
   * Funding received minus funding paid, in dollars: negative when the
   * account paid more than it received. Null when funding was not read,
   * which is when there is no fill to read it from.
   */
  netUsd: number | null;
  /** Funding payments retrieved. */
  count: number;
  from: number | null;
  to: number | null;
  /** The funding budget ran out: these are the earliest payments, not all of them. */
  capped: boolean;
};

/**
 * Funding as its own figure (spec 03.6, ADR 0030). Funding is read from the
 * first retrieved fill onward (spec 02), so with no fill there is none to
 * sum and the figure is null, not zero. The sum runs in the order given.
 *
 * It is already inside Hyperliquid's PnL: this figure explains part of the
 * profit and is never added to it.
 */
export function fundingFigures(
  fills: Fill[],
  funding: FundingItem[],
  fundingComplete: boolean,
): FundingFigures {
  if (fills.length === 0) return { netUsd: null, count: 0, from: null, to: null, capped: false };
  let netUsd = 0;
  for (const item of funding) netUsd += parseDecimal(item.delta.usdc);
  return {
    netUsd,
    count: funding.length,
    from: funding[0]?.time ?? null,
    to: funding[funding.length - 1]?.time ?? null,
    capped: !fundingComplete,
  };
}
