import type { FlagCode, ShortRecordReason } from "@/engine/report";
import { type Copy, placeholder } from "./copy";

/**
 * Plain-English text for every flag code (spec 04.4: "Every flag code has a
 * plain-English line on the method page"). Typed by `FlagCode`, so a new
 * code does not compile until it has a text.
 *
 * `label` is the badge on the audit page, `text` the sentence beside it and
 * on the method page, `reason` what an "n/a" figure shows.
 * `{count}` and `{window}` are filled from the flag.
 *
 * EVERY STRING HERE IS A PLACEHOLDER for Priyansh's wording.
 */
export type FlagText = { label: Copy; text: Copy; reason: Copy };

export const FLAG_TEXTS: Record<FlagCode, FlagText> = {
  btc_not_available: {
    label: placeholder("No BTC comparison"),
    text: placeholder(
      "No completed BTC daily candle covers the start or the end of this record, so there is no BTC comparison.",
    ),
    reason: placeholder("no BTC price for these dates"),
  },
  fills_capped: {
    label: placeholder("Fills capped"),
    text: placeholder(
      "This account has more fills than a live audit reads. The trade-level figures cover only the earliest fills, over the dates shown.",
    ),
    reason: placeholder("fills capped"),
  },
  fills_start_mid_position: {
    label: placeholder("Fills start mid-position"),
    text: placeholder(
      "For {count} coin(s), the first fill Hyperliquid returns starts from a position that was already open. Earlier fills are missing, so the trade-level figures do not cover every trade.",
    ),
    reason: placeholder("fills incomplete"),
  },
  flows_estimated: {
    label: placeholder("Deposit timing estimated"),
    text: placeholder(
      "In {count} period(s) between two readings, money moved in or out of the account that the ledger events read for this audit do not date. The amount is known from the readings. It is taken to have moved halfway through the period, so the return for those periods is an estimate.",
    ),
    reason: placeholder("deposit timing estimated"),
  },
  no_closing_fills: {
    label: placeholder("No closed trades"),
    text: placeholder(
      "The fills Hyperliquid returns for this address contain no closing fill, so there is no win rate.",
    ),
    reason: placeholder("no closing fills"),
  },
  no_positive_closed_pnl: {
    label: placeholder("No luck check"),
    text: placeholder(
      "Total closed PnL over the retrieved fills is zero or negative, so the share of profit from the 3 best trades has no meaning.",
    ),
    reason: placeholder("closed PnL is not positive"),
  },
  not_computable: {
    label: placeholder("Return figures not computable"),
    text: placeholder(
      "The return-index figures (return, vs BTC, worst drop, days underwater, worst week, worst period, risk-adjusted return) could not be computed for this record. Dollar profit and the trade-level figures are still shown.",
    ),
    reason: placeholder("not computable for this record"),
  },
  pnl_before_record: {
    label: placeholder("Early profit or loss outside the return"),
    text: placeholder(
      "The profit or loss this account made before its first account-value reading is more than 20% of what it held at that reading. That amount is in the dollar profit and not in the percentage return, so the return leaves out too much to be ranked on.",
    ),
    reason: placeholder("early profit or loss outside the return"),
  },
  pnl_in_skipped_steps: {
    label: placeholder("Skipped periods hold a large profit or loss"),
    text: placeholder(
      "The profit or loss made in the skipped periods is more than 20% of what the account held at its first reading. That amount is in the dollar profit and not in the percentage return, so the return leaves out too much to be ranked on.",
    ),
    reason: placeholder("skipped periods hold a large profit or loss"),
  },
  step_floored: {
    label: placeholder("Loss larger than the money at work in one period"),
    text: placeholder(
      "In {count} period(s) between two readings, the recorded loss was larger than the money at work in the account over the period, after counting deposits and withdrawals. The return index cannot be trusted across such a period, so the figures built on it are not shown.",
    ),
    reason: placeholder("a loss larger than the money at work breaks the return index"),
  },
  steps_skipped_low_capital: {
    label: placeholder("Periods skipped"),
    text: placeholder(
      "In {count} period(s) between two readings there was less than $1 at work in the account, either because it was empty or because more was withdrawn inside the period than it started with. A return cannot be computed on that, so those periods were skipped and the index left unchanged. Profit or loss made in them is in the dollar profit and not in the percentage return.",
    ),
    reason: placeholder("periods skipped"),
  },
  stitch_window_skipped: {
    label: placeholder("Coarser history"),
    text: placeholder(
      'The finer "{window}" history did not end at the same moment as the all-time history, so it was not spliced in. Recent readings are further apart than usual.',
    ),
    reason: placeholder("finer history not used"),
  },
  worst_week_not_available: {
    label: placeholder("No worst week"),
    text: placeholder(
      "Fewer than 8 daily closes are available at daily resolution, so there is no worst week.",
    ),
    reason: placeholder("fewer than 8 daily closes"),
  },
  zero_worst_drop: {
    label: placeholder("No risk-adjusted return"),
    text: placeholder(
      "The record never fell from a high, so return divided by worst drop has no value.",
    ),
    reason: placeholder("the record never fell from a high"),
  },
};

/** The leaderboard's word for a row unranked by either of the two flags of ADR 0037. */
export const PNL_OUTSIDE_RETURN_LABEL = placeholder("Return leaves out a large profit or loss");

export const SHORT_RECORD_TEXTS = {
  badge: placeholder("Short record"),
  text: placeholder(
    "Too little history to rank. The figures are shown as they are, and this record gets no leaderboard rank.",
  ),
  reasons: {
    under_30_days: placeholder("under {days} days of record"),
    under_20_closing_fills: placeholder("fewer than {fills} closing fills"),
  } satisfies Record<ShortRecordReason, Copy>,
};

/** Shown when a figure is null and no flag explains it. Should not happen (spec 04.4). */
export const NOT_AVAILABLE_FALLBACK = placeholder("not available");
