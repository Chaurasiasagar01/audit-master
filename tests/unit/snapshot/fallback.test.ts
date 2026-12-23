import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { SCHEMA_VERSION } from "@/engine/constants";
import { diskCache } from "@/hyperliquid/cache";
import type { AuditErrorCode } from "@/hyperliquid/errors";
import { fetchInputs } from "@/hyperliquid/fetchInputs";
import { parseAgentList } from "@/snapshot/agents";
import { buildSnapshot } from "@/snapshot/build";
import {
  FALLBACK_ERROR_CODES,
  type FrozenReport,
  type LiveResult,
  savedCopyMeanwhile,
  usableFrozen,
  withFrozenFallback,
} from "@/snapshot/fallback";
import { readFrozenReport, readPublishedSnapshot, writeSnapshot } from "@/snapshot/files";
import { fixture, manifest, offlineClient, RESPONSES_DIR } from "../../fixtures/replay";

const ROOT = path.resolve(__dirname, "../../..");
const ADDRESS = "0x00000000000000000000000000000000000000aa";
const frozen: FrozenReport = {
  json: JSON.stringify({ schemaVersion: SCHEMA_VERSION }),
  sha256: "f".repeat(64),
  snapshotDate: "2026-12-20",
};
const listed = (address: string) => (address === ADDRESS ? frozen : null);
const failed = (code: AuditErrorCode): LiveResult => ({ ok: false, code });

describe("the saved copy first (ADR 0040)", () => {
  it("is the saved report, marked as standing in for an audit still running", () => {
    expect(savedCopyMeanwhile(frozen)).toEqual({
      ok: true,
      json: frozen.json,
      sha256: frozen.sha256,
      frozen: { snapshotDate: "2026-12-20", pending: true },
    });
  });

  it("is told apart from the copy that stands in for a failed audit", () => {
    const afterFailure = withFrozenFallback(ADDRESS, failed("upstream_error"), listed);
    expect(afterFailure).toMatchObject({ ok: true, frozen: { snapshotDate: "2026-12-20" } });
    expect(afterFailure.ok && afterFailure.frozen?.pending).toBeUndefined();
  });

  it("uses a saved copy only when this build can draw it", () => {
    expect(usableFrozen(ADDRESS, listed)).toBe(frozen);
    expect(usableFrozen("0x00000000000000000000000000000000000000bb", listed)).toBeNull();
    const older = { ...frozen, json: JSON.stringify({ schemaVersion: SCHEMA_VERSION - 1 }) };
    expect(usableFrozen(ADDRESS, () => older)).toBeNull();
  });
});

describe("the frozen-report fallback rule (ADR 0024)", () => {
  it("stands in only for a fetch that did not complete", () => {
    expect([...FALLBACK_ERROR_CODES].sort()).toEqual(["rate_limited", "upstream_error"]);
  });

  it.each(["rate_limited", "upstream_error"] as const)(
    "replaces %s for a listed address with the frozen report and its date",
    (code) => {
      expect(withFrozenFallback(ADDRESS, failed(code), listed)).toEqual({
        ok: true,
        json: frozen.json,
        sha256: frozen.sha256,
        frozen: { snapshotDate: "2026-12-20" },
      });
    },
  );

  it("leaves a live report alone, and never marks it frozen", () => {
    const live: LiveResult = { ok: true, json: "{}", sha256: "a".repeat(64) };
    const result = withFrozenFallback(ADDRESS, live, () => {
      throw new Error("a live report must not look the snapshot up");
    });
    expect(result).toBe(live);
    expect("frozen" in result).toBe(false);
  });

  it.each(["invalid_address", "agent_wallet", "no_history"] as const)(
    "never replaces %s: it is a finding about the address, not a failed fetch",
    (code) => {
      const live: LiveResult = { ok: false, code, master: ADDRESS };
      expect(withFrozenFallback(ADDRESS, live, listed)).toBe(live);
    },
  );

  it("keeps the error for an address that is not listed", () => {
    const live = failed("upstream_error");
    expect(withFrozenFallback("0x00000000000000000000000000000000000000bb", live, listed)).toBe(
      live,
    );
  });

  it("keeps the error when the frozen report is of another schema version", () => {
    const live = failed("upstream_error");
    const older = { ...frozen, json: JSON.stringify({ schemaVersion: SCHEMA_VERSION - 1 }) };
    expect(withFrozenFallback(ADDRESS, live, () => older)).toBe(live);
    expect(withFrozenFallback(ADDRESS, live, () => ({ ...frozen, json: "not json" }))).toBe(live);
  });
});

describe("reading a frozen report from a snapshot on disk", () => {
  const root = mkdtempSync(path.join(tmpdir(), "fallback-test-"));
  afterAll(() => rmSync(root, { recursive: true, force: true }));

  const agents = parseAgentList(
    JSON.parse(readFileSync(path.join(ROOT, "tests/fixtures/agents.json"), "utf8")),
  ).filter(({ address }) => address === fixture("account-active").address);

  const write = async () => {
    const snapshot = await buildSnapshot({
      snapshotDate: "2026-12-20",
      agents,
      fetchInputs: (address) =>
        fetchInputs(address, diskCache(RESPONSES_DIR), {
          client: offlineClient,
          now: () => manifest.recordedAt,
        }),
    });
    writeSnapshot(root, snapshot);
    return { snapshot, published: readPublishedSnapshot(root)! };
  };

  it("returns the committed bytes under the row's report hash", async () => {
    const { snapshot, published } = await write();
    const address = agents[0]!.address;
    expect(readFrozenReport(root, published, address)).toEqual({
      json: snapshot.files.get(`reports/${address}.json`),
      sha256: published.leaderboard.rows[0]!.reportSha256,
    });
  });

  it("returns null for an address that is not listed", async () => {
    const { published } = await write();
    expect(readFrozenReport(root, published, ADDRESS)).toBeNull();
  });

  it("returns null, without throwing, when the file is missing or was changed", async () => {
    const { published } = await write();
    const address = agents[0]!.address;
    const file = path.join(root, "2026-12-20", "reports", `${address}.json`);
    writeFileSync(file, `${readFileSync(file, "utf8")} `, "utf8");
    expect(readFrozenReport(root, published, address)).toBeNull();
    rmSync(file);
    expect(readFrozenReport(root, published, address)).toBeNull();
  });
});
