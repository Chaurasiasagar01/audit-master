import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { sha256Hex } from "@/engine/hash";
import type { Leaderboard } from "@/engine/leaderboard";
import { CURRENT_FILE, LEADERBOARD_FILE, reportFile } from "./build";
import { currentSchema, leaderboardSchema } from "./schema";

/**
 * Reading the frozen snapshot from disk (spec 06.2):
 *
 *   <root>/<YYYY-MM-DD>/inputs/<address>.json
 *   <root>/<YYYY-MM-DD>/reports/<address>.json
 *   <root>/<YYYY-MM-DD>/leaderboard.json
 *   <root>/<YYYY-MM-DD>/SHA256SUMS
 *   <root>/current.json
 *
 * This is all the web app needs of the snapshot. Synchronous on purpose:
 * the static pages read it while they are built.
 */

/** Where the published snapshot lives in the repo. */
export const SNAPSHOT_ROOT = "data/snapshots";

export type PublishedSnapshot = {
  date: string;
  /** The snapshot hash from current.json, checked against the file's bytes. */
  leaderboardSha256: string;
  leaderboard: Leaderboard;
};

/**
 * The snapshot the site shows, or null when none has been published yet.
 * Throws when the files disagree: a leaderboard is never served under a
 * hash that is not its own.
 */
export function readPublishedSnapshot(root: string): PublishedSnapshot | null {
  const currentPath = path.join(root, CURRENT_FILE);
  if (!existsSync(currentPath)) return null;
  const current = currentSchema.parse(JSON.parse(readFileSync(currentPath, "utf8")));
  const bytes = readFileSync(path.join(root, current.date, LEADERBOARD_FILE), "utf8");
  const actual = sha256Hex(bytes);
  if (actual !== current.leaderboardSha256) {
    throw new Error(
      `Snapshot ${current.date}: leaderboard.json hashes to ${actual}, but current.json says ${current.leaderboardSha256}.`,
    );
  }
  const leaderboard = leaderboardSchema.parse(JSON.parse(bytes));
  if (leaderboard.snapshotDate !== current.date) {
    throw new Error(
      `Snapshot ${current.date}: leaderboard.json is dated ${leaderboard.snapshotDate}.`,
    );
  }
  return { date: current.date, leaderboardSha256: current.leaderboardSha256, leaderboard };
}

/**
 * The frozen report of a listed address, as the exact bytes committed with
 * the snapshot, or null when the address is not listed or the file cannot be
 * used. The bytes must hash to the row's `reportSha256`: a report is never
 * served under a hash that is not its own. Never throws, because the caller
 * is already handling a failure (ADR 0024).
 */
export function readFrozenReport(
  root: string,
  published: PublishedSnapshot,
  address: string,
): { json: string; sha256: string } | null {
  const row = published.leaderboard.rows.find((candidate) => candidate.address === address);
  if (row === undefined) return null;
  let json: string;
  try {
    json = readFileSync(path.join(root, published.date, reportFile(row.address)), "utf8");
  } catch {
    return null;
  }
  return sha256Hex(json) === row.reportSha256 ? { json, sha256: row.reportSha256 } : null;
}

/** One dated copy of the leaderboard in the repository (ADR 0025). */
export type DailyCopy = { date: string; leaderboardSha256: string };

/**
 * Every dated copy under the root, newest first, with the SHA-256 of its
 * leaderboard.json as it is on disk. Empty when none has been saved.
 */
export function listDailyCopies(root: string): DailyCopy[] {
  if (!existsSync(/* turbopackIgnore: true */ root)) return [];
  const copies: DailyCopy[] = [];
  for (const name of readdirSync(/* turbopackIgnore: true */ root)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(name)) continue;
    const file = path.join(root, name, LEADERBOARD_FILE);
    if (!existsSync(/* turbopackIgnore: true */ file)) continue;
    copies.push({ date: name, leaderboardSha256: sha256Hex(readFileSync(file, "utf8")) });
  }
  return copies.sort((a, b) => (a.date < b.date ? 1 : -1));
}
