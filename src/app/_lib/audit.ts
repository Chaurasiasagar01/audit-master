import { cacheLife } from "next/cache";
import { headers } from "next/headers";
import { cache } from "react";
import { buildReport, hashReport, serializeReport } from "@/engine/report";
import { isAddress } from "@/hyperliquid/address";
import { createClient } from "@/hyperliquid/client";
import { isAuditError } from "@/hyperliquid/errors";
import { fetchInputs } from "@/hyperliquid/fetchInputs";
import { fixtureMode } from "@/hyperliquid/fixtureMode";
import {
  LIVE_CACHE_LIFE,
  LIVE_CACHE_SECONDS,
  platformCache,
  TRANSIENT_ERROR_CODES,
  TRANSIENT_ERROR_LIFE,
  TRANSIENT_ERROR_SECONDS,
} from "@/hyperliquid/platformCache";
import { createVisitorLimiter, createWarmAddresses, visitorKey } from "@/lib/visitorLimit";
import { siteBudget } from "./budget";
import { processWide } from "./processWide";
import { type FallbackResult, type LiveResult, withFrozenFallback } from "@/snapshot/fallback";
import { frozenReport } from "@/snapshot/published";

/**
 * The longest one live audit may spend on Hyperliquid before it gives up
 * with `upstream_error`. A busy account makes up to 33 calls, each with its
 * own 10-second timeout and retries, so without this a slow upstream would
 * run the function until the host kills it, with no JSON error and nothing
 * cached. Kept under AUDIT_MAX_DURATION_SECONDS so our own answer wins.
 */
export const AUDIT_DEADLINE_MS = 45_000;
/** `maxDuration` of every route that runs an audit. */
export const AUDIT_MAX_DURATION_SECONDS = 60;

/**
 * An audit, as a value: the canonical report bytes with their hash, or one
 * of the error codes of spec 05.6. The page, its metadata, the share image
 * and the API route all read this, so they always show the same report.
 *
 * `frozen` is set when the live fetch failed and the report is the one from
 * the published snapshot instead (ADR 0024). `retryAfterSeconds` comes with
 * `too_many_audits`: when the visitor's next audit is available (ADR 0028).
 */
export type AuditResult = FallbackResult & { retryAfterSeconds?: number };

/**
 * Each visitor's allowance of new audits (ADR 0028). Like the weight budget
 * beside it: one per server process, shared by every route it serves.
 */
const visitorLimiter = processWide("visitorLimiter", createVisitorLimiter);
/** The addresses this process knows are answered from the cache just now. */
const warmAddresses = processWide("warmAddresses", createWarmAddresses);

/**
 * Who is waiting for each address, read by the cached function below when it
 * has to run. The visitor is not one of its arguments: an argument is part of
 * the cache key, and a report belongs to an address, not to whoever asked.
 * (Next runs a cached function apart from its caller on purpose, so shared
 * state is the only way in; src/app/_lib/board.ts does the same.)
 */
type Waiting = { visitor: string; charged: boolean };
const waiting = processWide("waiting", () => new Map<string, Waiting[]>());

/** One structured log line per audit that ran (spec 07.6). Addresses are public data. */
function logAudit(entry: {
  address: string;
  durationMs: number;
  upstreamCalls: number;
  retries: number;
  errorCode: string | null;
  reason?: string | undefined;
  /** The upstream HTTP status and the request that failed (spec 05.6: log, not response). */
  status?: number | undefined;
  requestType?: string | undefined;
}): void {
  console.log(JSON.stringify({ event: "audit", ...entry }));
}

/**
 * Runs the engine for one address and caches the finished result per address
 * for 10 minutes in the platform's data cache (ADR 0008). Failures are
 * returned, not thrown: an error thrown out of a cached function loses its
 * code. A rate limit or upstream failure is kept only briefly.
 *
 * Uses node:crypto through the engine, so callers must run on the Node runtime.
 */
async function cachedAudit(address: string): Promise<LiveResult> {
  "use cache: remote";
  const started = performance.now();
  const fixtures = fixtureMode();
  const client =
    fixtures?.client ?? createClient({ deadlineMs: AUDIT_DEADLINE_MS, budget: siteBudget });
  const elapsed = () => Math.round(performance.now() - started);
  // This line is reached only when the report is not in the cache, so only
  // an audit that calls Hyperliquid is taken from a visitor's allowance.
  const asker = waiting.get(address)?.find((entry) => !entry.charged);
  if (asker !== undefined) {
    asker.charged = true;
    visitorLimiter.charge(asker.visitor);
  }
  try {
    const inputs = await fetchInputs(address, platformCache, {
      client,
      now: fixtures?.now ?? Date.now,
    });
    const json = serializeReport(buildReport(inputs));
    cacheLife(LIVE_CACHE_LIFE);
    logAudit({
      address,
      durationMs: elapsed(),
      upstreamCalls: client.stats.requests,
      retries: client.stats.retries,
      errorCode: null,
    });
    return { ok: true, json, sha256: hashReport(json) };
  } catch (error) {
    if (!isAuditError(error)) {
      logAudit({
        address,
        durationMs: elapsed(),
        upstreamCalls: client.stats.requests,
        retries: client.stats.retries,
        errorCode: "internal_error",
        reason: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
    if (TRANSIENT_ERROR_CODES.includes(error.code)) cacheLife(TRANSIENT_ERROR_LIFE);
    else cacheLife(LIVE_CACHE_LIFE);
    logAudit({
      address,
      durationMs: elapsed(),
      upstreamCalls: client.stats.requests,
      retries: client.stats.retries,
      errorCode: error.code,
      reason: error.details.reason,
      status: error.details.status,
      requestType: error.details.requestType,
    });
    return error.details.master === undefined
      ? { ok: false, code: error.code }
      : { ok: false, code: error.code, master: error.details.master };
  }
}

/**
 * One render asks for the same address more than once (the page and its
 * metadata). React's `cache` makes those one call, so a cold address is
 * never fetched twice side by side.
 */
const auditOnce = cache(cachedAudit);

/** Whether the per-visitor limit applies to this visitor. Always, outside the tests. */
function isLimited(visitor: string): boolean {
  const fixtures = fixtureMode();
  return fixtures === null || fixtures.limitedVisitor === visitor;
}

/**
 * The audit for one visitor (ADR 0028). A visitor with no new audit left is
 * refused before anything is looked up, unless this process knows the
 * address is answered from the cache. Otherwise the audit goes ahead, and
 * the cached function takes one from the allowance if it has to run.
 *
 * Wrapped in React's `cache` so the page and its metadata get one decision:
 * without it the second would be judged after the first was charged.
 */
const auditFor = cache(async (address: string, visitor: string): Promise<AuditResult> => {
  const limited = isLimited(visitor);
  if (limited && !warmAddresses.has(address)) {
    const waitMs = visitorLimiter.waitMs(visitor);
    if (waitMs > 0) {
      const retryAfterSeconds = Math.ceil(waitMs / 1_000);
      // No address of the visitor in the log: the host's own request log has it.
      console.log(JSON.stringify({ event: "visitor_limited", address, retryAfterSeconds }));
      return { ok: false, code: "too_many_audits", retryAfterSeconds };
    }
  }
  const entry: Waiting = { visitor, charged: false };
  if (limited) waiting.set(address, [...(waiting.get(address) ?? []), entry]);
  try {
    const live = await auditOnce(address);
    warmAddresses.mark(
      address,
      !live.ok && TRANSIENT_ERROR_CODES.includes(live.code)
        ? TRANSIENT_ERROR_SECONDS
        : LIVE_CACHE_SECONDS,
    );
    return withFrozenFallback(address, live, frozenReport);
  } finally {
    const rest = (waiting.get(address) ?? []).filter((other) => other !== entry);
    if (rest.length === 0) waiting.delete(address);
    else waiting.set(address, rest);
  }
});

/**
 * The one entry point for the page, its metadata, the share image and the
 * API route. A malformed address never reaches the cache.
 *
 * The fallback is applied outside the cache: the failure is still held for
 * its 60 seconds, after which the next visit tries Hyperliquid again.
 *
 * Reads the request's headers to know the visitor (ADR 0028), so it can
 * only be called while a request is being answered.
 */
export async function audit(addressInput: string): Promise<AuditResult> {
  const trimmed = addressInput.trim();
  if (!isAddress(trimmed)) return { ok: false, code: "invalid_address" };
  const requestHeaders = await headers();
  return auditFor(
    trimmed.toLowerCase(),
    visitorKey((name) => requestHeaders.get(name)),
  );
}
