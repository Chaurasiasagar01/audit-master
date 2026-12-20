import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { AuditReport } from "@/components/AuditReport";
import { buildReport, hashReport, serializeReport } from "@/engine/report";
import { DAY, inputs, portfolio, T0 } from "../engine/helpers";

vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children: unknown }) =>
    createElement("a", { href }, children as never),
}));

/**
 * A not-computable record on the audit page (spec 05.3, ADR 0018). Since
 * ADR 0026 no recorded account is floored, so this record is made up: a loss
 * of 5,000 on 3,500 at work.
 */
describe("the audit page for a floored record", () => {
  const report = buildReport(
    inputs({
      portfolio: portfolio([
        [T0, 1000, 0],
        [T0 + DAY, 1000, -5000],
        [T0 + 40 * DAY, 1100, -4900],
      ]),
      ledger: [{ time: T0 + DAY / 2, hash: "0x1", delta: { type: "deposit", usdc: "5000" } }],
    }),
  );
  const json = serializeReport(report);
  const html = renderToStaticMarkup(
    createElement(AuditReport, { report, json, sha256: hashReport(json), aiClaim: null }),
  );
  const figure = (key: string): string => {
    const start = html.indexOf(`data-figure="${key}"`);
    const end = html.indexOf("data-figure=", start + 1);
    return html.slice(start, end < 0 ? undefined : end);
  };

  it("is floored", () => {
    expect(report.flags).toEqual(
      expect.arrayContaining([{ code: "step_floored", count: 1 }, { code: "not_computable" }]),
    );
  });

  it("shows both badges", () => {
    expect(html).toContain('data-badge="not_computable"');
    expect(html).toContain('data-badge="step_floored"');
  });

  it("says why for every figure built on the return index, and still shows the rest", () => {
    for (const key of [
      "return",
      "vsBtc",
      "worstDrop",
      "daysUnderwater",
      "worstWeek",
      "worstPeriod",
      "riskAdjustedReturn",
    ]) {
      expect(figure(key)).toContain("n/a");
      expect(figure(key)).toContain("a loss larger than the money at work breaks the return index");
    }
    expect(figure("profitUsd")).toContain("$4,900.00");
    expect(figure("recordLength")).toContain("40 days");
  });
});
