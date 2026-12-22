import { describe, expect, it } from "vitest";
import { canonicalJson } from "@/engine/canonical";
import { LEADERBOARD_SCHEMA_VERSION, METHOD_VERSION } from "@/engine/constants";
import { sha256Hex } from "@/engine/hash";
import {
  buildLeaderboard,
  hashLeaderboard,
  type LeaderboardEntry,
  rankRows,
  serializeLeaderboard,
  UNRANKED_REASON_PRECEDENCE,
  unrankedReason,
  unrankedReasons,
} from "@/engine/leaderboard";
import { buildReport, type Flag, type Report } from "@/engine/report";
import { leaderboardSchema } from "@/snapshot/schema";
import { inputs } from "./helpers";

const BASE = buildReport(inputs());

const address = (suffix: string) => `0x${suffix.padStart(40, "0")}`;

/** A report with the figures a leaderboard row reads, and nothing else changed. */
function report(
  suffix: string,
  figures: { return: number | null; worstDrop: number | null; ratio: number | null },
  options: { shortRecord?: boolean; flags?: Flag[]; kind?: "account" | "vault" } = {},
): Report {
  return {
    ...BASE,
    subject: { ...BASE.subject, address: address(suffix), kind: options.kind ?? "account" },
    record: { ...BASE.record, days: 100, shortRecord: options.shortRecord ?? false },
    figures: {
      ...BASE.figures,
      return: figures.return,
      worstDrop: figures.worstDrop,
      riskAdjustedReturn: figures.ratio,
      vsBtc: figures.return,
    },
    flags: options.flags ?? [],
  };
}

const entry = (
  value: Report,
  name = `name ${value.subject.address.slice(-2)}`,
): LeaderboardEntry => ({
  name,
  aiClaim: null,
  report: value,
  reportSha256: sha256Hex(value.subject.address),
});

const ranked = (suffix: string, ratio: number) =>
  report(suffix, { return: ratio / 2, worstDrop: 0.5, ratio });
const ZERO_DROP: Flag[] = [{ code: "zero_worst_drop" }];
const NOT_COMPUTABLE: Flag[] = [{ code: "not_computable" }, { code: "step_floored", count: 1 }];
const NONE = { return: null, worstDrop: null, ratio: null };

describe("unranked reason (spec 06.4, ADR 0006, ADR 0018)", () => {
  it("is null for a long record with a ratio", () => {
    expect(unrankedReason(ranked("a1", 1.5))).toBeNull();
    expect(unrankedReason(ranked("a1", -0.8))).toBeNull();
  });

  it("is short_record for a short record, even with a ratio", () => {
    expect(
      unrankedReason({ ...ranked("a1", 9), record: { ...BASE.record, shortRecord: true } }),
    ).toBe("short_record");
  });

  it("is zero_worst_drop when the worst drop is zero and the ratio is n/a", () => {
    const value = report("a1", { return: 0.2, worstDrop: 0, ratio: null }, { flags: ZERO_DROP });
    expect(unrankedReason(value)).toBe("zero_worst_drop");
  });

  it("is not_computable when the return-index figures are null", () => {
    expect(unrankedReason(report("a1", NONE, { flags: NOT_COMPUTABLE }))).toBe("not_computable");
  });

  it("is pnl_outside_return for either flag of ADR 0037, even with a ratio", () => {
    const figures = { return: 0.3, worstDrop: 0.05, ratio: 6 };
    const before: Flag[] = [{ code: "pnl_before_record" }];
    const skipped: Flag[] = [{ code: "pnl_in_skipped_steps" }];
    expect(unrankedReason(report("a1", figures, { flags: before }))).toBe("pnl_outside_return");
    expect(unrankedReason(report("a1", figures, { flags: skipped }))).toBe("pnl_outside_return");
    // Skipped steps under the limit do not unrank.
    const underLimit: Flag[] = [{ code: "steps_skipped_low_capital", count: 2 }];
    expect(unrankedReason(report("a1", figures, { flags: underLimit }))).toBeNull();
    // A short record is named first.
    expect(unrankedReasons(report("a1", figures, { flags: before, shortRecord: true }))).toEqual([
      "short_record",
      "pnl_outside_return",
    ]);
  });

  it("lists a row with a large PnL outside its return after the ranked rows", () => {
    const outside = report(
      "a1",
      { return: 0.3, worstDrop: 0.05, ratio: 6 },
      { flags: [{ code: "pnl_before_record" }] },
    );
    const board = buildLeaderboard("2026-12-22", [entry(outside), entry(ranked("b2", 1.5))]);
    expect(board.rows.map((row) => [row.address.slice(-2), row.rank, row.unrankedReason])).toEqual([
      ["b2", 1, null],
      ["a1", null, "pnl_outside_return"],
    ]);
    expect(leaderboardSchema.safeParse(board).success).toBe(true);
  });

  it("applies the precedence not_computable, short_record, pnl_outside_return, zero_worst_drop", () => {
    expect(UNRANKED_REASON_PRECEDENCE).toEqual([
      "not_computable",
      "short_record",
      "pnl_outside_return",
      "zero_worst_drop",
    ]);
    // Floored and short: every reason applies, the first is shown.
    const all = report("a1", NONE, { flags: NOT_COMPUTABLE, shortRecord: true });
    expect(unrankedReasons(all)).toEqual(["not_computable", "short_record", "zero_worst_drop"]);
    expect(unrankedReason(all)).toBe("not_computable");
    // Short with a zero worst drop.
    const shortZero = report(
      "a1",
      { return: 0.1, worstDrop: 0, ratio: null },
      { flags: ZERO_DROP, shortRecord: true },
    );
    expect(unrankedReasons(shortZero)).toEqual(["short_record", "zero_worst_drop"]);
    expect(unrankedReason(shortZero)).toBe("short_record");
  });

  it("never ranks a row whose ratio is missing, whatever its flags say", () => {
    expect(unrankedReason(report("a1", { return: 0.1, worstDrop: 0.1, ratio: null }))).toBe(
      "zero_worst_drop",
    );
  });

  it("gives every recorded reason a real report from the engine", () => {
    // A two-reading record with a gain: one day long, no fills, never below its high.
    expect(unrankedReasons(BASE)).toEqual(["short_record", "zero_worst_drop"]);
  });
});

describe("ranking (spec 06.4)", () => {
  it("sorts ranked rows by risk-adjusted return, highest first, and numbers them from 1", () => {
    const rows = rankRows(
      [ranked("01", 0.5), ranked("02", 3), ranked("03", 1.25)].map((r) => entry(r)),
    );
    expect(rows.map((row) => [row.rank, row.riskAdjustedReturn])).toEqual([
      [1, 3],
      [2, 1.25],
      [3, 0.5],
    ]);
    expect(rows.every((row) => row.unrankedReason === null)).toBe(true);
  });

  it("sorts a negative return below a profitable one by its negative ratio", () => {
    // ADR 0006: among losses the ratio closer to zero ranks higher, odd as that is.
    const rows = rankRows(
      [ranked("01", -2), ranked("02", 0.1), ranked("03", -0.4), ranked("04", 0)].map((r) =>
        entry(r),
      ),
    );
    expect(rows.map((row) => row.riskAdjustedReturn)).toEqual([0.1, 0, -0.4, -2]);
    expect(rows.map((row) => row.rank)).toEqual([1, 2, 3, 4]);
  });

  it("breaks ties by address ascending", () => {
    const rows = rankRows(
      [ranked("0c", 1), ranked("0a", 1), ranked("0b", 1), ranked("09", 2)].map((r) => entry(r)),
    );
    expect(rows.map((row) => row.address)).toEqual([
      address("09"),
      address("0a"),
      address("0b"),
      address("0c"),
    ]);
    expect(rows.map((row) => row.rank)).toEqual([1, 2, 3, 4]);
  });

  it("lists unranked rows after the ranked ones, by address, with rank null and the reason", () => {
    const rows = rankRows(
      [
        report("0f", NONE, { flags: NOT_COMPUTABLE }),
        ranked("0e", -1),
        report("0b", { return: 0.3, worstDrop: 0, ratio: null }, { flags: ZERO_DROP }),
        { ...ranked("0d", 50), record: { ...BASE.record, shortRecord: true } },
        ranked("0c", 2),
        report("0a", NONE, { flags: NOT_COMPUTABLE, shortRecord: true }),
      ].map((r) => entry(r)),
    );
    expect(rows.map((row) => [row.address.slice(-2), row.rank, row.unrankedReason])).toEqual([
      ["0c", 1, null],
      ["0e", 2, null],
      ["0a", null, "not_computable"],
      ["0b", null, "zero_worst_drop"],
      ["0d", null, "short_record"],
      ["0f", null, "not_computable"],
    ]);
  });

  it("does not depend on the order of the list", () => {
    const entries = [
      ranked("03", 1),
      ranked("01", 1),
      report("02", NONE, { flags: NOT_COMPUTABLE }),
    ].map((r) => entry(r));
    expect(rankRows([...entries].reverse())).toEqual(rankRows(entries));
  });

  it("copies the row's figures from the report, null as null, and the name and claim from the list", () => {
    const claim = { source: "https://example.com/claim", claimedBy: "Example" };
    const value = report(
      "0a",
      { return: 0.12, worstDrop: 0.31, ratio: 0.387097 },
      { kind: "vault" },
    );
    const [row] = rankRows([{ ...entry(value, "Listed name"), aiClaim: claim }]);
    expect(row).toEqual({
      rank: 1,
      unrankedReason: null,
      address: address("0a"),
      name: "Listed name",
      kind: "vault",
      aiClaim: claim,
      reportSha256: sha256Hex(address("0a")),
      asOf: value.asOf,
      return: 0.12,
      worstDrop: 0.31,
      riskAdjustedReturn: 0.387097,
      vsBtc: 0.12,
      recordDays: 100,
    });
    const [unranked] = rankRows([entry(report("0b", NONE, { flags: NOT_COMPUTABLE }))]);
    expect(unranked).toMatchObject({
      return: null,
      worstDrop: null,
      riskAdjustedReturn: null,
      aiClaim: null,
    });
  });
});

describe("leaderboard.json (spec 06.3)", () => {
  const entries = [
    ranked("02", 1),
    ranked("01", 2),
    report("03", NONE, { flags: NOT_COMPUTABLE }),
  ].map((r) => entry(r));

  it("has the shape of the spec and matches the schema the site reads it with", () => {
    const leaderboard = buildLeaderboard("2026-12-23", entries);
    expect(leaderboard).toMatchObject({
      schemaVersion: LEADERBOARD_SCHEMA_VERSION,
      methodVersion: METHOD_VERSION,
      snapshotDate: "2026-12-23",
      listed: 3,
    });
    expect(leaderboard.rows).toHaveLength(3);
    expect(leaderboardSchema.parse(JSON.parse(serializeLeaderboard(leaderboard)))).toEqual(
      leaderboard,
    );
  });

  it("is canonical JSON hashed with SHA-256, the same bytes on every run", () => {
    const first = serializeLeaderboard(buildLeaderboard("2026-12-23", entries));
    const second = serializeLeaderboard(buildLeaderboard("2026-12-23", [...entries].reverse()));
    expect(second).toBe(first);
    expect(first).toBe(canonicalJson(JSON.parse(first)));
    expect(hashLeaderboard(first)).toBe(sha256Hex(first));
    expect(hashLeaderboard(first)).toMatch(/^[0-9a-f]{64}$/);
  });

  it("holds no time but the snapshot date it was given", () => {
    const a = buildLeaderboard("2026-12-23", entries);
    const b = buildLeaderboard("2026-12-24", entries);
    expect({ ...b, snapshotDate: a.snapshotDate }).toEqual(a);
    expect(hashLeaderboard(serializeLeaderboard(a))).not.toBe(
      hashLeaderboard(serializeLeaderboard(b)),
    );
  });
});
