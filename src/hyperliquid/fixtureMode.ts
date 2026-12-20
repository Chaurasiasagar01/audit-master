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

export type FixtureMode = {
  cache: ResponseCache;
  client: InfoClient;
  now: () => number;
  /**
   * The fixtures were recorded with the ledger, and `inputsHash` covers it,
   * so the committed report hashes (tests/golden) are only reproduced when
   * the ledger recordings are read too.
   */
  includeLedger: true;
};

/** A client that never reaches the network: a request without a recording is an upstream error. */
function offlineClient(): InfoClient {
  return {
    async post(body) {
      const user = typeof body.user === "string" ? body.user : "";
      const forced = FORCED_ERROR_ADDRESSES[user];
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
    stats: { requests: 0, retries: 0 },
  };
}

/** The fixture source, or null in normal operation. */
export function fixtureMode(): FixtureMode | null {
  const directory = process.env.AUDIT_FIXTURES_DIR;
  if (directory === undefined || directory === "") return null;
  const root = path.resolve(directory);
  const manifest = JSON.parse(readFileSync(path.join(root, "manifest.json"), "utf8")) as {
    recordedAt: number;
  };
  return {
    cache: diskCache(path.join(root, "responses")),
    client: offlineClient(),
    now: () => manifest.recordedAt,
    includeLedger: true,
  };
}
