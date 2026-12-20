import { cacheLife } from "next/cache";
import type { ResponseCache } from "./cache";
import { createClient, type InfoRequest } from "./client";
import { AuditError, isAuditError, type AuditErrorCode, type AuditErrorDetails } from "./errors";
import { fixtureMode } from "./fixtureMode";
import { candlesSchema } from "./schemas";

/**
 * The live implementation of ResponseCache (ADR 0008): the platform's
 * server-side data cache, through Next's `use cache: remote`.
 *
 * It lives beside cache.ts rather than in it, so the scripts and unit tests
 * that import the disk cache do not load `next/cache`.
 */

/** Spec 07.3 [Plan]: live audits are cached for 10 minutes. */
export const LIVE_CACHE_SECONDS = 600;

/**
 * The lifetime of a cached live result. `expire` must be longer than
 * `revalidate`; one second longer means a result is not served stale.
 */
export const LIVE_CACHE_LIFE = {
  stale: 300,
  revalidate: LIVE_CACHE_SECONDS,
  expire: LIVE_CACHE_SECONDS + 1,
} as const;

/**
 * [Proposed] A rate-limit or upstream failure is held for at most this long,
 * so a struggling upstream is not hit again by every reload. It is also the
 * `Retry-After` value ("Try again in a minute", spec 05.6).
 */
export const TRANSIENT_ERROR_SECONDS = 60;

/**
 * The lifetime of a held failure. Not Next's built-in `seconds` profile: that
 * one revalidates after 1 second, so every reload a second apart would run
 * the whole audit again against an upstream that is already struggling.
 */
export const TRANSIENT_ERROR_LIFE = {
  stale: 30,
  revalidate: TRANSIENT_ERROR_SECONDS,
  expire: TRANSIENT_ERROR_SECONDS + 1,
} as const;

export const TRANSIENT_ERROR_CODES: readonly AuditErrorCode[] = ["rate_limited", "upstream_error"];

type SharedResult =
  | { ok: true; response: unknown }
  | { ok: false; code: AuditErrorCode; message: string; details: AuditErrorDetails };

/**
 * BTC daily candles: one cached response shared by every audit (spec 07.3).
 * `candleEndTime` makes the request identical all day, so the key is stable.
 *
 * Only a response that passed validation is kept for the full lifetime.
 * Failures are returned as values, because an error thrown out of a cached
 * function loses its class and code.
 */
async function sharedBtcCandles(key: string): Promise<SharedResult> {
  "use cache: remote";
  const fixtures = fixtureMode();
  const client = fixtures?.client ?? createClient();
  const started = performance.now();
  try {
    const response =
      (await fixtures?.cache.get(key)) ?? (await client.post(JSON.parse(key) as InfoRequest));
    const parsed = candlesSchema.safeParse(response);
    if (!parsed.success) {
      throw new AuditError(
        "upstream_error",
        "Hyperliquid's candleSnapshot response did not match the expected shape.",
        { reason: "shape", requestType: "candleSnapshot" },
      );
    }
    cacheLife(LIVE_CACHE_LIFE);
    console.log(
      JSON.stringify({
        event: "shared_fetch",
        requestType: "candleSnapshot",
        durationMs: Math.round(performance.now() - started),
        upstreamCalls: client.stats.requests,
        errorCode: null,
      }),
    );
    return { ok: true, response };
  } catch (error) {
    if (!isAuditError(error)) throw error;
    cacheLife(TRANSIENT_ERROR_LIFE);
    console.log(
      JSON.stringify({
        event: "shared_fetch",
        requestType: "candleSnapshot",
        durationMs: Math.round(performance.now() - started),
        upstreamCalls: client.stats.requests,
        errorCode: error.code,
        reason: error.details.reason,
        status: error.details.status,
      }),
    );
    return { ok: false, code: error.code, message: error.message, details: error.details };
  }
}

function isSharedRequest(key: string): boolean {
  return (JSON.parse(key) as InfoRequest).type === "candleSnapshot";
}

/**
 * The cache the live route passes to `fetchInputs`.
 *
 * - The BTC candle request is answered read-through from the shared entry
 *   above, so `set` has nothing left to do for it.
 * - Every other request belongs to one address, and the finished report for
 *   that address is what the platform caches (see `src/app/_lib/audit.ts`),
 *   so those responses are not stored a second time.
 */
export const platformCache: ResponseCache = {
  async get(key) {
    // Fixture mode (tests only) answers per-address requests from the recordings.
    if (!isSharedRequest(key)) return fixtureMode()?.cache.get(key);
    const result = await sharedBtcCandles(key);
    if (!result.ok) throw new AuditError(result.code, result.message, result.details);
    return result.response;
  },
  async set() {},
};
