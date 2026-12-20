import type { AuditInputs } from "@/engine/inputs";
import { canonicalJson, compareCodePoints } from "@/engine/canonical";
import { sha256Hex } from "@/engine/hash";
import {
  buildLeaderboard,
  hashLeaderboard,
  type Leaderboard,
  type LeaderboardEntry,
  serializeLeaderboard,
} from "@/engine/leaderboard";
import { buildReport, hashReport, serializeReport } from "@/engine/report";
import { type Agent, isIsoDate } from "./agents";

/**
 * Assembles a frozen snapshot (spec 06.2) from the agent list and each
 * address's raw inputs. No I/O and no clock: `pnpm snapshot` fetches the
 * inputs and writes the files; the determinism check reads the inputs back
 * and calls the same function.
 */

export const LEADERBOARD_FILE = "leaderboard.json";
export const SUMS_FILE = "SHA256SUMS";
export const CURRENT_FILE = "current.json";
export const inputsFile = (address: string) => `inputs/${address}.json`;
export const reportFile = (address: string) => `reports/${address}.json`;

/** What the list says about an address. The rest of a row comes from the engine. */
export type ListedAgent = Pick<Agent, "address" | "name" | "kind" | "aiClaim">;

export type Snapshot = {
  snapshotDate: string;
  leaderboard: Leaderboard;
  /** The snapshot hash: SHA-256 of leaderboard.json. */
  leaderboardSha256: string;
  /** Path inside `data/snapshots/<date>/` to exact file content. */
  files: Map<string, string>;
  /** The content of `data/snapshots/current.json`. */
  current: string;
};

export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SnapshotError";
  }
}

/** The content of current.json: the date and hash the site publishes (spec 06.5). */
export function currentJson(snapshotDate: string, leaderboardSha256: string): string {
  return `${JSON.stringify({ date: snapshotDate, leaderboardSha256 }, null, 2)}\n`;
}

/** `shasum -a 256 -c SHA256SUMS` format: one `<hash>  <path>` line per file, by path. */
export function sha256Sums(files: ReadonlyMap<string, string>): string {
  return [...files.keys()]
    .sort(compareCodePoints)
    .map((file) => `${sha256Hex(files.get(file)!)}  ${file}\n`)
    .join("");
}

export function assembleSnapshot(
  snapshotDate: string,
  items: ReadonlyArray<{ agent: ListedAgent; inputs: AuditInputs }>,
  options: { includeInputs?: boolean } = {},
): Snapshot {
  // The raw inputs are megabytes per busy address. A daily copy in the
  // repository leaves them out (ADR 0025); the tests keep them, to check
  // that a copy reproduces from its inputs.
  const includeInputs = options.includeInputs ?? true;
  if (!isIsoDate(snapshotDate)) {
    throw new SnapshotError(`The snapshot date must be written YYYY-MM-DD, got "${snapshotDate}".`);
  }
  const files = new Map<string, string>();
  const entries: LeaderboardEntry[] = [];
  for (const { agent, inputs } of items) {
    if (inputs.address !== agent.address) {
      throw new SnapshotError(`${agent.address}: its inputs are for ${inputs.address}.`);
    }
    if (files.has(reportFile(agent.address))) {
      throw new SnapshotError(`${agent.address}: listed twice.`);
    }
    const report = buildReport(inputs);
    // The kind on the leaderboard is the engine's. A list that disagrees is wrong.
    if (report.subject.kind !== agent.kind) {
      throw new SnapshotError(
        `${agent.address} (${agent.name}): the list says "${agent.kind}" but Hyperliquid says "${report.subject.kind}".`,
      );
    }
    const serialized = serializeReport(report);
    if (includeInputs) files.set(inputsFile(agent.address), canonicalJson(inputs));
    files.set(reportFile(agent.address), serialized);
    entries.push({
      name: agent.name,
      aiClaim: agent.aiClaim ?? null,
      report,
      reportSha256: hashReport(serialized),
    });
  }
  const leaderboard = buildLeaderboard(snapshotDate, entries);
  const serializedLeaderboard = serializeLeaderboard(leaderboard);
  files.set(LEADERBOARD_FILE, serializedLeaderboard);
  files.set(SUMS_FILE, sha256Sums(files));
  const leaderboardSha256 = hashLeaderboard(serializedLeaderboard);
  return {
    snapshotDate,
    leaderboard,
    leaderboardSha256,
    files,
    current: currentJson(snapshotDate, leaderboardSha256),
  };
}

/**
 * Runs the list one address at a time. An address that fails stops the
 * build with a message naming it: a snapshot never has silent gaps.
 */
export async function buildSnapshot(options: {
  snapshotDate: string;
  agents: readonly Agent[];
  fetchInputs: (address: string) => Promise<AuditInputs>;
  includeInputs?: boolean;
  onProgress?: (done: number, total: number, agent: Agent) => void;
}): Promise<Snapshot> {
  const { snapshotDate, agents, fetchInputs } = options;
  if (!isIsoDate(snapshotDate)) {
    throw new SnapshotError(`The snapshot date must be written YYYY-MM-DD, got "${snapshotDate}".`);
  }
  const items: Array<{ agent: ListedAgent; inputs: AuditInputs }> = [];
  for (const [index, agent] of agents.entries()) {
    let inputs: AuditInputs;
    try {
      inputs = await fetchInputs(agent.address);
    } catch (error) {
      const code = (error as { code?: unknown }).code;
      const reason = error instanceof Error ? error.message : String(error);
      throw new SnapshotError(
        `Snapshot stopped at ${agent.address} (${agent.name}): ${
          typeof code === "string" ? `${code}: ` : ""
        }${reason}`,
      );
    }
    items.push({ agent, inputs });
    options.onProgress?.(index + 1, agents.length, agent);
  }
  return assembleSnapshot(
    snapshotDate,
    items,
    options.includeInputs === undefined ? {} : { includeInputs: options.includeInputs },
  );
}
