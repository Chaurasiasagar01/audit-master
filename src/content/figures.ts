import { type Copy, fromPlan, placeholder } from "./copy";

/**
 * The figures of spec 03.3: label, the ⓘ text, and the definition and limits
 * printed on the method page.
 *
 * The ⓘ texts are the plan's, except "worst period between readings", which
 * the plan does not have. Labels follow the plan's figure names. Definitions
 * and limits restate spec 03 and the ADRs in plain words and are PLACEHOLDERS
 * for Priyansh's method-page wording. Numbers in them come from the engine's
 * constants through slots, so they cannot drift:
 *   {round} {dailyGapHours} {shortDays} {shortFills} {luckTop} {weekDays}
 *   {btcFall} {feeToken} {dollarTokens} {liveFills}
 */
export type FigureKey =
  | "return"
  | "profitUsd"
  | "vsBtc"
  | "worstDrop"
  | "daysUnderwater"
  | "worstWeek"
  | "worstPeriod"
  | "riskAdjustedReturn"
  | "luckCheck"
  | "winRate"
  | "feesUsd"
  | "fundingUsd"
  | "recordLength";

export type FigureText = { label: Copy; info: Copy; definition: Copy; limits: Copy[] };

export const FIGURE_ORDER: readonly FigureKey[] = [
  "return",
  "profitUsd",
  "vsBtc",
  "worstDrop",
  "daysUnderwater",
  "worstWeek",
  "worstPeriod",
  "riskAdjustedReturn",
  "luckCheck",
  "winRate",
  "feesUsd",
  "fundingUsd",
  "recordLength",
];

export const FIGURE_TEXTS: Record<FigureKey, FigureText> = {
  return: {
    label: fromPlan("Return"),
    info: fromPlan("What $100 following this account would be worth now"),
    definition: placeholder(
      "The last value of the return index minus 1. The index starts at 1 at the first reading with a positive account value and chains the return of every step between readings.",
    ),
    limits: [
      placeholder(
        "A deposit or withdrawal inside a step distorts that step, in either direction. See the limits section.",
      ),
      placeholder("PnL from before the first positive reading is not in the return."),
      placeholder(
        "Open positions are valued at current prices, so the return includes gains and losses that are not yet realised.",
      ),
    ],
  },
  profitUsd: {
    label: fromPlan("Profit (USD)"),
    info: fromPlan("Dollars made or lost from trading"),
    definition: placeholder(
      "The last cumulative PnL minus the first, over the whole all-time series, including readings before the record starts. Hyperliquid's PnL is net of fees, includes funding, and counts open positions at current prices.",
    ),
    limits: [
      placeholder(
        "It can disagree in sign with the percentage return, because it also counts the first days of trading that the return index cannot.",
      ),
    ],
  },
  vsBtc: {
    label: fromPlan("vs holding BTC"),
    info: fromPlan("Did it beat simply holding Bitcoin over the same dates?"),
    definition: placeholder(
      "Return minus BTC's price change between the record's first and last reading. The BTC price at a moment is the close of the last Hyperliquid daily candle completed at or before it.",
    ),
    limits: [placeholder("Each end of the BTC price can be up to one day old.")],
  },
  worstDrop: {
    label: fromPlan("Worst drop"),
    info: fromPlan("The biggest fall from a high a follower would have sat through"),
    definition: placeholder(
      "The largest fall of the return index from its running high, measured on the readings.",
    ),
    limits: [
      placeholder(
        "It is a floor. A fall and recovery between two readings is not seen, and older history has readings further apart. The reading spacing is shown beside it.",
      ),
    ],
  },
  daysUnderwater: {
    label: fromPlan("Days underwater"),
    info: fromPlan("Longest stretch spent below a previous high"),
    definition: placeholder(
      "The longest time from a reading that sets a running high of the return index to the next reading at or above it, or to the last reading if it never recovers.",
    ),
    limits: [
      placeholder(
        "It is taken from reading timestamps, so it is only as precise as the reading spacing.",
      ),
    ],
  },
  worstWeek: {
    label: fromPlan("Worst week"),
    info: fromPlan("The single worst 7 days"),
    definition: placeholder(
      "The lowest change of the return index over {weekDays} daily closes (00:00 UTC), inside the most recent stretch where readings are at most {dailyGapHours} hours apart.",
    ),
    limits: [
      placeholder(
        "For an older account it covers recent history only. The dates it covers are shown with it. With fewer than 8 daily closes there is no worst week.",
      ),
    ],
  },
  worstPeriod: {
    label: fromPlan("Worst period between readings"),
    // The plan has no ⓘ text for this figure (spec 03.3: "ⓘ text needed from Priyansh").
    info: placeholder("The worst change between two readings in a row, over the whole record"),
    definition: placeholder(
      "The lowest return of a single step between two consecutive readings, over the whole record, with the two dates.",
    ),
    limits: [
      placeholder(
        "Periods are not the same length: a step can be an hour or two weeks. Shown where the record is not at daily resolution throughout.",
      ),
    ],
  },
  riskAdjustedReturn: {
    label: fromPlan("Risk-adjusted return"),
    info: fromPlan("Return earned per unit of pain"),
    definition: placeholder("Return divided by worst drop."),
    limits: [
      placeholder("It has no value when the worst drop is zero."),
      placeholder(
        "It is only informative for a profitable record: among losing records a deeper drop gives a ratio closer to zero.",
      ),
    ],
  },
  luckCheck: {
    label: fromPlan("Luck check"),
    info: fromPlan("How much of the profit came from its 3 best trades"),
    definition: placeholder(
      "The sum of closed PnL of the {luckTop} best closing fills divided by the closed PnL of all closing fills. A closing fill is a fill whose closed PnL is not zero.",
    ),
    limits: [
      placeholder("It has no value when total closed PnL is zero or negative."),
      placeholder("It covers the retrieved fills only, which can be incomplete."),
    ],
  },
  winRate: {
    label: fromPlan("Win rate and trades"),
    info: fromPlan("How often closed trades made money, and how many there were"),
    definition: placeholder(
      "The share of closing fills with a positive closed PnL, and the number of closing fills.",
    ),
    limits: [
      placeholder(
        "A trade here is a fill, not a position: one order filled in several pieces counts several times. A close at exactly break-even is not counted.",
      ),
      placeholder("It covers the retrieved fills only, which can be incomplete."),
    ],
  },
  feesUsd: {
    label: fromPlan("Fees paid"),
    info: fromPlan("What trading cost"),
    definition: placeholder(
      "The sum of the fee on every retrieved fill, in dollars. Rebates are negative fees, so the figure is net. Builder fees are already inside the fee and are not added again.",
    ),
    limits: [
      placeholder(
        "A fee paid in {dollarTokens} is counted as that many dollars: each is a dollar token, and none is checked against its peg.",
      ),
      placeholder(
        "A spot buy pays its fee in the coin bought. That fee is valued at the price of the same fill. The report says how much of the total came from fees not paid in {feeToken}.",
      ),
      placeholder(
        "A fee in any other token is not valued. The number of such fills is shown, and they are not in the total.",
      ),
    ],
  },
  fundingUsd: {
    label: placeholder("Funding"),
    info: placeholder("What holding positions earned or cost in funding payments"),
    definition: placeholder(
      "The sum of every retrieved funding payment, in dollars: positive when the account received more funding than it paid, negative when it paid more. Funding is read from the first retrieved fill onward.",
    ),
    limits: [
      placeholder(
        "It is already inside the profit and the return, which Hyperliquid reports net of funding. It explains part of them and is not added to them.",
      ),
      placeholder(
        "An audit reads at most {liveFunding} funding payments, the earliest ones, and says when that was not all of them.",
      ),
      placeholder(
        "With no fill there is nothing to read funding from, and the figure is not available.",
      ),
    ],
  },
  recordLength: {
    label: fromPlan("Record length"),
    info: fromPlan("How long it has traded, and whether that includes a bad market"),
    definition: placeholder(
      "Days from the first reading with a positive account value to the last reading. A bad market means BTC fell {btcFall} or more from a peak to a trough, in daily closes, inside those dates.",
    ),
    limits: [
      placeholder(
        "It starts at the first positive reading, which can be up to about a week after the first trade.",
      ),
    ],
  },
};
