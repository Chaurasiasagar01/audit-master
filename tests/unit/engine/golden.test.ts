import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { canonicalJson } from "@/engine/canonical";
import { figuresCsv, readingsCsv } from "@/engine/readingsCsv";
import { buildReport, hashReport, serializeReport } from "@/engine/report";
import { candleEndTime } from "@/hyperliquid/fetchInputs";
import { GOLDEN_CSV_LABELS, loadFixtureInputs, manifest } from "../../fixtures/replay";

const GOLDEN = path.resolve(__dirname, "../../golden");
const committed = JSON.parse(
  readFileSync(path.join(GOLDEN, "report-hashes.json"), "utf8"),
) as Record<string, { address: string; reportSha256: string; inputsHash: string }>;
const audited = manifest.accounts.filter((a) => a.expect === "account" || a.expect === "vault");

describe("determinism on recorded fixtures (spec 03.10, day 3)", () => {
  it("has a committed hash for every fixture account", () => {
    expect(Object.keys(committed).sort()).toEqual(audited.map((a) => a.label).sort());
  });

  it.each(audited.map((a) => a.label))(
    "%s: two runs give identical bytes, matching the committed hash",
    async (label) => {
      // Two independent runs: the inputs are rebuilt from the recordings each time.
      const first = serializeReport(buildReport(await loadFixtureInputs(label)));
      const second = serializeReport(buildReport(await loadFixtureInputs(label)));
      expect(Buffer.from(second, "utf8").equals(Buffer.from(first, "utf8"))).toBe(true);
      expect(hashReport(first)).toBe(committed[label]!.reportSha256);
      expect((JSON.parse(first) as { inputsHash: string }).inputsHash).toBe(
        committed[label]!.inputsHash,
      );
      // The file is already canonical: re-serialising its parsed form changes nothing.
      expect(canonicalJson(JSON.parse(first))).toBe(first);
    },
  );
});

describe("the ledger is part of the report (ADR 0023)", () => {
  it("account-active: the recorded ledger is read, listed and hashed", async () => {
    const inputs = await loadFixtureInputs("account-active");
    expect(inputs.ledger).toHaveLength(31);
    expect(inputs.ledgerComplete).toBe(true);
    const report = buildReport(inputs);
    expect(report.timeline.eventsCount).toBe(31);
    expect(report.timeline.events).toHaveLength(31);
    const without = buildReport({ ...inputs, ledger: [] });
    expect(without.inputsHash).not.toBe(report.inputsHash);
  });

  it("vault-hlp: the ledger budget runs out, and the report says so", async () => {
    const report = buildReport(await loadFixtureInputs("vault-hlp"));
    expect(report.timeline.eventsCapped).toBe(true);
    // 9,996 from the oldest, then the 825 of the last days before the recording (ADR 0035).
    expect(report.timeline.eventsCount).toBe(10821);
    expect(report.timeline.events).toHaveLength(50);
    const [gapFrom, gapTo] = report.timeline.eventsGap!;
    expect(new Date(gapFrom).toISOString().slice(0, 10)).toBe("2023-09-04");
    expect(new Date(gapTo).toISOString()).toBe("2026-12-13T00:00:00.000Z");
    // The list is the latest events, after the stretch that was not read.
    expect(report.timeline.events[0]![0]).toBeGreaterThan(gapTo);
    // Bounded by the end of the recording's day, like the candles.
    expect(report.timeline.eventsTo).toBeLessThanOrEqual(candleEndTime(manifest.recordedAt));
    expect(report.timeline.totals.follower_deposit.count).toBeGreaterThan(0);
  });
});

describe("golden CSV exports (spec 03.10, day 2)", () => {
  it.each(GOLDEN_CSV_LABELS)(
    "%s: the committed CSVs are what the engine produces",
    async (label) => {
      const inputs = await loadFixtureInputs(label);
      expect(readingsCsv(inputs)).toBe(
        readFileSync(path.join(GOLDEN, `${label}.readings.csv`), "utf8"),
      );
      expect(figuresCsv(buildReport(inputs))).toBe(
        readFileSync(path.join(GOLDEN, `${label}.figures.csv`), "utf8"),
      );
    },
  );

  it.each(GOLDEN_CSV_LABELS)(
    "%s: the CSV's last index and worst drawdown are the report's figures",
    async (label) => {
      const inputs = await loadFixtureInputs(label);
      const report = buildReport(inputs);
      const rows = readingsCsv(inputs)
        .trim()
        .split("\n")
        .slice(1)
        .map((line) => line.split(","));
      expect(rows).toHaveLength(report.record.readings);
      const lastIndex = Number(rows[rows.length - 1]![11]);
      const worst = Math.max(...rows.map((row) => Number(row[13])));
      expect(Number((lastIndex - 1).toFixed(6))).toBe(report.figures.return);
      expect(Number(worst.toFixed(6))).toBe(report.figures.worstDrop);
    },
  );
});
