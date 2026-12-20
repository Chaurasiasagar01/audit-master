/**
 * Writes the files behind the day-2 and day-3 checks from the recorded
 * fixtures (no network):
 *
 *   tests/golden/<label>.readings.csv   readings, step returns and index, for a hand calculation
 *   tests/golden/<label>.figures.csv    the engine's figures for the same account
 *   tests/golden/report-hashes.json     the report hash of every fixture account
 *
 * Usage: pnpm golden:export
 * The golden test fails if these files no longer match the engine, so run
 * this only when a definition changed on purpose (and bump METHOD_VERSION).
 */
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { figuresCsv, readingsCsv } from "../src/engine/readingsCsv";
import { buildReport, hashReport, serializeReport } from "../src/engine/report";
import { GOLDEN_CSV_LABELS, loadFixtureInputs, manifest } from "../tests/fixtures/replay";

const GOLDEN = path.resolve("tests/golden");

async function main(): Promise<void> {
  await mkdir(GOLDEN, { recursive: true });
  const hashes: Record<string, { address: string; reportSha256: string; inputsHash: string }> = {};
  for (const account of manifest.accounts) {
    if (account.expect !== "account" && account.expect !== "vault") continue;
    const inputs = await loadFixtureInputs(account.label);
    const report = buildReport(inputs);
    hashes[account.label] = {
      address: account.address,
      reportSha256: hashReport(serializeReport(report)),
      inputsHash: report.inputsHash,
    };
    if (GOLDEN_CSV_LABELS.includes(account.label)) {
      await writeFile(path.join(GOLDEN, `${account.label}.readings.csv`), readingsCsv(inputs));
      await writeFile(path.join(GOLDEN, `${account.label}.figures.csv`), figuresCsv(report));
    }
    console.log(account.label, hashes[account.label]!.reportSha256);
  }
  await writeFile(path.join(GOLDEN, "report-hashes.json"), `${JSON.stringify(hashes, null, 2)}\n`);
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
