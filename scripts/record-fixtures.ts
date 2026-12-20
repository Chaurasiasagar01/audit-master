/**
 * Records the test fixtures: runs fetchInputs against the live API for the
 * accounts in tests/fixtures/accounts.json, with a disk cache pointed at
 * tests/fixtures/responses. Tests replay those files and never call the API.
 *
 * Usage: pnpm fixtures:record            (keeps what is already recorded)
 *        pnpm fixtures:record --fresh    (deletes the recordings first)
 */
import { readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { diskCache } from "../src/hyperliquid/cache";
import { createClient } from "../src/hyperliquid/client";
import { isAuditError } from "../src/hyperliquid/errors";
import { fetchInputs } from "../src/hyperliquid/fetchInputs";

type AccountsFile = { accounts: Array<{ address: string; label: string; expect: string }> };

const FIXTURES = path.resolve("tests/fixtures");
const RESPONSES = path.join(FIXTURES, "responses");
const MANIFEST = path.join(FIXTURES, "manifest.json");

async function main(): Promise<void> {
  const fresh = process.argv.includes("--fresh");
  if (fresh) await rm(RESPONSES, { recursive: true, force: true });

  let recordedAt = Date.now();
  if (!fresh) {
    try {
      const existing = JSON.parse(await readFile(MANIFEST, "utf8")) as { recordedAt: number };
      recordedAt = existing.recordedAt;
    } catch {
      // No manifest yet: this is the first recording.
    }
  }

  const { accounts } = JSON.parse(
    await readFile(path.join(FIXTURES, "accounts.json"), "utf8"),
  ) as AccountsFile;
  const cache = diskCache(RESPONSES);
  // About one request a second: well inside the documented 1200 weight per minute.
  const client = createClient({ minIntervalMs: 1_500 });
  const results: Array<Record<string, unknown>> = [];

  for (const account of accounts) {
    let outcome: string;
    let summary: Record<string, unknown> = {};
    try {
      const inputs = await fetchInputs(account.address, cache, {
        client,
        now: () => recordedAt,
        includeLedger: true,
      });
      outcome = inputs.kind;
      summary = {
        fills: inputs.fills.length,
        fillsComplete: inputs.fillsComplete,
        funding: inputs.funding.length,
        fundingComplete: inputs.fundingComplete,
        ledger: inputs.ledger?.length ?? null,
      };
    } catch (error) {
      if (!isAuditError(error)) throw error;
      outcome = error.code;
      summary = { details: error.details };
    }
    console.log(account.label, account.address, outcome, JSON.stringify(summary));
    if (outcome !== account.expect) {
      throw new Error(`${account.label}: expected ${account.expect}, got ${outcome}`);
    }
    results.push({ ...account, ...summary });
  }

  await writeFile(MANIFEST, `${JSON.stringify({ recordedAt, accounts: results }, null, 2)}\n`);
  console.log(`requests: ${client.stats.requests}, retries on 429: ${client.stats.retries}`);
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
