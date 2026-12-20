import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { AuditInputs } from "@/engine/inputs";
import { sha256Hex } from "@/engine/hash";
import type { Leaderboard } from "@/engine/leaderboard";
import {
  assembleSnapshot,
  CURRENT_FILE,
  inputsFile,
  LEADERBOARD_FILE,
  type Snapshot,
} from "./build";
import { currentSchema, leaderboardSchema } from "./schema";

/**
 * Reading and writing the frozen snapshot on disk (spec 06.2):
 *
 *   <root>/<YYYY-MM-DD>/inputs/<address>.json
 *   <root>/<YYYY-MM-DD>/reports/<address>.json
 *   <root>/<YYYY-MM-DD>/leaderboard.json
 *   <root>/<YYYY-MM-DD>/SHA256SUMS
 *   <root>/current.json
 *
 * Synchronous on purpose: the static pages read it while they are built.
 */

/** Where the published snapshot lives in the repo. */
export const SNAPSHOT_ROOT = "data/snapshots";

function writeAtomic(file: string, content: string): void {
  mkdirSync(path.dirname(file), { recursive: true });
  const temporary = `${file}.${process.pid}.tmp`;
  writeFileSync(temporary, content, "utf8");
  renameSync(temporary, file);
}

/** Writes the dated folder first and current.json last, so current never points at a partial folder. */
export function writeSnapshot(root: string, snapshot: Snapshot): void {
  for (const [file, content] of snapshot.files) {
    writeAtomic(path.join(root, snapshot.snapshotDate, file), content);
  }
  writeAtomic(path.join(root, CURRENT_FILE), snapshot.current);
}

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
 * The determinism check on a snapshot on disk (spec 07.5): rerun the engine
 * over the committed inputs and compare every file, byte for byte. Returns
 * the list of differences; empty means the snapshot reproduces.
 */
export function verifySnapshot(root: string): string[] {
  const published = readPublishedSnapshot(root);
  if (published === null) return [`No ${CURRENT_FILE} in ${root}.`];
  const directory = path.join(root, published.date);
  const read = (file: string): string | null => {
    const full = path.join(directory, file);
    return existsSync(full) ? readFileSync(full, "utf8") : null;
  };

  const items = [];
  for (const row of published.leaderboard.rows) {
    const text = read(inputsFile(row.address));
    if (text === null) return [`${inputsFile(row.address)} is missing.`];
    items.push({
      agent: {
        address: row.address,
        name: row.name,
        kind: row.kind,
        ...(row.aiClaim === null ? {} : { aiClaim: row.aiClaim }),
      },
      inputs: JSON.parse(text) as AuditInputs,
    });
  }

  let rebuilt: Snapshot;
  try {
    rebuilt = assembleSnapshot(published.date, items);
  } catch (error) {
    return [error instanceof Error ? error.message : String(error)];
  }

  const problems: string[] = [];
  for (const [file, expected] of rebuilt.files) {
    const committed = read(file);
    if (committed === null) problems.push(`${file} is missing.`);
    else if (committed !== expected) problems.push(`${file} is not what the engine produces.`);
  }
  if (rebuilt.leaderboardSha256 !== published.leaderboardSha256) {
    problems.push(
      `The snapshot hash is ${rebuilt.leaderboardSha256}, but ${CURRENT_FILE} says ${published.leaderboardSha256}.`,
    );
  }
  return problems;
}
