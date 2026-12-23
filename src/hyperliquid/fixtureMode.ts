import { readFileSync } from "node:fs";
import path from "node:path";
import { diskCache, type ResponseCache } from "./cache";
import type { InfoClient } from "./client";
import { AuditError, type AuditErrorCode } from "./errors";

/**
 * TEST-ONLY source for the live route. Tests never call the live API
 * (spec 07.4), so when the environment variable below names the fixtures
 * directory, the server answers every Hyperliquid request from the recorded
 * responses, with the clock fixed to the moment they were recorded.
 *
 *   AUDIT_FIXTURES_DIR=tests/fixtures
 *
 * Playwright sets it (playwright.config.ts). It must never be set in a
 * deployment. `pnpm dev` with it set gives a site that works offline.
 */
export const FIXTURES_ENV = "AUDIT_FIXTURES_DIR";

/**
 * No recording exists for a rate limit or an upstream failure, so in fixture
 * mode these two addresses force them.
 */
export const FORCED_ERROR_ADDRESSES: Readonly<Record<string, AuditErrorCode>> = {
  "0x0000000000000000000000000000000000000429": "rate_limited",
  "0x0000000000000000000000000000000000000502": "upstream_error",
};

/**
 * TEST-ONLY. Makes the live fetch of a recorded address fail, so the tests
 * can reach the frozen-report fallback (ADR 0024), which needs an address
 * that is on the leaderboard and cannot be fetched:
 *
 *   AUDIT_FIXTURES_FAIL=<address>=<rate_limited|upstream_error>[,...]
 *
 * Read only in fixture mode, and set only on the test server
 * (playwright.config.ts): never while the fixture snapshot is built.
 */
export const FIXTURES_FAIL_ENV = "AUDIT_FIXTURES_FAIL";

/**
 * TEST-ONLY. The per-visitor limit (ADR 0028) is off in fixture mode, where
 * every test comes from one address and there is no Hyperliquid to spare.
 * This names the one visitor it stays on for, so a test can reach it:
 *
 *   AUDIT_FIXTURES_LIMIT_VISITOR=<ip address>
 *
 * Read only in fixture mode, and set only on the test server.
 */
export const FIXTURES_LIMIT_VISITOR_ENV = "AUDIT_FIXTURES_LIMIT_VISITOR";

/**
 * TEST-ONLY. The saved copy first (ADR 0040) is off in fixture mode, where
 * an audit takes milliseconds and the tests expect the live report on the
 * first visit. This names the one listed address it stays on for, so a test
 * can reach it:
 *
 *   AUDIT_FIXTURES_SAVED_COPY_FIRST=<address>
 *
 * Read only in fixture mode, and set only on the test server.
 */
export const FIXTURES_SAVED_COPY_FIRST_ENV = "AUDIT_FIXTURES_SAVED_COPY_FIRST";

function forcedErrors(): Readonly<Record<string, AuditErrorCode>> {
  const forced: Record<string, AuditErrorCode> = { ...FORCED_ERROR_ADDRESSES };
  for (const item of (process.env.AUDIT_FIXTURES_FAIL ?? "").split(",")) {
    const [address, code] = item.trim().split("=");
    if (!address) continue;
    if (code !== "rate_limited" && code !== "upstream_error") {
      throw new Error(
        `${FIXTURES_FAIL_ENV}: "${item}" is not <address>=<rate_limited|upstream_error>.`,
      );
    }
    forced[address.toLowerCase()] = code;
  }
  return forced;
}

/** The address a request is about, whichever field carries it. */
function subjectOf(body: object): string {
  const { user, vaultAddress } = body as { user?: unknown; vaultAddress?: unknown };
  if (typeof user === "string") return user;
  return typeof vaultAddress === "string" ? vaultAddress : "";
}

/** Recordings of a forced address are not served, so its requests reach the client and fail. */
function withoutForced(
  cache: ResponseCache,
  forced: Readonly<Record<string, AuditErrorCode>>,
): ResponseCache {
  return {
    async get(key) {
      const subject = subjectOf(JSON.parse(key) as object);
      return forced[subject] === undefined ? cache.get(key) : undefined;
    },
    set: (key, value) => cache.set(key, value),
  };
}

export type FixtureMode = {
  cache: ResponseCache;
  client: InfoClient;
  now: () => number;
  /** The one visitor the per-visitor limit applies to, or null for none. */
  limitedVisitor: string | null;
  /** The one address whose audit page shows its saved copy first, or null for none. */
  savedCopyFirst: string | null;
};

/** A client that never reaches the network: a request without a recording is an upstream error. */
function offlineClient(forcedBy: Readonly<Record<string, AuditErrorCode>>): InfoClient {
  return {
    async post(body) {
      const forced = forcedBy[subjectOf(body)];
      if (forced === "rate_limited") {
        throw new AuditError("rate_limited", "Forced by fixture mode.", {
          status: 429,
          requestType: body.type,
        });
      }
      throw new AuditError(
        "upstream_error",
        forced ? "Forced by fixture mode." : "Fixture mode: no recording for this request.",
        { reason: forced ? "forced" : "no_recording", requestType: body.type },
      );
    },
    stats: { requests: 0, retries: 0, weight: 0 },
  };
}

/** The fixture source, or null in normal operation. */
export function fixtureMode(): FixtureMode | null {
  const directory = process.env.AUDIT_FIXTURES_DIR;
  if (directory === undefined || directory === "") return null;
  // Spec 07.6: never in a deployment. Recorded answers must not be served as live audits.
  if (process.env.VERCEL_ENV === "production") {
    throw new Error("AUDIT_FIXTURES_DIR is set in a production deployment. Remove it.");
  }
  const root = path.resolve(directory);
  const manifest = JSON.parse(readFileSync(path.join(root, "manifest.json"), "utf8")) as {
    recordedAt: number;
  };
  const forced = forcedErrors();
  return {
    cache: withoutForced(diskCache(path.join(root, "responses")), forced),
    client: offlineClient(forced),
    now: () => manifest.recordedAt,
    limitedVisitor: process.env.AUDIT_FIXTURES_LIMIT_VISITOR || null,
    savedCopyFirst: process.env.AUDIT_FIXTURES_SAVED_COPY_FIRST?.toLowerCase() || null,
  };
}
