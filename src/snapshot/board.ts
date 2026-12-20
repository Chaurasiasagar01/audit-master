import type { AuditInputs } from "@/engine/inputs";
import {
  buildLeaderboard,
  hashLeaderboard,
  type Leaderboard,
  type LeaderboardEntry,
  serializeLeaderboard,
} from "@/engine/leaderboard";
import { buildReport, hashReport, type Report, serializeReport } from "@/engine/report";
import { type AuditErrorCode, isAuditError } from "@/hyperliquid/errors";
import type { Agent } from "./agents";

/**
 * The live leaderboard (ADR 0025): the listed addresses, each audited by the
 * same engine as `/a/<address>`, ranked by the one ranking rule.
 *
 * One refresh of the whole list costs more of Hyperliquid's rate limit than
 * one server function may spend (measured 2026-12-20), so the list is
 * refreshed a little at a time: every address has its own 3-hour slot, and
 * the slots are spread evenly, so about one address falls due at a time.
 *
 * Nothing here does I/O or reads a clock: the callers supply both.
 */

/** [Plan, handover of 2026-12-20] "Refresh every 3 hours." */
export const BOARD_REFRESH_MS = 3 * 60 * 60 * 1000;

/**
 * The slot an address is in at a time. A new slot number means the address
 * is due for a new audit. Address `index` of `count` changes slot
 * `index / count` of a period after address 0, so the list never falls due
 * all at once.
 */
export function refreshSlot(
  nowMs: number,
  index: number,
  count: number,
  periodMs: number = BOARD_REFRESH_MS,
): number {
  const offset = count > 0 ? Math.floor((index * periodMs) / count) : 0;
  return Math.floor((nowMs + offset) / periodMs);
}

/**
 * Why a listed address has no figures of its own at this update:
 * an audit error (spec 05.6), a kind that disagrees with the list, or
 * `deferred`: its turn to be computed has not come yet.
 */
export type UnavailableCode = AuditErrorCode | "kind_mismatch" | "deferred";

/** One address's audit, as a value that can be cached. */
export type AgentOutcome =
  | { ok: true; json: string; sha256: string; computedAt: number }
  | { ok: false; code: UnavailableCode };

/** A failure that a later attempt can cure. The others are findings about the address or the list. */
export const RETRYABLE_CODES: readonly UnavailableCode[] = [
  "rate_limited",
  "upstream_error",
  "deferred",
];

export const isRetryable = (outcome: AgentOutcome): boolean =>
  !outcome.ok && RETRYABLE_CODES.includes(outcome.code);

/**
 * Audits one address. An audit error becomes a value; any other error is a
 * fault of ours and is thrown.
 */
export async function auditAgent(
  address: string,
  fetchInputs: (address: string) => Promise<AuditInputs>,
  computedAt: number,
): Promise<AgentOutcome> {
  let inputs: AuditInputs;
  try {
    inputs = await fetchInputs(address);
  } catch (error) {
    if (!isAuditError(error)) throw error;
    return { ok: false, code: error.code };
  }
  const json = serializeReport(buildReport(inputs));
  return { ok: true, json, sha256: hashReport(json), computedAt };
}

/**
 * The outcome shown for an address: the first usable one of its candidates,
 * in the order given (newest first). When none is usable, the first
 * candidate's failure is the reason shown.
 */
export function firstUsable(candidates: readonly AgentOutcome[]): AgentOutcome {
  return (
    candidates.find((outcome) => outcome.ok) ?? candidates[0] ?? { ok: false, code: "deferred" }
  );
}

export type BoardUnavailable = {
  address: string;
  name: string;
  kind: Agent["kind"];
  code: UnavailableCode;
};

export type Board = {
  /** The same shape as a daily copy's leaderboard.json. `snapshotDate` is the UTC day of the update. */
  leaderboard: Leaderboard;
  leaderboardSha256: string;
  /** When this board was put together, in milliseconds. Not part of the hashed leaderboard. */
  updatedAt: number;
  /** When the oldest row on it was computed. Null when it has no rows. */
  oldestAt: number | null;
  /** Listed addresses with no figures this time, in list order. */
  unavailable: BoardUnavailable[];
};

const utcDate = (timestampMs: number): string => new Date(timestampMs).toISOString().slice(0, 10);

/** Ranks the outcomes of the list. `outcomes[i]` belongs to `agents[i]`. */
export function assembleBoard(options: {
  agents: readonly Agent[];
  outcomes: readonly AgentOutcome[];
  now: number;
}): Board {
  const { agents, outcomes, now } = options;
  const entries: LeaderboardEntry[] = [];
  const unavailable: BoardUnavailable[] = [];
  let oldestAt: number | null = null;
  for (const [index, agent] of agents.entries()) {
    const missing = (code: UnavailableCode) =>
      unavailable.push({ address: agent.address, name: agent.name, kind: agent.kind, code });
    const outcome = outcomes[index] ?? { ok: false, code: "deferred" };
    if (!outcome.ok) {
      missing(outcome.code);
      continue;
    }
    const report = JSON.parse(outcome.json) as Report;
    // The kind on the leaderboard is the engine's. A list that disagrees is wrong.
    if (report.subject.address !== agent.address || report.subject.kind !== agent.kind) {
      missing("kind_mismatch");
      continue;
    }
    entries.push({
      name: agent.name,
      aiClaim: agent.aiClaim ?? null,
      report,
      reportSha256: outcome.sha256,
    });
    oldestAt = oldestAt === null ? outcome.computedAt : Math.min(oldestAt, outcome.computedAt);
  }
  const leaderboard = buildLeaderboard(utcDate(now), entries);
  return {
    leaderboard,
    leaderboardSha256: hashLeaderboard(serializeLeaderboard(leaderboard)),
    updatedAt: now,
    oldestAt,
    unavailable,
  };
}
