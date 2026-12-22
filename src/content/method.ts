import { type Copy, placeholder } from "./copy";

/**
 * The method page's prose (spec 05.5). The page itself is generated in
 * src/app/method/page.tsx from the engine's constants and flag codes; this
 * file holds the sentences around them.
 *
 * EVERY SENTENCE IS A PLACEHOLDER: the method page is written by Priyansh.
 * The developer's stand-ins restate the specs and ADRs and add nothing.
 * Slots in braces are filled from src/engine/constants.ts.
 */
export const METHOD_TEXT = {
  title: placeholder("Method"),
  contentsLabel: placeholder("On this page"),
  lead: placeholder(
    "Every figure is computed the same way for every address, from public Hyperliquid data only. This page gives every definition and its known limits.",
  ),

  dataHeading: placeholder("Where the data comes from"),
  data: [
    placeholder(
      "Everything comes from Hyperliquid's public info API: the account-value and cumulative-PnL history (portfolio, or vaultDetails for a vault), the fills, the funding payments and BTC daily candles.",
    ),
    placeholder(
      "A vault audit covers the vault's own account, which is what its depositors hold. The leader's address is shown for information only.",
    ),
    placeholder(
      "Agent (API) wallets hold no history. An audit needs the master account or sub-account address.",
    ),
  ],

  readingsHeading: placeholder("Readings and stitching"),
  readings: [
    placeholder(
      "A reading is one timestamped pair of account value and cumulative PnL. Hyperliquid's all-time history gets coarser as an account ages: readings can be two weeks apart.",
    ),
    placeholder(
      "Stitching rule: start with the all-time readings, then for each finer window in turn ({windows}), drop every reading at or after that window's first timestamp and append the window's readings. Each window's PnL is moved onto the all-time basis using the end point all windows share. A window that does not end at the same moment as the all-time history is not used, and the report says so.",
    ),
    placeholder(
      "Reading spacing: every report states the typical (median) and largest gap between its readings, and the date from which readings are at most {dailyGapHours} hours apart. Recent history is seen in finer detail than old history, so two accounts of different ages are not measured at the same resolution.",
    ),
  ],

  indexHeading: placeholder("The return index"),
  index: [
    placeholder(
      "Account value moves when money is deposited or withdrawn, so the figures are built on a return index instead. For each step between two readings, the step return is the change in cumulative PnL divided by the money at work over the step. Chaining (1 + step return) from 1 gives the index.",
    ),
    placeholder(
      "The money at work is the account value at the start of the step, plus each deposit and minus each withdrawal inside the step, counted for the share of the step it was there. A deposit one quarter of the way through a step counts for three quarters of its amount.",
    ),
    placeholder(
      "How much money moved in a step is read from the readings themselves: the change in account value that profit and loss does not explain. The ledger says when it moved. Money that the ledger does not date is taken to have moved halfway through the step, and the report counts those steps.",
    ),
    placeholder("The record starts at the first reading with a positive account value."),
    placeholder(
      "A step with less than ${minCapital} at work is skipped and counted: a few cents of profit or loss on an emptied account is not a return.",
    ),
    placeholder(
      "A step with a loss larger than the money at work cannot be trusted. A record with such a step has no return-index figures: they are shown as not computable.",
    ),
  ],

  figuresHeading: placeholder("The figures"),
  figuresLimitsLabel: placeholder("Limits"),

  shortHeading: placeholder("Short record"),
  short: placeholder(
    "A record is short when it is under {shortDays} days long or has fewer than {shortFills} closing fills. A short record shows its figures with a badge and gets no leaderboard rank.",
  ),

  limitsHeading: placeholder("Known limits"),
  limits: [
    {
      title: placeholder("Deposits and withdrawals inside a step"),
      body: placeholder(
        "A step's return divides its profit or loss by the money at work, which counts each deposit and withdrawal from the moment the ledger dates it. Two things stay approximate. Inside a step, the money is treated as earning evenly over time, so a deposit made just before a sharp move is under- or over-counted. And when the ledger events read for an audit do not date the money that moved (an audit reads at most {ledgerEvents} events, the earliest ones), it is taken to have moved halfway through the step. The report counts those steps. The further apart the readings, the larger both errors. A third case cannot be computed at all: when more is withdrawn inside a step than the account held at its start (a profit made and taken out between two readings), the money at work comes out at nothing or less. That step is skipped and counted, and its profit or loss is in the dollar profit only.",
      ),
    },
    {
      title: placeholder("A vault's follower count"),
      body: placeholder(
        "A follower is an address on Hyperliquid's list for the vault that holds a share worth more than zero. The leader's own share is not counted. Hyperliquid lists at most {followersMax} holders, the leader among them, so for a vault with a full list the count is the least it can be, and is shown with a plus sign. It is the count at the time of the audit, not a history.",
      ),
    },
    {
      title: placeholder("Early PnL"),
      body: placeholder(
        "Hyperliquid's history does not start at the first trade. It starts up to about a week later, and the PnL made before then has no account value to divide by. That PnL is in the dollar profit and not in the percentage return, so the two can disagree, even in sign.",
      ),
    },
    {
      title: placeholder("Fills can be incomplete"),
      body: placeholder(
        "Trade-level figures (luck check, win rate, trades, fees) describe the fills Hyperliquid returns. A live audit reads at most {liveFills} fills, the earliest ones, and says when it stopped there. Even below that, older fills can be missing: a report flags every coin whose first fill starts from an open position. Each report states the dates its fills cover.",
      ),
    },
    {
      title: placeholder("Falls between readings"),
      body: placeholder(
        "Worst drop and days underwater are measured on the readings. A fall that happens and recovers between two readings is not seen.",
      ),
    },
    {
      title: placeholder("Open positions"),
      body: placeholder(
        "Hyperliquid's PnL counts open positions at current prices, so profit and return include gains and losses that are not yet realised.",
      ),
    },
    {
      title: placeholder("BTC prices"),
      body: placeholder(
        "The BTC comparison uses completed daily closes, so each end of the comparison can be up to a day old.",
      ),
    },
    {
      title: placeholder("Fees in other tokens"),
      body: placeholder(
        "Fees are summed in dollars. A fee paid in {dollarTokens} counts as that many dollars; none of these is checked against its peg. A spot buy pays its fee in the coin bought, and that fee is valued at the price of the same fill. A fee in any other token is not valued: those fills are counted and left out of the total. The reconciliation numbers further down use fees paid in {feeToken} only, as they were measured.",
      ),
    },
  ],

  timelineHeading: placeholder("The event timeline"),
  timeline: [
    placeholder(
      "The timeline lists what Hyperliquid's ledger holds for the address besides funding: deposits, withdrawals, transfers, vault deposits and withdrawals, and liquidations. It is there to explain the account-value chart, which moves with money coming in and going out as well as with trading.",
    ),
    placeholder(
      "The return index uses these events for one thing: to date the deposits and withdrawals inside each step. The amounts come from the readings, not from the ledger.",
    ),
    placeholder(
      "An audit reads at most {ledgerEvents} ledger events, starting from the oldest. When there are more, it also reads the events of the last {ledgerTailDays} days, so the report holds the earliest events and the latest ones, and says which stretch between them it did not read. A vault with many followers reaches that limit quickly, because every follower's deposit and withdrawal is an event. If the last {ledgerTailDays} days hold no event, or too many to read, the report holds the earliest events only and says so.",
    ),
    placeholder(
      "The report lists the latest {timelineEvents} of the events it read. Older events are not listed. The totals by kind cover all the events read.",
    ),
    placeholder(
      "Amounts are the dollar values Hyperliquid states. An event with no stated dollar value shows n/a and is counted but not added to a total; a kind with no stated value at all has no total. Hyperliquid's ledger fields are not a published contract: a field this method does not recognise is treated as absent, never guessed.",
    ),
  ],
  timelineKindsLabel: placeholder("Kinds of event"),

  constantsHeading: placeholder("Constants"),
  constantsLead: placeholder(
    "These values are read from the same code the engine runs, so this table cannot differ from what a report was built with.",
  ),
  constantName: placeholder("Constant"),
  constantValue: placeholder("Value"),

  constantUses: {
    methodVersion: placeholder("Changes when any definition or constant changes."),
    schemaVersion: placeholder("Changes when the shape of the report changes."),
    roundDecimals: placeholder("Decimals that derived figures are rounded to."),
    dailyGap: placeholder("Readings at most this far apart count as daily resolution."),
    windows: placeholder("The history windows that are stitched, coarsest first."),
    minCapital: placeholder("A step with less money at work than this is skipped."),
    flowShare: placeholder(
      "A step counts as estimated when the money the ledger does not date is more than this share of the money at work.",
    ),
    shortDays: placeholder("Under this, a record is short."),
    shortFills: placeholder("Under this, a record is short."),
    luckTop: placeholder("Best closing fills in the luck check."),
    weekDays: placeholder("Length of the worst-week window."),
    btcFall: placeholder("A BTC peak-to-trough fall of at least this much is a bad market."),
    feeToken: placeholder(
      "The token fees are normally paid in. The reconciliation numbers use fees in this token only.",
    ),
    dollarTokens: placeholder("A fee paid in one of these tokens is counted as that many dollars."),
    liveFills: placeholder(
      "The most fills an audit reads, on the audit page and on the leaderboard.",
    ),
    followersMax: placeholder(
      "The most holders Hyperliquid lists for a vault, the leader among them.",
    ),
    liveFunding: placeholder(
      "The most funding payments an audit reads, on the audit page and on the leaderboard.",
    ),
    ledger: placeholder("The most ledger events an audit reads, starting from the oldest."),
    ledgerTailWindow: placeholder(
      "When an address has more ledger events than that, the audit also reads its events from this long before the current day.",
    ),
    ledgerTail: placeholder(
      "The most events that second reading takes. If the period holds more, the report keeps the earliest events only.",
    ),
    timelineEvents: placeholder(
      "The most events a report lists. Its totals cover every event read.",
    ),
  },
  /** What stands in for a flag's {count} and {window} on the method page. */
  flagCountSlot: placeholder("one or more"),
  flagWindowSlot: placeholder("week"),

  flagsHeading: placeholder("Flags"),
  flagsLead: placeholder(
    "A report lists a flag for every data-quality issue and for every figure it could not compute.",
  ),

  reconciliationHeading: placeholder("Reconciliation"),
  reconciliation: [
    placeholder(
      "We checked on 20 December 2026 whether the change in Hyperliquid's cumulative PnL equals closed PnL minus fees plus funding, on three accounts and one vault whose fills could be read to the end.",
    ),
    placeholder(
      "Finding: Hyperliquid's PnL is net of fees, includes funding and includes unrealised PnL on open positions. Two of the four records match to within 0.05% once unrealised PnL is added. The other two do not, for known reasons: one received a position without any fill, the other holds spot tokens that arrived by transfer and is missing older perp fills.",
    ),
    placeholder(
      'Because the check only holds when fills are complete and nothing arrived by transfer, v1 reports do not carry a reconciliation verdict. Every report says "not_checked" and records the two numbers when its fills and funding were read to the end.',
    ),
  ],
  reconciliationCaption: placeholder("Day-1 reconciliation, in USD"),

  verifyHeading: placeholder("How to verify a report"),
  verify: [
    placeholder(
      "The downloadable report is a JSON file in a fixed form: UTF-8, object keys sorted, no extra whitespace, derived figures rounded to {round} decimals, values copied from Hyperliquid kept as the strings it returned, and no clock time (its asOf is the time of the last reading).",
    ),
    placeholder(
      "The report hash is the SHA-256 of that file's bytes. It is shown beside the download and sent in the X-Report-SHA256 header of /api/audit. A file cannot contain its own hash, which is why it travels beside the file.",
    ),
    placeholder(
      "To check it, download the file without opening or re-saving it and run the command below. The output must equal the hash on the audit page.",
    ),
    placeholder(
      "Inside the report, inputsHash is the SHA-256 of the raw Hyperliquid responses the report was built from: the role, the history, the fills, the funding payments, the ledger entries behind the event timeline, and the BTC candles. The report also embeds its readings and the BTC daily closes, so the return-index figures can be recomputed from the file alone.",
    ),
    placeholder(
      "A live audit is cached for 10 minutes, and Hyperliquid's history changes as time passes, so a report downloaded later is a different file with a different hash.",
    ),
  ],
  verifyCommand: "shasum -a 256 agent-audit-<address>.json",

  rankingHeading: placeholder("How the leaderboard is ordered"),
  // One line, as ADR 0006 asks.
  rankingRule: placeholder(
    "Ranked rows are sorted by risk-adjusted return (return divided by worst drop), highest first, and ties break by address.",
  ),
  rankingUnranked: placeholder(
    "A row has no rank when its return figures are not computable, when it is a short record, when the profit or loss its return leaves out (from before the first reading, or in the skipped periods) is more than 20% of the account value at the first reading, or when its worst drop is zero, so the ratio cannot be divided. When more than one applies, the first in that order is the reason shown. Unranked rows are listed after the ranked ones, in address order.",
  ),
  // The limit ADR 0006 says this page must state.
  rankingLimit: placeholder(
    "The ratio is only informative for profitable accounts. Among losing accounts it orders oddly: the same loss with a deeper worst drop gives a ratio closer to zero, so it sorts higher.",
  ),
  rankingNotAdvice: placeholder("The order is a sort of past figures. It is not a recommendation."),

  // ADR 0025: the leaderboard is live and a dated copy is saved once a day.
  snapshotHeading: placeholder("How to check the leaderboard against a daily copy"),
  snapshot: [
    placeholder(
      "The leaderboard is recomputed at most every 3 hours, by the same engine as every audit page, over the listed addresses and with the same limits on how much history is read. The page says when it was last updated.",
    ),
    placeholder(
      "Once a day a copy is saved in the repository under data/snapshots: leaderboard.json in the same fixed form as a report, each address's report, and their SHA-256 hashes. A ranking seen on a given day can be checked against that day's copy. Nothing is written onchain.",
    ),
    placeholder(
      "To check a copy, take its folder from the repository and run the commands below. The first must print the hash listed here. The second checks every report file against SHA256SUMS; each row's reportSha256 is the hash of that address's report file.",
    ),
    placeholder(
      "The leaderboard on the site at a given hour and that day's copy are separate runs, so their figures can differ. The audit page a row opens is computed on its own and can differ too.",
    ),
    placeholder(
      "If Hyperliquid cannot be reached when a listed address is audited, the page shows that address's report from the latest daily copy instead, and says so. Its hash is the reportSha256 of its row in that copy.",
    ),
  ],
  snapshotDateLabel: placeholder("Date (UTC)"),
  snapshotHashLabel: placeholder("SHA-256 of leaderboard.json"),
  snapshotCommands: [
    "shasum -a 256 data/snapshots/{date}/leaderboard.json",
    "cd data/snapshots/{date} && shasum -a 256 -c SHA256SUMS",
  ],
  snapshotNone: placeholder("No daily copy has been saved yet."),
  snapshotMore: placeholder("Older copies are in the repository under data/snapshots."),

  changelogHeading: placeholder("Changelog"),
  changelogLead: placeholder(
    "Every change to a definition or a constant is listed here, with the method version it produced. Corrections go here too.",
  ),
  versions: placeholder("Method version {method}, report schema version {schema}."),
} as const;

/**
 * Day-1 reconciliation evidence (spec 02, "Day-1 measurements" [Measured],
 * ADR 0017). Numbers, not wording: copied from the spec.
 */
export const RECONCILIATION_EVIDENCE = {
  columns: [
    "Account A 0xc410…7fa9",
    "Account B 0xb865…8980",
    "Account C 0xc965…c698",
    "Vault 0x8b82…47b8",
  ],
  rows: [
    ["Markets", "perps only", "perps, a few spot buys", "spot and perps", "perps only"],
    ["Window (first fill to last reading)", "284 days", "125 days", "726 days", "178 days"],
    ["Fills / funding items", "3,698 / 313", "728 / 288", "503 / 470", "654 / 905"],
    ["Sum of closed PnL", "−19,862.12", "57,867.92", "43,367.41", "−93,228.41"],
    ["Sum of fees (USDC)", "3,667.23", "606.90", "280.02", "725.55"],
    ["Sum of funding", "2,724.52", "−11,645.54", "3,518.50", "−4,798.33"],
    ["Expected = closed − fees + funding", "−20,804.83", "45,615.48", "46,605.89", "−98,752.29"],
    ["Observed change in all-time PnL", "30,797.51", "42,322.85", "13,466.38", "−101,853.67"],
    ["Residual = observed − expected", "51,602.34", "−3,292.63", "−33,139.51", "−3,101.38"],
    ["Unrealised PnL on open positions", "51,589.87", "0", "−8,740.00 (perps only)", "−3,037.79"],
    ["Left unexplained", "12.47", "−3,292.63", "see text", "−63.59"],
  ],
} as const;

/**
 * The public changelog (spec 04.6). The newest entry's version must equal
 * METHOD_VERSION; a unit test enforces it. Entry wording is a placeholder.
 */
export type ChangelogEntry = { version: string; date: string; changes: Copy[] };

export const CHANGELOG: readonly ChangelogEntry[] = [
  {
    version: "2.6.0",
    date: "2026-12-22",
    changes: [
      placeholder(
        "A record is flagged, and not ranked, when the profit or loss from before its first account-value reading is more than 20% of the account value at that reading. That amount was always in the dollar profit and never in the percentage return.",
      ),
      placeholder(
        "The same limit applies to the profit or loss made in the skipped periods: past 20% of the account value at the first reading, the record is flagged and not ranked.",
      ),
      placeholder(
        "When the percentage return and the dollar profit point in opposite directions, the verdict has a second sentence that gives the dollar figure and says why the two differ.",
      ),
      placeholder(
        "Every report hash changed, because the report has new fields (report schema 8). No figure changed.",
      ),
    ],
  },
  {
    version: "2.5.0",
    date: "2026-12-21",
    changes: [
      placeholder(
        "The event timeline lists the latest 50 events instead of the latest 500. The totals still cover every event read.",
      ),
      placeholder(
        "For an address with more ledger events than an audit reads, the audit now also reads the last 7 days of events, so the timeline shows the latest events and not only the earliest. The report says which stretch it did not read (report schema 7).",
      ),
      placeholder(
        "The return of such an address can change, because the deposits and withdrawals of those 7 days are now dated. Every report hash changed, because the report has a new field. No figure changed for an address whose events were all read before.",
      ),
    ],
  },
  {
    version: "2.4.0",
    date: "2026-12-21",
    changes: [
      placeholder(
        "An audit no longer keeps Hyperliquid's perps-only history (the perpDay, perpWeek, perpMonth and perpAllTime series). No figure was ever computed from it: the audit covers the whole account.",
      ),
      placeholder(
        "inputsHash no longer covers those series, so every report hash changed. No figure changed.",
      ),
    ],
  },
  {
    version: "2.3.0",
    date: "2026-12-21",
    changes: [
      placeholder(
        "Fees paid now counts fees that were not paid in USDC. A fee in USDH, USDT0 or USDE counts as that many dollars, and a spot buy's fee, which is paid in the coin bought, is valued at the fill price. Before, such fills were counted and left out, so the figure was too low for an account that buys spot or trades on a market margined in another dollar token.",
      ),
      placeholder(
        "The report says how much of the total came from such fees, and how many fills could still not be valued (report schema 6). Fees paid changed on every report with such fills; no other figure changed.",
      ),
    ],
  },
  {
    version: "2.2.0",
    date: "2026-12-21",
    changes: [
      placeholder(
        "Added a vault's follower count to its report (report schema 5). Hyperliquid lists at most 100 holders of a vault, so for a larger vault the count is a lower bound and is shown with a plus sign.",
      ),
      placeholder(
        "inputsHash now covers a vault's follower list, so every vault's report hash changed. An account's changed too, because the schema version is part of the report. No figure changed.",
      ),
    ],
  },
  {
    version: "2.1.0",
    date: "2026-12-21",
    changes: [
      placeholder(
        "Added the funding figure: funding received minus funding paid, over the funding payments an audit reads. The report has a new funding section (report schema 4).",
      ),
      placeholder(
        "Every report hash changed, because the report has a new section. No other figure changed.",
      ),
    ],
  },
  {
    version: "2.0.0",
    date: "2026-12-20",
    changes: [
      placeholder(
        "The return index now counts deposits and withdrawals inside a step. A step's profit or loss is divided by the money at work over the step, dated from Hyperliquid's ledger, not by the account value at its start. Before, a deposit followed by a gain made the gain look larger than it was.",
      ),
      placeholder(
        "A step with less than $1 at work is skipped. Before, a few cents of profit on an emptied account could show as a return of many thousand percent.",
      ),
      placeholder(
        "Every figure built on the return index can change: return, vs BTC, worst drop, days underwater, worst week, worst period and risk-adjusted return. New flags: flows_estimated and steps_skipped_low_capital, which replaces steps_skipped_zero_value (report schema 3).",
      ),
    ],
  },
  {
    version: "1.1.0",
    date: "2026-12-20",
    changes: [
      placeholder(
        "Added the event timeline: deposits, withdrawals, transfers and liquidations, read from Hyperliquid's ledger. The report has a new timeline section (report schema 2).",
      ),
      placeholder(
        "inputsHash now covers the ledger entries, so every report hash changed. No figure changed.",
      ),
    ],
  },
  {
    version: "1.0.0",
    date: "2026-12-20",
    changes: [
      placeholder("First published method."),
      placeholder(
        "Before anything was published: inputsHash no longer covers ledger entries (deposits, withdrawals, transfers), because no figure is built from them. No figure changed.",
      ),
    ],
  },
];
