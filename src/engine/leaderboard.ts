import { canonicalJson, compareCodePoints } from "./canonical";
import { LEADERBOARD_SCHEMA_VERSION, METHOD_VERSION } from "./constants";
import { sha256Hex } from "./hash";
import type { SubjectKind } from "./inputs";
import type { Report } from "./report";

/**
 * The leaderboard: ranking and the frozen file (spec 06.3, 06.4, ADR 0006).
 * Pure, like the rest of the engine: a function of the reports and the list.
 */

export type UnrankedReason =
  "not_computable" | "short_record" | "pnl_outside_return" | "zero_worst_drop";

/**
 * [Decided 2026-12-20] When a row has more than one reason to be unranked,
 * the one shown is the first of these that applies: no figures at all, then
 * too little history, then a return that leaves out too much of the profit
 * or loss (ADR 0037; its place in this order is Proposed), then a ratio that
 * cannot be divided.
 */
export const UNRANKED_REASON_PRECEDENCE: readonly UnrankedReason[] = [
  "not_computable",
  "short_record",
  "pnl_outside_return",
  "zero_worst_drop",
];

/** Who says the address is an AI agent, and where (spec 06.1). No source, no label. */
export type AiClaim = { source: string; claimedBy: string };

/** One listed address with its finished report. Name and claim come from the list. */
export type LeaderboardEntry = {
  name: string;
  aiClaim: AiClaim | null;
  report: Report;
  /** SHA-256 of the report's canonical bytes. */
  reportSha256: string;
};

export type LeaderboardRow = {
  /** 1-based; null when unranked. */
  rank: number | null;
  unrankedReason: UnrankedReason | null;
  address: string;
  name: string;
  kind: SubjectKind;
  aiClaim: AiClaim | null;
  reportSha256: string;
  asOf: number;
  return: number | null;
  worstDrop: number | null;
  riskAdjustedReturn: number | null;
  vsBtc: number | null;
  recordDays: number | null;
};

export type Leaderboard = {
  schemaVersion: number;
  methodVersion: string;
  /** `YYYY-MM-DD`, an argument of the snapshot script. The file's only date. */
  snapshotDate: string;
  listed: number;
  rows: LeaderboardRow[];
};

/** Every reason a report cannot be ranked, in precedence order. Empty when it can. */
export function unrankedReasons(report: Report): UnrankedReason[] {
  const applies: Record<UnrankedReason, boolean> = {
    // ADR 0018: floored, or no usable readings at all.
    not_computable: report.flags.some((flag) => flag.code === "not_computable"),
    // Plan: short records carry no rank.
    short_record: report.record.shortRecord,
    // ADR 0037 [Decided by Priyansh, 2026-12-22]: too much of the profit or
    // loss is outside the return for the return to be ranked on.
    pnl_outside_return: report.flags.some(
      (flag) => flag.code === "pnl_before_record" || flag.code === "pnl_in_skipped_steps",
    ),
    // ADR 0006: with a worst drop of zero the ratio is "n/a". A ratio missing
    // for any reason cannot be sorted, so it is never ranked.
    zero_worst_drop: report.figures.riskAdjustedReturn === null,
  };
  return UNRANKED_REASON_PRECEDENCE.filter((reason) => applies[reason]);
}

/** The reason shown on an unranked row, or null for a ranked one. */
export function unrankedReason(report: Report): UnrankedReason | null {
  return unrankedReasons(report)[0] ?? null;
}

function toRow(entry: LeaderboardEntry, reason: UnrankedReason | null): LeaderboardRow {
  const { report } = entry;
  return {
    rank: null,
    unrankedReason: reason,
    address: report.subject.address,
    name: entry.name,
    kind: report.subject.kind,
    aiClaim: entry.aiClaim,
    reportSha256: entry.reportSha256,
    asOf: report.asOf,
    return: report.figures.return,
    worstDrop: report.figures.worstDrop,
    riskAdjustedReturn: report.figures.riskAdjustedReturn,
    vsBtc: report.figures.vsBtc,
    recordDays: report.record.days,
  };
}

const byAddress = (a: LeaderboardRow, b: LeaderboardRow) => compareCodePoints(a.address, b.address);

/**
 * The one ranking rule (spec 06.4, ADR 0006).
 *
 * 1. Ranked rows by riskAdjustedReturn, highest first. The ratio is used as
 *    defined, so a negative return sorts below a positive one by its ratio.
 * 2. Unranked rows after them, with rank null and their reason.
 * 3. Ties, and the whole unranked group, are ordered by address ascending.
 *
 * The order of the entries passed in does not matter.
 */
export function rankRows(entries: readonly LeaderboardEntry[]): LeaderboardRow[] {
  const ranked: LeaderboardRow[] = [];
  const unranked: LeaderboardRow[] = [];
  for (const entry of entries) {
    const reason = unrankedReason(entry.report);
    (reason === null ? ranked : unranked).push(toRow(entry, reason));
  }
  ranked.sort((a, b) => b.riskAdjustedReturn! - a.riskAdjustedReturn! || byAddress(a, b));
  unranked.sort(byAddress);
  return [...ranked.map((row, i) => ({ ...row, rank: i + 1 })), ...unranked];
}

/** leaderboard.json (spec 06.3). No clock: the date is passed in. */
export function buildLeaderboard(
  snapshotDate: string,
  entries: readonly LeaderboardEntry[],
): Leaderboard {
  return {
    schemaVersion: LEADERBOARD_SCHEMA_VERSION,
    methodVersion: METHOD_VERSION,
    snapshotDate,
    listed: entries.length,
    rows: rankRows(entries),
  };
}

/** The canonical bytes of leaderboard.json. */
export function serializeLeaderboard(leaderboard: Leaderboard): string {
  return canonicalJson(leaderboard);
}

/** The snapshot hash: SHA-256 of the canonical leaderboard file (spec 06.5). */
export function hashLeaderboard(serialized: string): string {
  return sha256Hex(serialized);
}
