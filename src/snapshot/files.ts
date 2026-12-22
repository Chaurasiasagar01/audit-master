import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import type { AuditInputs } from "@/engine/inputs";
import {
  buildLeaderboard,
  hashLeaderboard,
  type LeaderboardEntry,
  serializeLeaderboard,
} from "@/engine/leaderboard";
import { hashReport, type Report } from "@/engine/report";
import {
  assembleSnapshot,
  CARRIED_FILE,
  carriedJson,
  CURRENT_FILE,
  type EarlierReport,
  inputsFile,
  LEADERBOARD_FILE,
  reportFile,
  sha256Sums,
  type Snapshot,
  SUMS_FILE,
} from "./build";
import { readFrozenReport, readPublishedSnapshot } from "./read";
import { carriedSchema } from "./schema";

export {
  type DailyCopy,
  listDailyCopies,
  type PublishedSnapshot,
  readFrozenReport,
  readPublishedSnapshot,
  SNAPSHOT_ROOT,
} from "./read";

/**
 * Writing and checking the frozen snapshot on disk (spec 06.2). Used by
 * `pnpm snapshot` and the tests; the web app reads through ./read.ts, so
 * none of this is bundled with it.
 *
 *   <root>/<YYYY-MM-DD>/inputs/<address>.json
 *   <root>/<YYYY-MM-DD>/reports/<address>.json
 *   <root>/<YYYY-MM-DD>/leaderboard.json
 *   <root>/<YYYY-MM-DD>/SHA256SUMS
 *   <root>/<YYYY-MM-DD>/carried.json     only when a report was carried over (ADR 0038)
 *   <root>/current.json
 */

/**
 * The reports of the copy that current.json names, for a carry-over
 * (ADR 0038): normally yesterday's. Read before the new copy is written. A
 * report that copy had itself carried over keeps the date it was audited
 * for. Returns null for an address when there is no copy, no row, or the
 * file does not hash to its row.
 */
export function earlierReports(root: string): (address: string) => EarlierReport | null {
  let published: ReturnType<typeof readPublishedSnapshot>;
  try {
    published = readPublishedSnapshot(root);
  } catch {
    published = null;
  }
  if (published === null) return () => null;
  const copy = published;
  const fromDate = new Map<string, string>();
  try {
    const text = readFileSync(path.join(root, copy.date, CARRIED_FILE), "utf8");
    for (const entry of carriedSchema.parse(JSON.parse(text)).carried) {
      fromDate.set(entry.address, entry.fromDate);
    }
  } catch {
    // No carried.json: every report of that copy was audited for its date.
  }
  return (address) => {
    const frozen = readFrozenReport(root, copy, address);
    if (frozen === null) return null;
    return { json: frozen.json, fromDate: fromDate.get(address) ?? copy.date };
  };
}

function writeAtomic(file: string, content: string): void {
  mkdirSync(path.dirname(file), { recursive: true });
  const temporary = `${file}.${process.pid}.tmp`;
  writeFileSync(temporary, content, "utf8");
  renameSync(temporary, file);
}

/** The per-address folders of a dated snapshot. Everything in them belongs to a listed address. */
const ADDRESS_FOLDERS = ["inputs", "reports"] as const;

/** Files in the per-address folders that the snapshot's own file list does not name. */
function strayFiles(directory: string, expected: ReadonlyMap<string, string>): string[] {
  const stray: string[] = [];
  for (const folder of ADDRESS_FOLDERS) {
    const full = path.join(directory, folder);
    if (!existsSync(full)) continue;
    for (const name of readdirSync(full).sort()) {
      const file = `${folder}/${name}`;
      if (!expected.has(file)) stray.push(file);
    }
  }
  return stray;
}

/**
 * Writes the dated folder first and current.json last, so current never
 * points at a partial folder. Rebuilding a date that already exists drops
 * the files of addresses no longer listed: a snapshot holds its own list
 * and nothing else (spec 06.2).
 */
export function writeSnapshot(root: string, snapshot: Snapshot): void {
  for (const file of strayFiles(path.join(root, snapshot.snapshotDate), snapshot.files)) {
    rmSync(path.join(root, snapshot.snapshotDate, file));
  }
  // A rebuild of the same date that carried nothing over drops the earlier run's record.
  if (!snapshot.files.has(CARRIED_FILE)) {
    rmSync(path.join(root, snapshot.snapshotDate, CARRIED_FILE), { force: true });
  }
  for (const [file, content] of snapshot.files) {
    writeAtomic(path.join(root, snapshot.snapshotDate, file), content);
  }
  writeAtomic(path.join(root, CURRENT_FILE), snapshot.current);
}

/**
 * The check on a dated copy on disk (spec 07.5). Returns the list of
 * differences; empty means the copy is sound.
 *
 * With its raw inputs (the tests): rerun the engine over them and compare
 * every file, byte for byte. Without them (a daily copy in the repository,
 * ADR 0025): every report must hash to its row, and ranking those reports
 * again must give leaderboard.json and SHA256SUMS byte for byte. A report
 * carried over from an earlier copy (ADR 0038) passes the same check.
 */
export function verifySnapshot(root: string): string[] {
  const published = readPublishedSnapshot(root);
  if (published === null) return [`No ${CURRENT_FILE} in ${root}.`];
  const directory = path.join(root, published.date);
  const read = (file: string): string | null => {
    const full = path.join(directory, file);
    return existsSync(full) ? readFileSync(full, "utf8") : null;
  };
  const { rows } = published.leaderboard;
  const withInputs = rows.some((row) => read(inputsFile(row.address)) !== null);
  const agentOf = (row: (typeof rows)[number]) => ({
    address: row.address,
    name: row.name,
    kind: row.kind,
    ...(row.aiClaim === null ? {} : { aiClaim: row.aiClaim }),
  });

  let expected: Map<string, string>;
  let expectedSha256: string;
  try {
    if (withInputs) {
      const items = [];
      for (const row of rows) {
        const text = read(inputsFile(row.address));
        if (text === null) return [`${inputsFile(row.address)} is missing.`];
        items.push({ agent: agentOf(row), inputs: JSON.parse(text) as AuditInputs });
      }
      const rebuilt = assembleSnapshot(published.date, items);
      expected = rebuilt.files;
      expectedSha256 = rebuilt.leaderboardSha256;
    } else {
      expected = new Map();
      const entries: LeaderboardEntry[] = [];
      for (const row of rows) {
        const text = read(reportFile(row.address));
        if (text === null) return [`${reportFile(row.address)} is missing.`];
        if (hashReport(text) !== row.reportSha256) {
          return [`${reportFile(row.address)} does not hash to its row's reportSha256.`];
        }
        expected.set(reportFile(row.address), text);
        entries.push({
          name: row.name,
          aiClaim: row.aiClaim,
          report: JSON.parse(text) as Report,
          reportSha256: row.reportSha256,
        });
      }
      // A copy keeps the method version it was made with: this check reads
      // reports, it does not run the engine.
      const leaderboard = serializeLeaderboard({
        ...buildLeaderboard(published.date, entries),
        methodVersion: published.leaderboard.methodVersion,
      });
      expected.set(LEADERBOARD_FILE, leaderboard);
      // ADR 0038: a carried-over report is checked like any other, by its
      // hash. The record of it must be well formed and name listed addresses.
      const carriedText = read(CARRIED_FILE);
      if (carriedText !== null) {
        const { carried } = carriedSchema.parse(JSON.parse(carriedText));
        for (const entry of carried) {
          if (!rows.some((row) => row.address === entry.address)) {
            return [`${CARRIED_FILE} names ${entry.address}, which is not listed.`];
          }
          if (entry.fromDate > published.date) {
            return [`${CARRIED_FILE} dates ${entry.address} after the copy itself.`];
          }
        }
        expected.set(CARRIED_FILE, carriedJson(carried));
      }
      expected.set(SUMS_FILE, sha256Sums(expected));
      expectedSha256 = hashLeaderboard(leaderboard);
    }
  } catch (error) {
    return [error instanceof Error ? error.message : String(error)];
  }

  const problems: string[] = [];
  for (const [file, content] of expected) {
    const committed = read(file);
    if (committed === null) problems.push(`${file} is missing.`);
    else if (committed !== content) problems.push(`${file} is not what the engine produces.`);
  }
  for (const file of strayFiles(directory, expected)) {
    problems.push(`${file} does not belong to any listed address.`);
  }
  if (expectedSha256 !== published.leaderboardSha256) {
    problems.push(
      `The snapshot hash is ${expectedSha256}, but ${CURRENT_FILE} says ${published.leaderboardSha256}.`,
    );
  }
  return problems;
}
