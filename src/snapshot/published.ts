import path from "node:path";
import type { LeaderboardRow } from "@/engine/leaderboard";
import { FIXTURES_ENV } from "@/hyperliquid/fixtureMode";
import { type PublishedSnapshot, readPublishedSnapshot, SNAPSHOT_ROOT } from "./files";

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
