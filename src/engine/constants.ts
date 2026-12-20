/**
 * Every threshold the engine uses. The method page is generated from this
 * file, so the two cannot drift (spec 05.5). Changing any value changes
 * reports, and needs a METHOD_VERSION bump and a changelog entry (spec 04.6).
 */

/** Changes when the report's shape changes. */
export const SCHEMA_VERSION = 2;
/** Changes when any definition or constant changes. */
export const METHOD_VERSION = "1.1.0";

export const HOUR_MS = 3_600_000;
export const DAY_MS = 86_400_000;

/** Derived figures are rounded to this many decimals in the report. [Plan] */
export const ROUND_DECIMALS = 6;

/** Readings at most this far apart count as daily resolution. [Proposed] (spec 03.1) */
export const DAILY_RESOLUTION_MAX_GAP_HOURS = 36;

/** Windows spliced over `allTime`, coarsest first. [Decided] (ADR 0004) */
export const STITCH_WINDOWS = ["month", "week", "day"] as const;
export const BASE_WINDOW = "allTime";

/** A record is short under this many days, or under this many closing fills. [Plan] */
export const SHORT_RECORD_MIN_DAYS = 30;
export const SHORT_RECORD_MIN_CLOSING_FILLS = 20;

/** Luck check: share of closed PnL from this many best closing fills. [Plan] */
export const LUCK_CHECK_TOP_FILLS = 3;

/** Worst week: change over this many daily closes. [Plan] */
export const WORST_WEEK_DAYS = 7;

/** "Includes a bad market": a peak-to-trough BTC fall of at least this much. [Plan] */
export const BTC_FALL_THRESHOLD = 0.2;

/** Only fees in this token are summed as dollars. [Proposed] (open question 6) */
export const FEE_TOKEN_USD = "USDC";

/** Fill and funding paging (ADR 0014). Page sizes are Hyperliquid's. */
export const FILLS_PAGE_SIZE = 2_000;
export const FUNDING_PAGE_SIZE = 500;
export const LIVE_FILLS_MAX_PAGES = 5;
export const LIVE_FUNDING_MAX_PAGES = 20;
export const SNAPSHOT_FILLS_MAX_PAGES = 100;
export const SNAPSHOT_FUNDING_MAX_PAGES = 400;

/**
 * Ledger paging for the event timeline (ADR 0023). A page of 2,000 was
 * returned [Measured 2026-12-20]; the plan said 500. One budget for the live
 * route and the snapshot, so a leaderboard row and its live audit read the
 * same events.
 */
export const LEDGER_PAGE_SIZE = 2_000;
export const LEDGER_MAX_PAGES = 5;

/** The report lists at most this many events, the latest of those retrieved. Totals cover all. */
export const TIMELINE_EVENTS_MAX = 500;

/** Changes when the shape of leaderboard.json changes (spec 06.3). */
export const LEADERBOARD_SCHEMA_VERSION = 1;

/** Rows of the leaderboard shown on the home page. [Proposed] (spec 05.2) */
export const HOME_LEADERBOARD_ROWS = 10;
