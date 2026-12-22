import type { WeightBudget } from "./budget";
import { AuditError } from "./errors";

/** Spec 02 [Plan]: one public endpoint, JSON body, no API key. */
export const INFO_URL = "https://api.hyperliquid.xyz/info";

/** Spec 02, fetch rule 5 [Proposed]. */
export const REQUEST_TIMEOUT_MS = 10_000;
/** Spec 02, fetch rule 4 [Proposed]: at most 4 attempts on HTTP 429. */
export const MAX_ATTEMPTS_ON_429 = 4;
/**
 * A body that is not JSON is asked for again up to 3 times, so 4 attempts.
 * [Decided by Priyansh, 2026-12-22: "retry a non-JSON answer up to 3 times"]
 * (ADR 0038). Counted apart from the attempts on 429.
 */
export const MAX_ATTEMPTS_ON_INVALID_JSON = 4;
/** First backoff delay; doubles on each further attempt, with jitter. */
export const BACKOFF_BASE_MS = 500;

export type InfoRequest = { type: string } & Record<string, unknown>;

/**
 * `retries` counts every request sent again, after a 429 or a body that is
 * not JSON. `weight` is the estimated rate-limit weight of the answered
 * requests (see `requestWeight`).
 */
export type ClientStats = { requests: number; retries: number; weight: number };

export type InfoClient = {
  /** POSTs one info request and returns the parsed JSON body, unvalidated. */
  post(body: InfoRequest): Promise<unknown>;
  readonly stats: ClientStats;
};

export type ClientOptions = {
  url?: string;
  timeoutMs?: number;
  maxAttempts?: number;
  /** Attempts on a body that is not JSON. Default MAX_ATTEMPTS_ON_INVALID_JSON. */
  maxAttemptsOnInvalidJson?: number;
  backoffBaseMs?: number;
  fetchImpl?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  /** Source of jitter, in [0, 1). */
  random?: () => number;
  /** Minimum gap between requests, for scripts that make many calls. Default 0. */
  minIntervalMs?: number;
  /**
   * Paces requests by Hyperliquid's rate-limit weight instead of by count:
   * after each answer the client waits long enough that its estimated weight
   * stays under this many a minute. For anything that pages through a busy
   * address, where one full page of fills weighs about six plain requests.
   * Default: no weight pacing.
   */
  weightPerMinute?: number;
  /**
   * An allowance of rate-limit weight shared with other clients (ADR 0027).
   * A request waits until the allowance covers it. When that wait would run
   * past `deadlineMs`, the request fails at once with `rate_limited` (reason
   * `budget`) and Hyperliquid is not called. Default: none.
   */
  budget?: WeightBudget;
  /** The clock used for `minIntervalMs`, `weightPerMinute` and `deadlineMs`. */
  now?: () => number;
  /**
   * A budget for everything this client does, counted from its creation. A
   * request or retry that would start after it fails with `upstream_error`
   * (reason `deadline`). Default: none, for scripts that page to the end.
   */
  deadlineMs?: number;
};

/**
 * The rate-limit weight of one answered info request, as Hyperliquid
 * documents it (spec 02): `userRole` 60, other requests 20, plus extra for
 * the paged types per 20 items returned and for candles per 60. The size of
 * the extra is not published; 1 per step is the estimate used here, and the
 * measured runs of 2026-12-20 are consistent with it.
 */
/** What a request weighs before its answer is known. */
function baseWeight(type: string): number {
  return type === "userRole" ? 60 : 20;
}

export function requestWeight(type: string, items: number): number {
  const base = baseWeight(type);
  if (type === "candleSnapshot") return base + Math.ceil(items / 60);
  if (
    type === "userFillsByTime" ||
    type === "userFunding" ||
    type === "userNonFundingLedgerUpdates"
  ) {
    return base + Math.ceil(items / 20);
  }
  return base;
}

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Exponential backoff with jitter: base × 2^(attempt − 1) × [0.5, 1.5). */
export function backoffDelayMs(attempt: number, baseMs: number, random: number): number {
  return Math.round(baseMs * 2 ** (attempt - 1) * (0.5 + random));
}

export function createClient(options: ClientOptions = {}): InfoClient {
  const url = options.url ?? INFO_URL;
  const timeoutMs = options.timeoutMs ?? REQUEST_TIMEOUT_MS;
  const maxAttempts = options.maxAttempts ?? MAX_ATTEMPTS_ON_429;
  const maxAttemptsOnInvalidJson = options.maxAttemptsOnInvalidJson ?? MAX_ATTEMPTS_ON_INVALID_JSON;
  const backoffBaseMs = options.backoffBaseMs ?? BACKOFF_BASE_MS;
  const fetchImpl = options.fetchImpl ?? fetch;
  const sleep = options.sleep ?? defaultSleep;
  const random = options.random ?? Math.random;
  const minIntervalMs = options.minIntervalMs ?? 0;
  const weightPerMinute = options.weightPerMinute;
  const budget = options.budget;
  const now = options.now ?? Date.now;
  const stats: ClientStats = { requests: 0, retries: 0, weight: 0 };
  let lastRequestAt = Number.NEGATIVE_INFINITY;
  /** With weight pacing: the earliest the next request may start. */
  let weightClearAt = Number.NEGATIVE_INFINITY;
  const deadlineAt =
    options.deadlineMs === undefined ? Number.POSITIVE_INFINITY : now() + options.deadlineMs;

  async function attemptOnce(body: InfoRequest): Promise<Response> {
    if (now() >= deadlineAt) {
      throw new AuditError("upstream_error", "Hyperliquid took too long to answer.", {
        reason: "deadline",
        requestType: body.type,
      });
    }
    let budgetWait = 0;
    if (budget !== undefined) {
      const taken = budget.take(baseWeight(body.type), deadlineAt - now());
      if (taken === null) {
        throw new AuditError("rate_limited", "The site's request allowance is spent.", {
          reason: "budget",
          requestType: body.type,
        });
      }
      budgetWait = taken;
    }
    const wait = Math.max(lastRequestAt + minIntervalMs - now(), weightClearAt - now(), budgetWait);
    if (wait > 0) await sleep(wait);
    lastRequestAt = now();
    stats.requests += 1;
    try {
      return await fetchImpl(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(timeoutMs),
        cache: "no-store",
      });
    } catch (cause) {
      const timedOut = cause instanceof Error && cause.name === "TimeoutError";
      throw new AuditError(
        "upstream_error",
        timedOut ? "Hyperliquid request timed out." : "Hyperliquid request failed.",
        {
          reason: timedOut
            ? "timeout"
            : `network: ${cause instanceof Error ? cause.message : String(cause)}`,
          requestType: body.type,
        },
      );
    }
  }

  async function post(body: InfoRequest): Promise<unknown> {
    // Each kind of retry has its own count, so one does not use up the other's.
    let rateLimitedAttempts = 0;
    let invalidJsonAttempts = 0;
    for (;;) {
      const response = await attemptOnce(body);

      if (response.status === 429) {
        budget?.drain();
        rateLimitedAttempts += 1;
        if (rateLimitedAttempts >= maxAttempts) {
          throw new AuditError("rate_limited", "Hyperliquid rate limit hit after retries.", {
            status: 429,
            requestType: body.type,
          });
        }
        stats.retries += 1;
        // Release the connection before waiting: the body of a 429 is never read.
        await response.body?.cancel().catch(() => {});
        await sleep(backoffDelayMs(rateLimitedAttempts, backoffBaseMs, random()));
        continue;
      }

      if (!response.ok) {
        throw new AuditError("upstream_error", `Hyperliquid returned HTTP ${response.status}.`, {
          reason: "http_status",
          status: response.status,
          requestType: body.type,
        });
      }

      let answer: unknown;
      try {
        answer = await response.json();
      } catch {
        // ADR 0038: seen once in 289 requests; the same request, sent again, is answered.
        invalidJsonAttempts += 1;
        if (invalidJsonAttempts >= maxAttemptsOnInvalidJson) {
          throw new AuditError("upstream_error", "Hyperliquid returned a body that is not JSON.", {
            reason: "invalid_json",
            status: response.status,
            requestType: body.type,
          });
        }
        stats.retries += 1;
        await sleep(backoffDelayMs(invalidJsonAttempts, backoffBaseMs, random()));
        continue;
      }
      const weight = requestWeight(body.type, Array.isArray(answer) ? answer.length : 0);
      stats.weight += weight;
      budget?.charge(weight - baseWeight(body.type));
      if (weightPerMinute !== undefined) {
        weightClearAt = now() + (weight / weightPerMinute) * 60_000;
      }
      return answer;
    }
  }

  return { post, stats };
}
