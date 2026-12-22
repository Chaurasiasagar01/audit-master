/**
 * Every threshold the engine uses. The method page is generated from this
 * file, so the two cannot drift (spec 05.5). Changing any value changes
 * reports, and needs a METHOD_VERSION bump and a changelog entry (spec 04.6).
 */

/** Changes when the report's shape changes. */
export const SCHEMA_VERSION = 8;
/** Changes when any definition or constant changes. */
export const METHOD_VERSION = "2.6.0";

export const HOUR_MS = 3_600_000;
export const DAY_MS = 86_400_000;

/** Derived figures are rounded to this many decimals in the report. [Plan] */
export const ROUND_DECIMALS = 6;

/** Readings at most this far apart count as daily resolution. [Proposed] (spec 03.1) */
export const DAILY_RESOLUTION_MAX_GAP_HOURS = 36;

/** Windows spliced over `allTime`, coarsest first. [Decided] (ADR 0004) */
export const STITCH_WINDOWS = ["month", "week", "day"] as const;
export const BASE_WINDOW = "allTime";

/**
 * A step with less money at work than this is skipped: a few cents of PnL on
 * an emptied account is not a return. [Decided 2026-12-20] (ADR 0026)
 */
export const MIN_STEP_CAPITAL_USD = 1;

/**
 * A step is counted as estimated when the money the ledger does not date is
 * more than this share of the money at work. [Proposed] (ADR 0026)
 */
export const FLOW_ESTIMATED_MIN_SHARE = 0.01;

/**
 * A record is flagged, and not ranked, when the profit or loss its return
 * does not see is larger than this share of the account value at the record's
 * first reading (ADR 0037). It is applied twice, separately: to the PnL from
 * before the first reading, and to the PnL of the skipped steps.
 * [Decided by Priyansh, 2026-12-22]
 */
export const PNL_OUTSIDE_RETURN_MAX_SHARE = 0.2;

/** A record is short under this many days, or under this many closing fills. [Plan] */
export const SHORT_RECORD_MIN_DAYS = 30;
export const SHORT_RECORD_MIN_CLOSING_FILLS = 20;

/** Luck check: share of closed PnL from this many best closing fills. [Plan] */
export const LUCK_CHECK_TOP_FILLS = 3;

/** Worst week: change over this many daily closes. [Plan] */
export const WORST_WEEK_DAYS = 7;

/** "Includes a bad market": a peak-to-trough BTC fall of at least this much. [Plan] */
export const BTC_FALL_THRESHOLD = 0.2;

/** The token fees are normally paid in. The reconciliation numbers use fees in this token only. */
export const FEE_TOKEN_USD = "USDC";

/**
 * Fee tokens counted as one dollar each: USDC and the other tokens
 * Hyperliquid's spot pairs are quoted in. [Measured 2026-12-21: all 362
 * pairs are quoted in one of these four] [Proposed] (ADR 0033)
 */
export const DOLLAR_FEE_TOKENS = ["USDC", "USDH", "USDT0", "USDE"] as const;

/**
 * The `dir` of a spot buy. Its fee is charged in the coin bought, so it is
 * worth the fee times the fill price. [Measured] (ADR 0033)
 */
export const SPOT_BUY_DIR = "Buy";

/** Fill and funding paging (ADR 0014). Page sizes are Hyperliquid's. */
export const FILLS_PAGE_SIZE = 2_000;
export const FUNDING_PAGE_SIZE = 500;
export const LIVE_FILLS_MAX_PAGES = 5;
export const LIVE_FUNDING_MAX_PAGES = 20;

/**
 * Ledger paging for the event timeline (ADR 0023). A page of 2,000 was
 * returned [Measured 2026-12-20]; the plan said 500. One budget for the live
 * route and the snapshot, so a leaderboard row and its live audit read the
 * same events.
 */
export const LEDGER_PAGE_SIZE = 2_000;
export const LEDGER_MAX_PAGES = 5;

/**
 * When the budget above runs out, the ledger is read a second time from this
 * long before the end of the current day, so the latest events are known as
 * well as the earliest (ADR 0035). The endpoint cannot be read backwards: it
 * returns the oldest events at or after `startTime` [Measured 2026-12-21].
 */
export const LEDGER_TAIL_WINDOW_MS = 7 * DAY_MS;
/** Pages for that second reading. If it does not reach the end, it is not used. */
export const LEDGER_TAIL_MAX_PAGES = 2;

/** The report lists at most this many events, the latest of those retrieved. Totals cover all. */
export const TIMELINE_EVENTS_MAX = 50;

/**
 * `vaultDetails` lists at most this many followers, the leader among them.
 * [Measured 2026-12-21] A full list means "this many or more" (ADR 0032).
 */
export const VAULT_FOLLOWERS_LIST_MAX = 100;

/** Changes when the shape of leaderboard.json changes (spec 06.3). */
export const LEADERBOARD_SCHEMA_VERSION = 1;

/** Rows of the leaderboard shown on the home page. [Proposed] (spec 05.2) */
export const HOME_LEADERBOARD_ROWS = 10;
