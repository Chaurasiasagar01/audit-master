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
  step_floored: {
    label: placeholder("Loss larger than account value in one period"),
    text: placeholder(
      "In {count} period(s) between two readings, the recorded loss was larger than the account value at the start of the period. That nearly always means money was deposited inside the period, not that the account was wiped out. The return index cannot be trusted across such a period, so the figures built on it are not shown.",
    ),
    reason: placeholder("a deposit inside one period breaks the return index"),
  },
  steps_skipped_zero_value: {
    label: placeholder("Periods skipped"),
    text: placeholder(
      "{count} period(s) started with an account value of zero or less. A return cannot be computed for them, so they were skipped and the index left unchanged.",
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
