import { AuditError } from "./errors";

/** Spec 02 [Plan]: one public endpoint, JSON body, no API key. */
export const INFO_URL = "https://api.hyperliquid.xyz/info";

/** Spec 02, fetch rule 5 [Proposed]. */
export const REQUEST_TIMEOUT_MS = 10_000;
/** Spec 02, fetch rule 4 [Proposed]: at most 4 attempts on HTTP 429. */
export const MAX_ATTEMPTS_ON_429 = 4;
/** First backoff delay; doubles on each further attempt, with jitter. */
export const BACKOFF_BASE_MS = 500;

export type InfoRequest = { type: string } & Record<string, unknown>;

/** `weight` is the estimated rate-limit weight of the answered requests (see `requestWeight`). */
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
export function requestWeight(type: string, items: number): number {
  const base = type === "userRole" ? 60 : 20;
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
  const backoffBaseMs = options.backoffBaseMs ?? BACKOFF_BASE_MS;
  const fetchImpl = options.fetchImpl ?? fetch;
  const sleep = options.sleep ?? defaultSleep;
  const random = options.random ?? Math.random;
  const minIntervalMs = options.minIntervalMs ?? 0;
  const weightPerMinute = options.weightPerMinute;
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
    const wait = Math.max(lastRequestAt + minIntervalMs, weightClearAt) - now();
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
    for (let attempt = 1; ; attempt += 1) {
      const response = await attemptOnce(body);

      if (response.status === 429) {
        if (attempt >= maxAttempts) {
          throw new AuditError("rate_limited", "Hyperliquid rate limit hit after retries.", {
            status: 429,
            requestType: body.type,
          });
        }
        stats.retries += 1;
        // Release the connection before waiting: the body of a 429 is never read.
        await response.body?.cancel().catch(() => {});
        await sleep(backoffDelayMs(attempt, backoffBaseMs, random()));
        continue;
      }

      if (!response.ok) {
        throw new AuditError("upstream_error", `Hyperliquid returned HTTP ${response.status}.`, {
          reason: "http_status",
          status: response.status,
          requestType: body.type,
        });
      }

      try {
        const answer = (await response.json()) as unknown;
        const weight = requestWeight(body.type, Array.isArray(answer) ? answer.length : 0);
        stats.weight += weight;
        if (weightPerMinute !== undefined) {
          weightClearAt = now() + (weight / weightPerMinute) * 60_000;
        }
        return answer;
      } catch {
        throw new AuditError("upstream_error", "Hyperliquid returned a body that is not JSON.", {
          reason: "invalid_json",
          status: response.status,
          requestType: body.type,
        });
      }
    }
  }

  return { post, stats };
}
