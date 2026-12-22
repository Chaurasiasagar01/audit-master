/**
 * Saves a dated copy of the leaderboard (spec 06.2, ADR 0025), or checks one.
 *
 *   pnpm snapshot --date <YYYY-MM-DD> [--list <file>] [--out <dir>] [--cache <dir>] [--inputs]
 *   pnpm snapshot --verify [--out <dir>]
 *
 * Save: reads the agent list, runs the engine for each address, one at a
 * time, with the same page budgets as the live site, and writes
 *
 *   <out>/<date>/reports/<address>.json   the canonical report
 *   <out>/<date>/leaderboard.json         the canonical leaderboard
 *   <out>/<date>/SHA256SUMS               `shasum -a 256 -c SHA256SUMS` checks them
 *   <out>/current.json                    the newest date and its leaderboard hash
 *
 * and prints the leaderboard hash. With --inputs it also writes
 * <out>/<date>/inputs/<address>.json, the raw inputs of each report
 * (megabytes for a busy address; the tests use it, the daily job does not).
 *
 * The date is an argument, never the clock; the clock is read once, only
 * to bound the BTC candle request. Responses are cached on disk, so a rerun
 * does not fetch again. Requests are paced by their rate-limit weight. An
 * address that fails stops the run and is named: nothing is written.
 *
 * One exception (ADR 0038): when Hyperliquid could not be read for an
 * address (rate limited after the retries, a timeout, a body that is still
 * not JSON after 3 retries), the run goes on and that address keeps the
 * report of the copy current.json names, normally yesterday's. The copy says
 * so in <out>/<date>/carried.json, and the run prints each such address. It
 * still stops when there is no such report, when that report was made with
 * another method, when it is more than 7 days old, or when no address at
 * all could be read. Not with
 * --inputs: a copy with inputs reproduces from them alone.
 *
 * Verify: checks the copy that current.json names (spec 07.5). With inputs,
 * it reruns the engine over them and compares every file byte for byte.
 * Without, every report must hash to its row and ranking the reports again
 * must give the same leaderboard.json. No network.
 *
 * Defaults: --list data/agents.json, --out data/snapshots,
 * --cache .hl-cache/snapshot/<date>.
 *
 * TEST-ONLY: with AUDIT_FIXTURES_DIR set (see src/hyperliquid/fixtureMode.ts)
 * nothing reaches the network: requests are answered from the recordings,
 * the clock is the recording time, and the defaults become
 * <fixtures>/agents.json and <fixtures>/snapshots.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { diskCache } from "../src/hyperliquid/cache";
import { createClient } from "../src/hyperliquid/client";
import { fetchInputs } from "../src/hyperliquid/fetchInputs";
import { FIXTURES_ENV, fixtureMode } from "../src/hyperliquid/fixtureMode";
import { isIsoDate, parseAgentList } from "../src/snapshot/agents";
import { buildSnapshot } from "../src/snapshot/build";
import {
  earlierReports,
  SNAPSHOT_ROOT,
  verifySnapshot,
  writeSnapshot,
} from "../src/snapshot/files";

const USAGE =
  "Usage: pnpm snapshot --date <YYYY-MM-DD> [--list <file>] [--out <dir>] [--cache <dir>] [--inputs]\n" +
  "       pnpm snapshot --verify [--out <dir>]";

/** Spacing between upstream requests, as in the other scripts. */
const REQUEST_INTERVAL_MS = 1_500;
/**
 * Half of Hyperliquid's 1,200 weight a minute. Measured on 2026-12-20: at
 * 1.5 seconds a request, paging a vault with 50,000 fills was rate limited,
 * because a full page of fills weighs about 120.
 */
const WEIGHT_PER_MINUTE = 600;

type Args = {
  date?: string;
  list?: string;
  out?: string;
  cache?: string;
  verify: boolean;
  inputs: boolean;
};

function parseArgs(argv: string[]): Args {
  const args: Args = { verify: false, inputs: false };
  for (let i = 0; i < argv.length; i += 1) {
    const flag = argv[i];
    if (flag === "--verify") {
      args.verify = true;
      continue;
    }
    if (flag === "--inputs") {
      args.inputs = true;
      continue;
    }
    const value = argv[i + 1];
    if (
      (flag !== "--date" && flag !== "--list" && flag !== "--out" && flag !== "--cache") ||
      value === undefined
    ) {
      throw new Error(USAGE);
    }
    args[flag.slice(2) as "date" | "list" | "out" | "cache"] = value;
    i += 1;
  }
  return args;
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  const fixturesDir = process.env[FIXTURES_ENV];
  const fixtures = fixtureMode();
  const out = path.resolve(
    args.out ?? (fixtures && fixturesDir ? path.join(fixturesDir, "snapshots") : SNAPSHOT_ROOT),
  );

  if (args.verify) {
    const problems = verifySnapshot(out);
    if (problems.length > 0) {
      throw new Error(`The snapshot in ${out} does not reproduce:\n  ${problems.join("\n  ")}`);
    }
    console.log(`The copy in ${out} is sound.`);
    return;
  }

  if (args.date === undefined || !isIsoDate(args.date)) throw new Error(USAGE);
  const listPath = path.resolve(
    args.list ??
      (fixtures && fixturesDir ? path.join(fixturesDir, "agents.json") : "data/agents.json"),
  );
  const agents = parseAgentList(JSON.parse(readFileSync(listPath, "utf8")));
  if (agents.length === 0) throw new Error(`${listPath} lists no addresses.`);

  const cache =
    fixtures?.cache ?? diskCache(path.resolve(args.cache ?? `.hl-cache/snapshot/${args.date}`));
  const client =
    fixtures?.client ??
    createClient({ minIntervalMs: REQUEST_INTERVAL_MS, weightPerMinute: WEIGHT_PER_MINUTE });
  const startedAt = fixtures?.now() ?? Date.now();

  console.log(
    `Snapshot ${args.date}: ${agents.length} addresses from ${listPath}${
      fixtures ? " (fixture mode: no network)" : ""
    }`,
  );
  const snapshot = await buildSnapshot({
    snapshotDate: args.date,
    agents,
    fetchInputs: (address) =>
      // The same page budgets as the live site (ADR 0025): a daily copy is
      // comparable with the leaderboard and the audit pages of that day.
      fetchInputs(address, cache, { client, now: () => startedAt }),
    includeInputs: args.inputs,
    // ADR 0038. Read now, before this run writes anything.
    ...(args.inputs ? {} : { earlierReport: earlierReports(out) }),
    onProgress: (done, total, agent) => console.log(`  ${done}/${total} ${agent.address}`),
    onCarried: (agent, carried, reason) =>
      console.log(
        `  CARRIED OVER ${agent.address} (${agent.name}): ${carried.code}: ${reason} Its report is the one of ${carried.fromDate}.`,
      ),
  });
  writeSnapshot(out, snapshot);

  const ranked = snapshot.leaderboard.rows.filter((row) => row.rank !== null).length;
  console.log(
    `Wrote ${path.join(out, args.date)}: ${ranked} ranked, ${
      snapshot.leaderboard.rows.length - ranked
    } unranked. Upstream requests: ${client.stats.requests}, estimated weight: ${client.stats.weight}, requests sent again: ${client.stats.retries}.`,
  );
  if (snapshot.carried.length > 0) {
    console.log(
      `${snapshot.carried.length} of ${agents.length} reports were carried over from an earlier copy: ${snapshot.carried
        .map((entry) => `${entry.address} (${entry.fromDate})`)
        .join(", ")}.`,
    );
  }
  console.log(`Snapshot hash (SHA-256 of leaderboard.json): ${snapshot.leaderboardSha256}`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
