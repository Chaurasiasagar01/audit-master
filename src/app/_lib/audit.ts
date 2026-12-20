import { cacheLife } from "next/cache";
import { cache } from "react";
import { buildReport, hashReport, serializeReport } from "@/engine/report";
import { isAddress } from "@/hyperliquid/address";
import { createClient } from "@/hyperliquid/client";
import { isAuditError } from "@/hyperliquid/errors";
import { fetchInputs } from "@/hyperliquid/fetchInputs";
import { fixtureMode } from "@/hyperliquid/fixtureMode";
import {
  LIVE_CACHE_LIFE,
  platformCache,
  TRANSIENT_ERROR_CODES,
  TRANSIENT_ERROR_LIFE,
} from "@/hyperliquid/platformCache";
import { siteBudget } from "./budget";
import { type FallbackResult, type LiveResult, withFrozenFallback } from "@/snapshot/fallback";
import { frozenReport } from "@/snapshot/published";

/**
 * The longest one live audit may spend on Hyperliquid before it gives up
 * with `upstream_error`. A busy account makes up to 28 calls, each with its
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
 * the published snapshot instead (ADR 0024).
 */
export type AuditResult = FallbackResult;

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

/**
 * The one entry point for the page, its metadata, the share image and the
 * API route. A malformed address never reaches the cache.
 *
 * The fallback is applied outside the cache: the failure is still held for
 * its 60 seconds, after which the next visit tries Hyperliquid again.
 */
export async function audit(addressInput: string): Promise<AuditResult> {
  const trimmed = addressInput.trim();
  if (!isAddress(trimmed)) return { ok: false, code: "invalid_address" };
  const address = trimmed.toLowerCase();
  return withFrozenFallback(address, await auditOnce(address), frozenReport);
}
