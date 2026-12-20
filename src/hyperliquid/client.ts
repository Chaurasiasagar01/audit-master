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

export type ClientStats = { requests: number; retries: number };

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
  /** The clock used for `minIntervalMs` and `deadlineMs`. */
  now?: () => number;
  /**
   * A budget for everything this client does, counted from its creation. A
   * request or retry that would start after it fails with `upstream_error`
   * (reason `deadline`). Default: none, for scripts that page to the end.
   */
  deadlineMs?: number;
};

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
  const now = options.now ?? Date.now;
  const stats: ClientStats = { requests: 0, retries: 0 };
  let lastRequestAt = Number.NEGATIVE_INFINITY;
  const deadlineAt =
    options.deadlineMs === undefined ? Number.POSITIVE_INFINITY : now() + options.deadlineMs;

  async function attemptOnce(body: InfoRequest): Promise<Response> {
    if (now() >= deadlineAt) {
      throw new AuditError("upstream_error", "Hyperliquid took too long to answer.", {
        reason: "deadline",
        requestType: body.type,
      });
    }
    const wait = lastRequestAt + minIntervalMs - now();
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
        return (await response.json()) as unknown;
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
