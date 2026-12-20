import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { canonicalJson } from "@/engine/canonical";
import { figuresCsv, readingsCsv } from "@/engine/readingsCsv";
import { buildReport, hashReport, serializeReport } from "@/engine/report";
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

describe("the ledger is not hashed (ADR 0020)", () => {
  it("account-active: the report is the same bytes with and without the ledger recordings", async () => {
    const without = await loadFixtureInputs("account-active");
    const withLedger = await loadFixtureInputs("account-active", { includeLedger: true });
    expect(without.ledger).toBeNull();
    expect(withLedger.ledger?.length).toBeGreaterThan(0);
    expect(serializeReport(buildReport(withLedger))).toBe(serializeReport(buildReport(without)));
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
      const lastIndex = Number(rows[rows.length - 1]![7]);
      const worst = Math.max(...rows.map((row) => Number(row[9])));
      expect(Number((lastIndex - 1).toFixed(6))).toBe(report.figures.return);
      expect(Number(worst.toFixed(6))).toBe(report.figures.worstDrop);
    },
  );
});
