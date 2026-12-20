import { readFileSync } from "node:fs";
import path from "node:path";
import type { AuditInputs } from "@/engine/inputs";
import { diskCache } from "@/hyperliquid/cache";
import type { InfoClient } from "@/hyperliquid/client";
import { fetchInputs } from "@/hyperliquid/fetchInputs";

const FIXTURES = path.resolve(__dirname);
export const RESPONSES_DIR = path.join(FIXTURES, "responses");

export type FixtureAccount = {
  address: string;
  label: string;
  expect: string;
  fills?: number;
  funding?: number;
};

export const manifest = JSON.parse(readFileSync(path.join(FIXTURES, "manifest.json"), "utf8")) as {
  recordedAt: number;
  accounts: FixtureAccount[];
};

/** The two accounts exported as CSV for the hand calculation (spec 03.10). */
export const GOLDEN_CSV_LABELS = ["vault-small", "account-active"];

/** A client that fails the test if anything tries to reach the network. */
export const offlineClient: InfoClient = {
  post: async (body) => {
    throw new Error(`Test tried to call the live API: ${JSON.stringify(body)}`);
  },
  stats: { requests: 0, retries: 0 },
};

export function fixture(label: string): FixtureAccount {
  const account = manifest.accounts.find((a) => a.label === label);
  if (!account) throw new Error(`No fixture labelled ${label}`);
  return account;
}

/**
 * Rebuilds an account's inputs from the recorded responses, with no network.
 * Like the live route and the snapshot script, it leaves the ledger out
 * unless asked (ADR 0020: `inputsHash` does not cover it either way).
 */
export function loadFixtureInputs(
  label: string,
  options: { includeLedger?: boolean } = {},
): Promise<AuditInputs> {
  return fetchInputs(fixture(label).address, diskCache(RESPONSES_DIR), {
    client: offlineClient,
    now: () => manifest.recordedAt,
    includeLedger: options.includeLedger ?? false,
  });
}
