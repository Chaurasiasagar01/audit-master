import { type Copy, placeholder } from "./copy";

/**
 * Labels and sentences of the audit page and the home page that the plan
 * does not word. ALL PLACEHOLDERS for Priyansh, except where noted.
 * Slots in braces are filled by the page.
 */
export const AUDIT_UI = {
  pageTitle: placeholder("Audit {address}"),
  /** A listed address: the name from the agent list (ADR 0036). The site's name follows it. */
  pageTitleListed: placeholder("{name}"),
  pageTitleInvalid: placeholder("Audit"),
  kindAccount: placeholder("Account audit"),
  kindVault: placeholder("Vault audit"),
  asOf: placeholder("Data up to {date}"),
  /**
   * Under the verdict, on every report (open question 22; Priyansh,
   * 2026-12-22: "say open positions are valued at current prices"). On the
   * page and not in the verdict, so the report's bytes do not change.
   */
  openPositionsNote: placeholder(
    "Open positions are valued at current prices, so these figures include gains and losses that are not yet realised.",
  ),
  vaultLeader: placeholder("Leader"),
  // ADR 0032: the follower count, and what it is when Hyperliquid's list is full.
  vaultFollowers: placeholder("Followers"),
  vaultFollowersCapped: placeholder(
    "{count}+ (Hyperliquid lists at most {max} holders, so there may be more)",
  ),
  vaultFollowersNone: placeholder("n/a (Hyperliquid sent no follower list)"),
  vaultHeading: placeholder("Vault"),
  notesHeading: placeholder("Notes on this record"),
  figuresHeading: placeholder("Figures"),
  tradesHeading: placeholder("Trades"),
  chartHeading: placeholder("Account value"),
  btcHeading: placeholder("Compared with holding BTC"),
  reportHeading: placeholder("Share and verify"),
  notAvailable: placeholder("n/a"),
  infoButton: placeholder("What is {figure}?"),

  spacing: placeholder(
    "Readings: typically {median} apart, at most {max} apart. Daily or finer since {dailyFrom}.",
  ),
  // Feedback of 2026-12-23: every figure says its period and its base, in
  // this account's own dates and dollars. A line under the figure, and a
  // second paragraph behind its ⓘ.
  returnBasis: placeholder("{from} to {to}, starting from an account value of {start}."),
  profitBasis: placeholder(
    "Whole history up to {to}. Account value: {start} on {from}, {end} on {to}.",
  ),
  vsBtcBasis: placeholder("{from} to {to}. Holding BTC returned {btc}."),
  returnDetail: placeholder(
    "For this account: from {from} to {to}, starting from an account value of {start}.",
  ),
  profitDetail: placeholder(
    "For this account: every profit and loss Hyperliquid has recorded up to {to}. Its account value was {start} on {from} and {end} on {to}. Deposits and withdrawals are not profit, so the profit is not the difference between the two.",
  ),
  vsBtcDetail: placeholder(
    "For this account: from {from} to {to}. It returned {return} and holding BTC returned {btc}.",
  ),
  periodDetail: placeholder("For this account: from {from} to {to}."),
  worstWeekSince: placeholder("since {date}"),
  datedRange: placeholder("{from} to {to}"),
  days: placeholder("{days} days"),
  recordRange: placeholder("{from} to {to}"),
  badMarketYes: placeholder("Includes a BTC fall of {btcFall} or more."),
  badMarketNo: placeholder("Does not include a BTC fall of {btcFall} or more."),
  tradesCount: placeholder("{count} closing fills"),
  // ADR 0033: fees in other tokens, converted where they can be.
  feesOtherTokens: placeholder(
    "Includes {usd} from {count} fill(s) that paid the fee in another token, valued at the fill price.",
  ),
  feesUnconverted: placeholder(
    "{count} fill(s) paid a fee in a token that could not be valued, not counted here.",
  ),
  // ADR 0030: what the funding figure covers. It is inside the profit already.
  fundingCoverage: placeholder("{count} payments, {from} to {to}. Already inside the profit."),
  fundingNone: placeholder("No funding payments since the first fill."),
  fundingNotRead: placeholder("Funding is read from the first fill, and there are no fills."),
  fundingCappedNote: placeholder(
    "The funding budget ran out: these are the earliest {count} payments, not all of them.",
  ),

  fillsCoverage: placeholder("Trade-level figures cover {count} fills, from {from} to {to}."),
  fillsNone: placeholder("Hyperliquid returns no fills for this address."),
  fillsCappedNote: placeholder(
    "The fill budget ran out: these are the earliest {count} fills, not all of them.",
  ),

  chartCaption: placeholder(
    "Account value at each reading. It moves with deposits and withdrawals as well as trading. Points are the actual readings, not smoothed.",
  ),
  chartShading: placeholder("Shaded: the return index is below its previous high."),
  chartNoShading: placeholder("No shading: the return index is not computable for this record."),
  chartLoading: placeholder("The chart needs JavaScript. The same data is in the table below."),
  chartEmpty: placeholder("There are no readings to draw."),
  tableSummary: placeholder("Chart data as a table ({count} readings)"),
  tableDate: placeholder("Date (UTC)"),
  tableValue: placeholder("Account value"),
  tablePnl: placeholder("Cumulative PnL"),
  tableIndex: placeholder("Return index"),
  tableBelow: placeholder("Below previous high"),
  yes: placeholder("yes"),
  no: placeholder("no"),

  btcThis: placeholder("This record"),
  btcBtc: placeholder("Holding BTC"),
  btcDifference: placeholder("Difference"),
  btcDates: placeholder(
    "Both over {from} to {to}. BTC prices are completed daily closes, so each end can be up to a day old.",
  ),
  points: placeholder("{value} points"),

  share: placeholder("Copy link"),
  shareCopied: placeholder("Link copied"),
  shareX: placeholder("Post on X"),
  // ADR 0024: shown above a frozen report that stands in for a failed live audit.
  frozenNotice: placeholder(
    "Hyperliquid could not be reached just now, so this is not a live audit. It is the report saved in the daily leaderboard copy of {date}, and its figures stop there.",
  ),
  frozenRetry: placeholder("Try the live audit again"),
  // ADR 0040: the live audit is still running, and the saved copy is shown meanwhile.
  pendingNotice: placeholder(
    "The live audit is running and takes up to a minute. Meanwhile this is the report saved in the daily leaderboard copy of {date}, and its figures stop there.",
  ),
  pendingAuto: placeholder("This page loads the live audit on its own when it is ready."),
  pendingRetry: placeholder("Load the live audit now"),
  download: placeholder("Download the report (JSON)"),
  hashLabel: placeholder("Report SHA-256"),
  hashHelp: placeholder("How to check this hash"),
  methodLink: placeholder("How every figure is defined"),
} satisfies Record<string, Copy>;

export const HOME_UI = {
  // Plan: the search box label (spec 05.2).
  searchLabel: { text: "Paste a Hyperliquid address or vault", placeholder: false },
  searchButton: placeholder("Audit"),
  // Spec 05.6 sentence for a malformed address.
  searchInvalid: { text: "That doesn't look like a Hyperliquid address.", placeholder: false },
  intro: placeholder(
    "A report card for a Hyperliquid account or vault, built only from its public trading history.",
  ),
  navMethod: placeholder("Method"),
  navLabel: placeholder("Main"),
  skipToContent: placeholder("Skip to content"),
  eyebrow: placeholder("Hyperliquid · public onchain data"),
  searchPending: placeholder("Auditing…"),
} satisfies Record<string, Copy>;
