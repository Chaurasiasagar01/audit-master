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
import { METHOD_VERSION, SCHEMA_VERSION } from "@/engine/constants";
import { buildReport, hashReport, type Report, serializeReport } from "@/engine/report";
import { type Agent, isIsoDate } from "./agents";
import { FALLBACK_ERROR_CODES } from "./fallback";

/**
 * Assembles a frozen snapshot (spec 06.2) from the agent list and each
 * address's raw inputs. No I/O and no clock: `pnpm snapshot` fetches the
 * inputs and writes the files; the determinism check reads the inputs back
 * and calls the same function.
 */

export const LEADERBOARD_FILE = "leaderboard.json";
export const SUMS_FILE = "SHA256SUMS";
export const CURRENT_FILE = "current.json";
/** Present only in a copy that carried a report over from an earlier one (ADR 0038). */
export const CARRIED_FILE = "carried.json";
/**
 * The oldest report a copy may carry, in days between the copy it was audited
 * for and this one (ADR 0038). Past it the build stops, so an address that
 * can no longer be read is seen and not shown stale for ever.
 */
export const MAX_CARRIED_DAYS = 7;

const daysBetween = (from: string, to: string): number =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
export const inputsFile = (address: string) => `inputs/${address}.json`;
export const reportFile = (address: string) => `reports/${address}.json`;

/** What the list says about an address. The rest of a row comes from the engine. */
export type ListedAgent = Pick<Agent, "address" | "name" | "kind" | "aiClaim">;

/**
 * A report that was not audited afresh for this copy (ADR 0038): the fetch
 * failed, and the report of the latest earlier copy stands in, byte for byte.
 */
export type CarriedOver = {
  address: string;
  /** The date of the copy the report was audited for. */
  fromDate: string;
  /** Why the fresh audit failed: one of FALLBACK_ERROR_CODES. */
  code: string;
};

/** What an earlier copy holds for an address: the report's bytes, and the copy it was audited for. */
export type EarlierReport = { json: string; fromDate: string };

/** One listed address with what its row is built from: fresh inputs, or an earlier report. */
export type SnapshotItem =
  | { agent: ListedAgent; inputs: AuditInputs }
  | { agent: ListedAgent; carried: EarlierReport & { code: string } };

/** The content of carried.json: canonical JSON, by address. */
export function carriedJson(carried: readonly CarriedOver[]): string {
  return canonicalJson({
    carried: [...carried].sort((a, b) => compareCodePoints(a.address, b.address)),
  });
}

export type Snapshot = {
  snapshotDate: string;
  /** The addresses whose report was carried over. Empty for an ordinary copy. */
  carried: CarriedOver[];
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

/**
 * An earlier report read for a carry-over. It must be this address's, and of
 * the method and shape this build writes: a copy never mixes two methods.
 */
function carriedReport(agent: ListedAgent, json: string): Report {
  let report: Report;
  try {
    report = JSON.parse(json) as Report;
  } catch {
    throw new SnapshotError(`${agent.address}: its earlier report is not JSON.`);
  }
  if (report.subject?.address !== agent.address) {
    throw new SnapshotError(`${agent.address}: its earlier report is for another address.`);
  }
  if (report.methodVersion !== METHOD_VERSION || report.schemaVersion !== SCHEMA_VERSION) {
    throw new SnapshotError(
      `${agent.address} (${agent.name}): its earlier report was made with method ${report.methodVersion}, schema ${report.schemaVersion}; this copy is ${METHOD_VERSION}, schema ${SCHEMA_VERSION}.`,
    );
  }
  return report;
}

export function assembleSnapshot(
  snapshotDate: string,
  items: ReadonlyArray<SnapshotItem>,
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
  const carried: CarriedOver[] = [];
  for (const item of items) {
    const { agent } = item;
    if (files.has(reportFile(agent.address))) {
      throw new SnapshotError(`${agent.address}: listed twice.`);
    }
    let report: Report;
    let serialized: string;
    if ("carried" in item) {
      // The earlier report's bytes, unchanged: it keeps its own hash.
      serialized = item.carried.json;
      report = carriedReport(agent, serialized);
      carried.push({
        address: agent.address,
        fromDate: item.carried.fromDate,
        code: item.carried.code,
      });
    } else {
      if (item.inputs.address !== agent.address) {
        throw new SnapshotError(`${agent.address}: its inputs are for ${item.inputs.address}.`);
      }
      report = buildReport(item.inputs);
      serialized = serializeReport(report);
      if (includeInputs) files.set(inputsFile(agent.address), canonicalJson(item.inputs));
    }
    // The kind on the leaderboard is the engine's. A list that disagrees is wrong.
    if (report.subject.kind !== agent.kind) {
      throw new SnapshotError(
        `${agent.address} (${agent.name}): the list says "${agent.kind}" but Hyperliquid says "${report.subject.kind}".`,
      );
    }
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
  if (carried.length > 0) files.set(CARRIED_FILE, carriedJson(carried));
  files.set(SUMS_FILE, sha256Sums(files));
  const leaderboardSha256 = hashLeaderboard(serializedLeaderboard);
  return {
    snapshotDate,
    carried,
    leaderboard,
    leaderboardSha256,
    files,
    current: currentJson(snapshotDate, leaderboardSha256),
  };
}

/**
 * Runs the list one address at a time. A snapshot never has silent gaps
 * (spec 06.2): an address that fails stops the build with a message naming
 * it, with one exception (ADR 0038).
 *
 * With `earlierReport`, an address whose fetch did not complete (the codes of
 * FALLBACK_ERROR_CODES: Hyperliquid could not be read) is given the report of
 * the latest earlier copy instead, and the copy names it in carried.json.
 * The build still stops when there is no such report, when it was made with
 * another method, when the failure is a finding about the address, or when
 * no address at all could be audited afresh.
 */
export async function buildSnapshot(options: {
  snapshotDate: string;
  agents: readonly Agent[];
  fetchInputs: (address: string) => Promise<AuditInputs>;
  includeInputs?: boolean;
  /** The report an earlier copy holds for an address, or null. Omit to never carry over. */
  earlierReport?: (address: string) => EarlierReport | null;
  onProgress?: (done: number, total: number, agent: Agent) => void;
  onCarried?: (agent: Agent, carried: CarriedOver, reason: string) => void;
}): Promise<Snapshot> {
  const { snapshotDate, agents, fetchInputs, earlierReport } = options;
  if (!isIsoDate(snapshotDate)) {
    throw new SnapshotError(`The snapshot date must be written YYYY-MM-DD, got "${snapshotDate}".`);
  }
  const items: SnapshotItem[] = [];
  let fresh = 0;
  for (const [index, agent] of agents.entries()) {
    try {
      items.push({ agent, inputs: await fetchInputs(agent.address) });
      fresh += 1;
    } catch (error) {
      const code = (error as { code?: unknown }).code;
      const reason = error instanceof Error ? error.message : String(error);
      const stopped = `Snapshot stopped at ${agent.address} (${agent.name}): ${
        typeof code === "string" ? `${code}: ` : ""
      }${reason}`;
      const transient =
        typeof code === "string" && (FALLBACK_ERROR_CODES as readonly string[]).includes(code);
      if (earlierReport === undefined || !transient) throw new SnapshotError(stopped);
      const earlier = earlierReport(agent.address);
      if (earlier === null) {
        throw new SnapshotError(`${stopped} No earlier copy holds a report to use in its place.`);
      }
      // Checked here, so the build stops at this address and not at the end.
      carriedReport(agent, earlier.json);
      const age = daysBetween(earlier.fromDate, snapshotDate);
      if (age > MAX_CARRIED_DAYS) {
        throw new SnapshotError(
          `${stopped} Its last report is of ${earlier.fromDate}, ${age} days old; a report is carried for at most ${MAX_CARRIED_DAYS}.`,
        );
      }
      items.push({ agent, carried: { ...earlier, code: code as string } });
      options.onCarried?.(
        agent,
        { address: agent.address, fromDate: earlier.fromDate, code: code as string },
        reason,
      );
    }
    options.onProgress?.(index + 1, agents.length, agent);
  }
  if (agents.length > 0 && fresh === 0) {
    throw new SnapshotError(
      "Snapshot stopped: no address could be audited afresh, so there is nothing new to save.",
    );
  }
  return assembleSnapshot(
    snapshotDate,
    items,
    options.includeInputs === undefined ? {} : { includeInputs: options.includeInputs },
  );
}
