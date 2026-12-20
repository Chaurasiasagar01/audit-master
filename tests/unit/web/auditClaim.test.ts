import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { AuditReport } from "@/components/AuditReport";
import { buildReport, hashReport, serializeReport } from "@/engine/report";
import { loadFixtureInputs } from "../../fixtures/replay";

vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children: unknown }) =>
    createElement("a", { href }, children as never),
}));

async function render(aiClaim: { source: string; claimedBy: string } | null): Promise<string> {
  const report = buildReport(await loadFixtureInputs("account-active"));
  const json = serializeReport(report);
  return renderToStaticMarkup(
    createElement(AuditReport, { report, json, sha256: hashReport(json), aiClaim }),
  );
}

/** Spec 05.3: an address on the leaderboard shows its "AI agent" claim and source link. */
describe("AI-agent claim on the audit page", () => {
  it("shows the claim with a link to its source, above the verdict", async () => {
    // A made-up claim for the test. The recorded accounts carry none.
    const html = await render({ source: "https://example.com/claim", claimedBy: "Example team" });
    // The site reports the claim and never asserts it: no "AI agent" label.
    expect(html).not.toContain("AI agent");
    expect(html).toMatch(
      /<a href="https:\/\/example\.com\/claim"[^>]*>Describes itself as AI-driven<\/a>/,
    );
    expect(html.indexOf('data-testid="ai-claim"')).toBeLessThan(
      html.indexOf('data-testid="verdict"'),
    );
  });

  it("shows no AI-agent label without a sourced claim", async () => {
    const html = await render(null);
    expect(html).not.toContain('data-testid="ai-claim"');
    expect(html).not.toContain("AI agent");
    expect(html).toContain('data-testid="verdict"');
  });

  it("does not change the report: the claim is not part of the hashed bytes", async () => {
    const report = buildReport(await loadFixtureInputs("account-active"));
    expect(serializeReport(report)).not.toContain("aiClaim");
  });
});
