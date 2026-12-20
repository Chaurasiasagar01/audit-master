/**
 * Builds the frozen leaderboard snapshot (spec 06.2), or checks one.
 *
 *   pnpm snapshot --date <YYYY-MM-DD> [--list <file>] [--out <dir>] [--cache <dir>]
 *   pnpm snapshot --verify [--out <dir>]
 *
 * Build: reads the agent list, runs the engine for each address, one at a
 * time, and writes
 *
 *   <out>/<date>/inputs/<address>.json    the raw inputs each report was built from
 *   <out>/<date>/reports/<address>.json   the canonical report
 *   <out>/<date>/leaderboard.json         the canonical leaderboard
 *   <out>/<date>/SHA256SUMS               `shasum -a 256 -c SHA256SUMS` checks them
 *   <out>/current.json                    the date and the snapshot hash the site shows
 *
 * and prints the snapshot hash. The date is an argument, never the clock;
 * the clock is read once, only to bound the BTC candle request. Responses
 * are cached on disk, so a rerun does not fetch again. Requests are spaced
 * 1.5 seconds apart. An address that fails stops the build and is named:
 * nothing is written.
 *
 * Verify: reruns the engine over the committed inputs and compares every
 * file byte for byte (spec 07.5). No network.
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
import { SNAPSHOT_FILLS_MAX_PAGES, SNAPSHOT_FUNDING_MAX_PAGES } from "../src/engine/constants";
import { diskCache } from "../src/hyperliquid/cache";
import { createClient } from "../src/hyperliquid/client";
import { fetchInputs } from "../src/hyperliquid/fetchInputs";
import { FIXTURES_ENV, fixtureMode } from "../src/hyperliquid/fixtureMode";
import { isIsoDate, parseAgentList } from "../src/snapshot/agents";
import { buildSnapshot } from "../src/snapshot/build";
import { SNAPSHOT_ROOT, verifySnapshot, writeSnapshot } from "../src/snapshot/files";

const USAGE =
  "Usage: pnpm snapshot --date <YYYY-MM-DD> [--list <file>] [--out <dir>] [--cache <dir>]\n" +
  "       pnpm snapshot --verify [--out <dir>]";

/** Spacing between upstream requests, as in the other scripts. */
const REQUEST_INTERVAL_MS = 1_500;

type Args = { date?: string; list?: string; out?: string; cache?: string; verify: boolean };

function parseArgs(argv: string[]): Args {
  const args: Args = { verify: false };
  for (let i = 0; i < argv.length; i += 1) {
    const flag = argv[i];
    if (flag === "--verify") {
      args.verify = true;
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
    console.log(`The snapshot in ${out} reproduces from its inputs.`);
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
  const client = fixtures?.client ?? createClient({ minIntervalMs: REQUEST_INTERVAL_MS });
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
      fetchInputs(address, cache, {
        client,
        now: () => startedAt,
        fillsMaxPages: SNAPSHOT_FILLS_MAX_PAGES,
        fundingMaxPages: SNAPSHOT_FUNDING_MAX_PAGES,
      }),
    onProgress: (done, total, agent) => console.log(`  ${done}/${total} ${agent.address}`),
  });
  writeSnapshot(out, snapshot);

  const ranked = snapshot.leaderboard.rows.filter((row) => row.rank !== null).length;
  console.log(
    `Wrote ${path.join(out, args.date)}: ${ranked} ranked, ${
      snapshot.leaderboard.rows.length - ranked
    } unranked. Upstream requests: ${client.stats.requests}, retries on 429: ${client.stats.retries}.`,
  );
  console.log(`Snapshot hash (SHA-256 of leaderboard.json): ${snapshot.leaderboardSha256}`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
