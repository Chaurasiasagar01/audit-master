import path from "node:path";
import type { LeaderboardRow } from "@/engine/leaderboard";
import { FIXTURES_ENV } from "@/hyperliquid/fixtureMode";
import type { FrozenReport } from "./fallback";
import {
  type PublishedSnapshot,
  readFrozenReport,
  readPublishedSnapshot,
  SNAPSHOT_ROOT,
} from "./read";

/**
 * The snapshot the web app shows. Read from the repo with synchronous fs,
 * so the home, leaderboard and method pages stay static (ADR 0008): they
 * never call Hyperliquid.
 *
 * TEST-ONLY: in fixture mode (see src/hyperliquid/fixtureMode.ts) the
 * snapshot is the one built from the recorded fixtures, under
 * <AUDIT_FIXTURES_DIR>/snapshots, never data/snapshots.
 */
export function snapshotRoot(): string {
  const fixtures = process.env[FIXTURES_ENV];
  return fixtures === undefined || fixtures === ""
    ? // Not traced as a whole: next.config.ts lists the two files the server needs.
      path.join(/* turbopackIgnore: true */ process.cwd(), SNAPSHOT_ROOT)
    : path.resolve(fixtures, "snapshots");
}

let cached: { root: string; snapshot: PublishedSnapshot | null } | undefined;

/** Null until a snapshot has been published. */
export function publishedSnapshot(): PublishedSnapshot | null {
  const root = snapshotRoot();
  if (cached?.root !== root) cached = { root, snapshot: readPublishedSnapshot(root) };
  return cached.snapshot;
}

/** The leaderboard row of an address, when it is listed. */
export function listedRow(address: string): LeaderboardRow | null {
  const lower = address.toLowerCase();
  return publishedSnapshot()?.leaderboard.rows.find((row) => row.address === lower) ?? null;
}

const frozen = new Map<string, FrozenReport | null>();

/**
 * The frozen report of a listed address, with the snapshot's date, for the
 * fallback of ADR 0024. Null when the address is not listed or its file is
 * unusable. Read once per address: the files do not change while the server runs.
 */
export function frozenReport(address: string): FrozenReport | null {
  const root = snapshotRoot();
  const lower = address.toLowerCase();
  const key = `${root}\n${lower}`;
  const known = frozen.get(key);
  if (known !== undefined) return known;
  let found: FrozenReport | null = null;
  try {
    const published = publishedSnapshot();
    const report = published === null ? null : readFrozenReport(root, published, lower);
    if (published !== null && report !== null) found = { ...report, snapshotDate: published.date };
  } catch {
    // A snapshot that cannot be read gives no fallback; the live error stands.
    found = null;
  }
  frozen.set(key, found);
  return found;
}
