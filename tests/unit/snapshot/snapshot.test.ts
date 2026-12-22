import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { sha256Hex } from "@/engine/hash";
import { serializeLeaderboard } from "@/engine/leaderboard";
import { diskCache } from "@/hyperliquid/cache";
import { fetchInputs } from "@/hyperliquid/fetchInputs";
import { type Agent, parseAgentList } from "@/snapshot/agents";
import { buildSnapshot, type Snapshot, SnapshotError } from "@/snapshot/build";
import {
  earlierReports,
  listDailyCopies,
  readPublishedSnapshot,
  SNAPSHOT_ROOT,
  verifySnapshot,
  writeSnapshot,
} from "@/snapshot/files";
import { fixture, manifest, offlineClient, RESPONSES_DIR } from "../../fixtures/replay";

const ROOT = path.resolve(__dirname, "../../..");
const DATE = "2026-12-20";
const fixtureAgents = parseAgentList(
  JSON.parse(readFileSync(path.join(ROOT, "tests/fixtures/agents.json"), "utf8")),
);
const goldenHashes = JSON.parse(
  readFileSync(path.join(ROOT, "tests/golden/report-hashes.json"), "utf8"),
) as Record<string, { address: string; reportSha256: string }>;
const goldenLeaderboard = readFileSync(
  path.join(ROOT, "tests/golden/leaderboard.fixtures.json"),
  "utf8",
);

/** What `pnpm snapshot` does, against the recordings: the snapshot budgets, no network. */
const replay = (address: string) =>
  fetchInputs(address, diskCache(RESPONSES_DIR), {
    client: offlineClient,
    now: () => manifest.recordedAt,
  });

const build = (agents: readonly Agent[] = fixtureAgents): Promise<Snapshot> =>
  buildSnapshot({ snapshotDate: DATE, agents, fetchInputs: replay });

const temporary: string[] = [];
function tempRoot(): string {
  const directory = mkdtempSync(path.join(tmpdir(), "snapshot-test-"));
  temporary.push(directory);
  return directory;
}
afterAll(() => {
  for (const directory of temporary) rmSync(directory, { recursive: true, force: true });
});

describe("snapshot determinism (spec 06.2, spec 07.5)", () => {
  it("two runs write identical bytes for every file", async () => {
    const first = await build();
    const second = await build([...fixtureAgents].reverse());
    expect([...second.files.keys()].sort()).toEqual([...first.files.keys()].sort());
    for (const [file, content] of first.files) {
      expect(Buffer.from(second.files.get(file)!).equals(Buffer.from(content)), file).toBe(true);
    }
    expect(second.leaderboardSha256).toBe(first.leaderboardSha256);
    expect(second.current).toBe(first.current);
  });

  it("writes one input and one report per address, the leaderboard and SHA256SUMS", async () => {
    const snapshot = await build();
    const expected = fixtureAgents.flatMap(({ address }) => [
      `inputs/${address}.json`,
      `reports/${address}.json`,
    ]);
    expect([...snapshot.files.keys()].sort()).toEqual(
      [...expected, "leaderboard.json", "SHA256SUMS"].sort(),
    );
    const sums = snapshot.files.get("SHA256SUMS")!.trimEnd().split("\n");
    expect(sums).toHaveLength(snapshot.files.size - 1);
    for (const line of sums) {
      const [hash, file] = line.split("  ");
      expect(sha256Hex(snapshot.files.get(file!)!), file).toBe(hash);
    }
  });

  it("reproduces the committed fixture leaderboard and its hash", async () => {
    const snapshot = await build();
    expect(snapshot.files.get("leaderboard.json")).toBe(goldenLeaderboard);
    expect(snapshot.leaderboardSha256).toBe(sha256Hex(goldenLeaderboard));
    expect(JSON.parse(snapshot.current)).toEqual({
      date: DATE,
      leaderboardSha256: sha256Hex(goldenLeaderboard),
    });
  });

  it("every row's report is the bytes the live route serves for that address", async () => {
    // Same engine, same inputs (ADR 0002, ADR 0020): the row's hash is the audit page's hash.
    const snapshot = await build();
    const byAddress = new Map(Object.values(goldenHashes).map((g) => [g.address, g.reportSha256]));
    expect(snapshot.leaderboard.rows).toHaveLength(6);
    for (const row of snapshot.leaderboard.rows) {
      expect(row.reportSha256).toBe(byAddress.get(row.address));
      expect(sha256Hex(snapshot.files.get(`reports/${row.address}.json`)!)).toBe(row.reportSha256);
    }
  });

  it("ranks three long records and gives the other three their reason", async () => {
    const { leaderboard } = await build();
    const label = (address: string) => manifest.accounts.find((a) => a.address === address)!.label;
    expect(
      leaderboard.rows.map((row) => [label(row.address), row.rank, row.unrankedReason]),
    ).toEqual([
      ["account-long-record", 1, null],
      ["vault-small", 2, null],
      ["account-perp-only", 3, null],
      ["vault-young", null, "short_record"],
      // +$13,202 of PnL in a skipped step (ADR 0037).
      ["account-active", null, "pnl_outside_return"],
      ["vault-hlp", null, "short_record"],
    ]);
    const unranked = leaderboard.rows.filter((row) => row.rank === null).map((row) => row.address);
    expect(unranked).toEqual([...unranked].sort());
    expect(leaderboard.rows.every((row) => row.aiClaim === null)).toBe(true);
  });
});

describe("a snapshot never has silent gaps (spec 06.2)", () => {
  const listed = (label: string, kind: "account" | "vault" = "account"): Agent => ({
    address: fixture(label).address,
    name: `Listed ${label}`,
    kind,
    addedOn: DATE,
  });

  it("stops at an agent wallet left in the list, and names it", async () => {
    const agents = [
      listed("account-active"),
      listed("agent-wallet"),
      listed("vault-small", "vault"),
    ];
    const error = await build(agents).then(
      () => null,
      (reason: unknown) => reason,
    );
    expect(error).toBeInstanceOf(SnapshotError);
    const message = (error as Error).message;
    expect(message).toContain(fixture("agent-wallet").address);
    expect(message).toContain("Listed agent-wallet");
    expect(message).toContain("agent_wallet");
  });

  it("stops at an address with no history, and names it", async () => {
    await expect(build([listed("never-used")])).rejects.toThrow(
      new RegExp(`${fixture("never-used").address}.*no_history`),
    );
  });

  it("stops when the list's kind is not what Hyperliquid says", async () => {
    await expect(build([listed("vault-small", "account")])).rejects.toThrow(
      /the list says "account" but Hyperliquid says "vault"/,
    );
  });

  it("refuses a snapshot date that is not a date", async () => {
    await expect(
      buildSnapshot({ snapshotDate: "today", agents: fixtureAgents, fetchInputs: replay }),
    ).rejects.toThrow(/YYYY-MM-DD/);
  });
});

describe("an address Hyperliquid could not be read for keeps its earlier report (ADR 0038)", () => {
  const NEXT = "2026-12-21";
  const failing = fixture("account-active").address;
  const failure = (code: string, message = "Hyperliquid returned a body that is not JSON.") =>
    Object.assign(new Error(message), { code });
  /** `replay`, except that one address fails with the given error. */
  const replayFailing = (error: Error, addresses: readonly string[] = [failing]) => {
    return (address: string) =>
      addresses.includes(address) ? Promise.reject(error) : replay(address);
  };
  /** A daily copy as the job writes it: no inputs. */
  const daily = (
    snapshotDate: string,
    fetchInputs: (address: string) => ReturnType<typeof replay>,
    root?: string,
  ) =>
    buildSnapshot({
      snapshotDate,
      agents: fixtureAgents,
      fetchInputs,
      includeInputs: false,
      ...(root === undefined ? {} : { earlierReport: earlierReports(root) }),
    });

  it("carries the report over, byte for byte, and says so in carried.json", async () => {
    const root = tempRoot();
    const first = await daily(DATE, replay);
    writeSnapshot(root, first);
    expect(first.carried).toEqual([]);
    expect(first.files.has("carried.json")).toBe(false);

    const carriedLog: string[] = [];
    const second = await buildSnapshot({
      snapshotDate: NEXT,
      agents: fixtureAgents,
      fetchInputs: replayFailing(failure("upstream_error")),
      includeInputs: false,
      earlierReport: earlierReports(root),
      onCarried: (agent, carried, reason) =>
        carriedLog.push(`${agent.name}|${carried.fromDate}|${carried.code}|${reason}`),
    });
    expect(second.carried).toEqual([{ address: failing, fromDate: DATE, code: "upstream_error" }]);
    expect(carriedLog).toEqual([
      `Recorded fixture account-active|${DATE}|upstream_error|Hyperliquid returned a body that is not JSON.`,
    ]);
    expect(second.files.get(`reports/${failing}.json`)).toBe(
      first.files.get(`reports/${failing}.json`),
    );
    expect(second.files.get("carried.json")).toBe(
      `{"carried":[{"address":"${failing}","code":"upstream_error","fromDate":"${DATE}"}]}`,
    );
    expect(second.files.get("SHA256SUMS")).toContain("  carried.json\n");
    // Every address is still listed, and the row is the earlier report's.
    expect(second.leaderboard.rows).toHaveLength(fixtureAgents.length);
    const row = (snapshot: Snapshot) =>
      snapshot.leaderboard.rows.find((candidate) => candidate.address === failing)!;
    expect(row(second)).toEqual(row(first));

    writeSnapshot(root, second);
    expect(readPublishedSnapshot(root)!.date).toBe(NEXT);
    expect(verifySnapshot(root)).toEqual([]);
  });

  it("carries over on rate_limited too, and keeps the first date through a second carry", async () => {
    const root = tempRoot();
    writeSnapshot(root, await daily(DATE, replay));
    writeSnapshot(root, await daily(NEXT, replayFailing(failure("rate_limited")), root));
    const third = await daily("2026-12-22", replayFailing(failure("upstream_error")), root);
    expect(third.carried).toEqual([{ address: failing, fromDate: DATE, code: "upstream_error" }]);
  });

  it("carries a report for at most 7 days, then stops", async () => {
    const root = tempRoot();
    writeSnapshot(root, await daily(DATE, replay));
    const failingFetch = replayFailing(failure("upstream_error"));
    // 2026-12-20 + 7 days: still carried.
    const seventh = await daily("2026-12-27", failingFetch, root);
    expect(seventh.carried).toEqual([{ address: failing, fromDate: DATE, code: "upstream_error" }]);
    // One day more: the build stops and names the address and the age.
    await expect(daily("2026-12-28", failingFetch, root)).rejects.toThrow(
      new RegExp(`Snapshot stopped at ${failing}.*${DATE}, 8 days old.*at most 7`),
    );
  });

  it("drops the record when the same date is built again and nothing fails", async () => {
    const root = tempRoot();
    writeSnapshot(root, await daily(DATE, replay));
    writeSnapshot(root, await daily(NEXT, replayFailing(failure("upstream_error")), root));
    expect(existsSync(path.join(root, NEXT, "carried.json"))).toBe(true);
    writeSnapshot(root, await daily(NEXT, replay, root));
    expect(existsSync(path.join(root, NEXT, "carried.json"))).toBe(false);
    expect(verifySnapshot(root)).toEqual([]);
  });

  it("still stops without an earlier copy, and names the address", async () => {
    const error = await daily(NEXT, replayFailing(failure("upstream_error")), tempRoot()).then(
      () => null,
      (reason: unknown) => reason,
    );
    expect(error).toBeInstanceOf(SnapshotError);
    expect((error as Error).message).toContain(failing);
    expect((error as Error).message).toContain("No earlier copy holds a report");
  });

  it("still stops when it is not asked to carry over", async () => {
    await expect(daily(NEXT, replayFailing(failure("upstream_error")))).rejects.toThrow(
      new RegExp(`Snapshot stopped at ${failing}.*upstream_error`),
    );
  });

  it("still stops on a finding about the address, whatever an earlier copy holds", async () => {
    const root = tempRoot();
    writeSnapshot(root, await daily(DATE, replay));
    await expect(
      daily(NEXT, replayFailing(failure("no_history", "No history.")), root),
    ).rejects.toThrow(/no_history/);
    await expect(daily(NEXT, replayFailing(new Error("a bug")), root)).rejects.toThrow(/a bug/);
  });

  it("still stops when the earlier report was made with another method", async () => {
    const root = tempRoot();
    const first = await daily(DATE, replay);
    writeSnapshot(root, first);
    const older = (address: string) => {
      const report = earlierReports(root)(address);
      return report === null
        ? null
        : {
            ...report,
            json: report.json.replace(/"methodVersion":"[^"]+"/, '"methodVersion":"1.0.0"'),
          };
    };
    await expect(
      buildSnapshot({
        snapshotDate: NEXT,
        agents: fixtureAgents,
        fetchInputs: replayFailing(failure("upstream_error")),
        includeInputs: false,
        earlierReport: older,
      }),
    ).rejects.toThrow(/made with method 1\.0\.0/);
  });

  it("still stops when no address at all could be read", async () => {
    const root = tempRoot();
    writeSnapshot(root, await daily(DATE, replay));
    const all = fixtureAgents.map((agent) => agent.address);
    await expect(daily(NEXT, replayFailing(failure("upstream_error"), all), root)).rejects.toThrow(
      /no address could be audited afresh/,
    );
  });

  it("does not use a report that no longer hashes to its row", async () => {
    const root = tempRoot();
    writeSnapshot(root, await daily(DATE, replay));
    const file = path.join(root, DATE, `reports/${failing}.json`);
    writeFileSync(
      file,
      readFileSync(file, "utf8").replace('"schemaVersion":8', '"schemaVersion":9'),
    );
    expect(earlierReports(root)(failing)).toBeNull();
    expect(earlierReports(root)(fixture("vault-small").address)).not.toBeNull();
    expect(earlierReports(tempRoot())(failing)).toBeNull();
  });

  it("the check refuses a carried.json that is changed, or names an unlisted address", async () => {
    const root = tempRoot();
    writeSnapshot(root, await daily(DATE, replay));
    writeSnapshot(root, await daily(NEXT, replayFailing(failure("upstream_error")), root));
    const file = path.join(root, NEXT, "carried.json");
    const original = readFileSync(file, "utf8");

    writeFileSync(file, original.replace(DATE, "2026-12-19"));
    expect(verifySnapshot(root)).toContain("SHA256SUMS is not what the engine produces.");

    const other = "0x00000000000000000000000000000000000000aa";
    writeFileSync(file, original.replace(failing, other));
    expect(verifySnapshot(root)).toEqual([`carried.json names ${other}, which is not listed.`]);

    writeFileSync(file, original);
    expect(verifySnapshot(root)).toEqual([]);
  });
});

describe("the snapshot on disk", () => {
  it("is absent until one is published", () => {
    expect(readPublishedSnapshot(tempRoot())).toBeNull();
  });

  it("reads back what was written, and reproduces from its inputs", async () => {
    const root = tempRoot();
    const snapshot = await build();
    writeSnapshot(root, snapshot);
    for (const [file, content] of snapshot.files) {
      expect(readFileSync(path.join(root, DATE, file), "utf8"), file).toBe(content);
    }
    const published = readPublishedSnapshot(root)!;
    expect(published.date).toBe(DATE);
    expect(published.leaderboardSha256).toBe(snapshot.leaderboardSha256);
    expect(published.leaderboard).toEqual(snapshot.leaderboard);
    expect(verifySnapshot(root)).toEqual([]);
  });

  it("a file of an address that is not listed fails the check, and a rebuild removes it", async () => {
    const root = tempRoot();
    const snapshot = await build();
    writeSnapshot(root, snapshot);
    const stray = "0x00000000000000000000000000000000000000aa.json";
    for (const folder of ["inputs", "reports"]) {
      writeFileSync(path.join(root, DATE, folder, stray), "{}", "utf8");
    }
    expect(verifySnapshot(root)).toEqual([
      `inputs/${stray} does not belong to any listed address.`,
      `reports/${stray} does not belong to any listed address.`,
    ]);
    writeSnapshot(root, snapshot);
    expect(verifySnapshot(root)).toEqual([]);
  });

  it("refuses a leaderboard whose bytes do not match the published hash", async () => {
    const root = tempRoot();
    const snapshot = await build();
    writeSnapshot(root, snapshot);
    const file = path.join(root, DATE, "leaderboard.json");
    writeFileSync(file, readFileSync(file, "utf8").replace('"rank":1', '"rank":7'));
    expect(() => readPublishedSnapshot(root)).toThrow(/hashes to/);
  });

  it("the determinism check names a report or an input that was changed", async () => {
    const root = tempRoot();
    const snapshot = await build();
    writeSnapshot(root, snapshot);
    const { address } = fixture("account-active");

    const reportPath = path.join(root, DATE, `reports/${address}.json`);
    const original = readFileSync(reportPath, "utf8");
    writeFileSync(reportPath, original.replace('"schemaVersion":8', '"schemaVersion":9'));
    expect(verifySnapshot(root)).toEqual([
      `reports/${address}.json is not what the engine produces.`,
    ]);
    writeFileSync(reportPath, original);
    expect(verifySnapshot(root)).toEqual([]);

    // A changed input changes its report, the leaderboard and the hash.
    const inputsPath = path.join(root, DATE, `inputs/${address}.json`);
    const inputs = readFileSync(inputsPath, "utf8");
    writeFileSync(inputsPath, inputs.replace('"fillsComplete":true', '"fillsComplete":false'));
    const problems = verifySnapshot(root);
    expect(problems).toContain(`reports/${address}.json is not what the engine produces.`);
    expect(problems).toContain("leaderboard.json is not what the engine produces.");
    expect(problems.some((problem) => problem.startsWith("The snapshot hash is"))).toBe(true);
  });
});

describe("a daily copy without its raw inputs (ADR 0025)", () => {
  const withoutInputs = () =>
    buildSnapshot({
      snapshotDate: DATE,
      agents: fixtureAgents,
      fetchInputs: replay,
      includeInputs: false,
    });

  it("holds the reports, the leaderboard and SHA256SUMS, and nothing else", async () => {
    const copy = await withoutInputs();
    const full = await build();
    expect([...copy.files.keys()].some((file) => file.startsWith("inputs/"))).toBe(false);
    expect([...copy.files.keys()].sort()).toEqual(
      [
        ...fixtureAgents.map(({ address }) => `reports/${address}.json`),
        "leaderboard.json",
        "SHA256SUMS",
      ].sort(),
    );
    // Leaving the inputs out changes no report and no leaderboard hash.
    expect(copy.leaderboardSha256).toBe(full.leaderboardSha256);
    expect(copy.files.get("leaderboard.json")).toBe(full.files.get("leaderboard.json"));
    expect(copy.files.get("SHA256SUMS")).not.toContain("inputs/");
  });

  it("is checked from its reports: sound as written", async () => {
    const root = tempRoot();
    writeSnapshot(root, await withoutInputs());
    expect(verifySnapshot(root)).toEqual([]);
  });

  it("the check names a report that was changed", async () => {
    const root = tempRoot();
    writeSnapshot(root, await withoutInputs());
    const address = fixtureAgents[0]!.address;
    const file = path.join(root, DATE, `reports/${address}.json`);
    writeFileSync(file, `${readFileSync(file, "utf8")} `);
    expect(verifySnapshot(root)).toEqual([
      `reports/${address}.json does not hash to its row's reportSha256.`,
    ]);
  });

  it("the check names a leaderboard that is not the ranking of its reports", async () => {
    const root = tempRoot();
    const copy = await withoutInputs();
    writeSnapshot(root, copy);
    // Improve the top row's return, and publish the changed file under its own hash.
    const changed = serializeLeaderboard({
      ...copy.leaderboard,
      rows: copy.leaderboard.rows.map((row, index) =>
        index === 0 ? { ...row, return: row.return! + 1 } : row,
      ),
    });
    expect(changed).not.toBe(copy.files.get("leaderboard.json"));
    writeFileSync(path.join(root, DATE, "leaderboard.json"), changed);
    writeFileSync(
      path.join(root, "current.json"),
      JSON.stringify({ date: DATE, leaderboardSha256: sha256Hex(changed) }),
    );
    const problems = verifySnapshot(root);
    expect(problems).toContain("leaderboard.json is not what the engine produces.");
    expect(problems.some((problem) => problem.startsWith("The snapshot hash is"))).toBe(true);
  });
});

describe("the dated copies on disk (ADR 0025)", () => {
  it("lists every copy, newest first, with the hash of its leaderboard.json", async () => {
    const root = tempRoot();
    expect(listDailyCopies(root)).toEqual([]);
    expect(listDailyCopies(path.join(root, "missing"))).toEqual([]);
    const first = await buildSnapshot({
      snapshotDate: "2026-12-20",
      agents: fixtureAgents,
      fetchInputs: replay,
      includeInputs: false,
    });
    const second = await buildSnapshot({
      snapshotDate: "2026-12-21",
      agents: fixtureAgents.slice(0, 2),
      fetchInputs: replay,
      includeInputs: false,
    });
    writeSnapshot(root, first);
    writeSnapshot(root, second);
    expect(listDailyCopies(root)).toEqual([
      { date: "2026-12-21", leaderboardSha256: second.leaderboardSha256 },
      { date: "2026-12-20", leaderboardSha256: first.leaderboardSha256 },
    ]);
    // current.json names the newest, and the older copy stays whole.
    expect(readPublishedSnapshot(root)?.date).toBe("2026-12-21");
    expect(existsSync(path.join(root, "2026-12-20", "SHA256SUMS"))).toBe(true);
  });
});

describe("the committed snapshot (spec 07.5)", () => {
  const root = path.join(ROOT, SNAPSHOT_ROOT);
  // No copy is committed until the daily job has run.
  it.skipIf(!existsSync(path.join(root, "current.json")))(
    "the newest copy in data/snapshots is sound: every report hashes to its row, and the leaderboard is their ranking",
    () => {
      expect(verifySnapshot(root)).toEqual([]);
    },
  );
});
