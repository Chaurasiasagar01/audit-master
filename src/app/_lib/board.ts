import { cacheLife } from "next/cache";
import { cache } from "react";
import { METHOD_VERSION, SCHEMA_VERSION } from "@/engine/constants";
import { createClient } from "@/hyperliquid/client";
import { fetchInputs } from "@/hyperliquid/fetchInputs";
import { fixtureMode } from "@/hyperliquid/fixtureMode";
import { platformCache } from "@/hyperliquid/platformCache";
import { listedAgents } from "@/snapshot/agentList";
import {
  type AgentOutcome,
  assembleBoard,
  auditAgent,
  type Board,
  firstUsable,
  isRetryable,
  refreshSlot,
} from "@/snapshot/board";
import { frozenReport } from "@/snapshot/published";
import { siteBudget } from "./budget";

/**
 * The live leaderboard for the home and leaderboard pages (ADR 0025).
 *
 * The pages are static and are regenerated in the background every few
 * minutes, so a visitor never waits for Hyperliquid. A regeneration does
 * not audit the whole list: each address is its own cached unit with its
 * own 3-hour slot (src/snapshot/board.ts), so about one address is due at a
 * time and the rest are read back from the platform's shared cache.
 *
 * For an address whose turn has not come, or whose fetch failed, the board
 * shows the newest figures it has: the previous slot's, then the latest
 * daily copy in the repository. Only when there is none is it named as
 * unavailable.
 */

/** How often the pages are regenerated: `revalidate` of the board. */
export const BOARD_REVALIDATE_SECONDS = 300;
/** `maxDuration` of the pages that show the board: the longest one regeneration may run. */
export const BOARD_MAX_DURATION_SECONDS = 300;
/**
 * A regeneration starts new audits only in its first minute. One audit of a
 * busy vault takes up to BOARD_UNIT_DEADLINE_MS, and the two together must
 * stay under BOARD_MAX_DURATION_SECONDS.
 */
const BOARD_COMPUTE_WINDOW_MS = 60_000;
const BOARD_UNIT_DEADLINE_MS = 220_000;
/**
 * The pace of one audit, in Hyperliquid's rate-limit weight (spec 02). The
 * limit is 1,200 a minute per IP; two regenerations can run side by side,
 * and visitors' live audits share the allowance (see ./budget.ts).
 */
const BOARD_WEIGHT_PER_MINUTE = 500;

const THIRTY_DAYS = 30 * 24 * 60 * 60;
/** A board is never dropped for age alone: an old one, with its time on it, beats a blank page. */
const BOARD_LIFE = {
  stale: 300,
  revalidate: BOARD_REVALIDATE_SECONDS,
  expire: THIRTY_DAYS,
} as const;
/** A finished audit belongs to one address and one slot, so it never changes. */
const UNIT_LIFE = { stale: 300, revalidate: THIRTY_DAYS - 1, expire: THIRTY_DAYS } as const;
/** A deferred or failed audit is gone before the next regeneration, which tries again. */
const UNIT_RETRY_LIFE = { stale: 30, revalidate: 120, expire: 121 } as const;

/**
 * The switch that lets the site audit the list against the live API:
 *
 *   AUDIT_LEADERBOARD=live
 *
 * Set it in the deployment. Without it (local builds, CI) no audit is
 * started, so building the site never calls Hyperliquid by accident
 * (spec 07.4); the board then shows the latest daily copy, if there is one.
 */
export const BOARD_ENV = "AUDIT_LEADERBOARD";

/**
 * Until when the running regeneration may start a new audit. Module state,
 * read inside the cached unit below: a unit that is already cached returns
 * at once whatever this says, and one that is not cached and past the time
 * answers `deferred` instead of fetching. This is how a regeneration tells
 * a cached address from a due one without a cache lookup of its own.
 */
let computeUntil = 0;

async function agentUnit(address: string, slot: number): Promise<AgentOutcome> {
  "use cache: remote";
  // `slot` is part of the cache key: a new slot is a new audit.
  void slot;
  const fixtures = fixtureMode();
  if (
    fixtures === null &&
    (process.env.AUDIT_LEADERBOARD !== "live" || Date.now() >= computeUntil)
  ) {
    cacheLife(UNIT_RETRY_LIFE);
    return { ok: false, code: "deferred" };
  }
  const started = performance.now();
  const client =
    fixtures?.client ??
    createClient({
      weightPerMinute: BOARD_WEIGHT_PER_MINUTE,
      deadlineMs: BOARD_UNIT_DEADLINE_MS,
      budget: siteBudget,
    });
  const now = fixtures?.now() ?? Date.now();
  const outcome = await auditAgent(
    address,
    (subject) => fetchInputs(subject, platformCache, { client, now: () => now }),
    now,
  );
  cacheLife(isRetryable(outcome) ? UNIT_RETRY_LIFE : UNIT_LIFE);
  // One structured log line per audit that ran (spec 07.6). Addresses are public data.
  console.log(
    JSON.stringify({
      event: "leaderboard_audit",
      address,
      slot,
      durationMs: Math.round(performance.now() - started),
      upstreamCalls: client.stats.requests,
      weight: client.stats.weight,
      retries: client.stats.retries,
      errorCode: outcome.ok ? null : outcome.code,
    }),
  );
  return outcome;
}

/** The latest daily copy's report for an address, when this build can draw it. */
function fromDailyCopy(address: string): AgentOutcome | null {
  const copy = frozenReport(address);
  if (copy === null) return null;
  try {
    // A row computed by another method does not belong on this board.
    const { schemaVersion, methodVersion } = JSON.parse(copy.json) as {
      schemaVersion?: unknown;
      methodVersion?: unknown;
    };
    if (schemaVersion !== SCHEMA_VERSION || methodVersion !== METHOD_VERSION) return null;
  } catch {
    return null;
  }
  return {
    ok: true,
    json: copy.json,
    sha256: copy.sha256,
    computedAt: Date.parse(`${copy.snapshotDate}T00:00:00Z`),
  };
}

async function cachedBoard(): Promise<Board | null> {
  "use cache: remote";
  cacheLife(BOARD_LIFE);
  const fixtures = fixtureMode();
  const now = fixtures?.now() ?? Date.now();
  const agents = listedAgents();
  const slots = agents.map((_, index) => refreshSlot(now, index, agents.length));
  // The address whose slot began longest ago goes first: if it is due, it is the most overdue.
  const order = agents.map((_, index) => index).sort((a, b) => slots[a]! - slots[b]! || a - b);

  const outcomes: AgentOutcome[] = [];
  const started = Date.now();
  for (const index of order) {
    const { address } = agents[index]!;
    computeUntil = started + BOARD_COMPUTE_WINDOW_MS;
    const current = await agentUnit(address, slots[index]!);
    const candidates = [current];
    if (isRetryable(current)) {
      // Never audit for a slot that is over: only read it back if it is cached.
      computeUntil = 0;
      candidates.push(await agentUnit(address, slots[index]! - 1));
      const copy = fromDailyCopy(address);
      if (copy !== null) candidates.push(copy);
    }
    outcomes[index] = firstUsable(candidates);
  }
  computeUntil = 0;

  const board = assembleBoard({ agents, outcomes, now });
  const live = fixtures !== null || process.env.AUDIT_LEADERBOARD === "live";
  // Not allowed to audit and nothing saved to show: the site has no board yet.
  return !live && board.leaderboard.listed === 0 ? null : board;
}

/** The board, or null when this build may not compute one and has no daily copy. One call per render. */
export const liveBoard = cache(cachedBoard);
