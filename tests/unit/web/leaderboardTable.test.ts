import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { LeaderboardTable } from "@/components/LeaderboardTable";
import type { LeaderboardRow } from "@/engine/leaderboard";

// The table's links are plain anchors here: next/link needs the app router.
vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    className,
  }: {
    href: string;
    children: unknown;
    className?: string;
  }) => createElement("a", { href, className }, children as never),
}));

const row = (overrides: Partial<LeaderboardRow>): LeaderboardRow => ({
  rank: 1,
  unrankedReason: null,
  address: "0x00000000000000000000000000000000000000aa",
  name: "Example A",
  kind: "account",
  aiClaim: null,
  reportSha256: "0".repeat(64),
  asOf: 0,
  return: 0.12,
  worstDrop: 0.31,
  riskAdjustedReturn: 0.387097,
  vsBtc: -0.18,
  recordDays: 906.284851,
  ...overrides,
});

const render = (rows: LeaderboardRow[]) =>
  renderToStaticMarkup(createElement(LeaderboardTable, { rows, snapshotDate: "23 Dec 2026" }));

const cells = (html: string, column: string): string[] =>
  [...html.matchAll(new RegExp(`data-column="${column}"[^>]*>(.*?)</(?:t[dh]|span)>`, "g"))].map(
    (match) => match[1]!.replace(/<[^>]+>/g, ""),
  );

describe("leaderboard table (spec 05.4)", () => {
  it("shows an AI-agent claim only as a link to its source", () => {
    const html = render([
      row({ aiClaim: { source: "https://example.com/claim", claimedBy: "Example team" } }),
      row({ rank: 2, address: "0x00000000000000000000000000000000000000bb", name: "Example B" }),
    ]);
    expect(cells(html, "claim")).toEqual(["Describes itself as AI-driven", "No sourced claim"]);
    const links = [...html.matchAll(/<a [^>]*data-testid="ai-claim-source"[^>]*>/g)].map(
      (m) => m[0],
    );
    expect(links).toHaveLength(1);
    expect(links[0]).toContain('href="https://example.com/claim"');
    expect(links[0]).toContain('rel="noopener noreferrer nofollow"');
  });

  it("links every row to its audit page", () => {
    const html = render([
      row({}),
      row({
        rank: null,
        unrankedReason: "short_record",
        address: "0x00000000000000000000000000000000000000bb",
      }),
    ]);
    expect(html).toContain('href="/a/0x00000000000000000000000000000000000000aa"');
    expect(html).toContain('href="/a/0x00000000000000000000000000000000000000bb"');
  });

  it("formats the figures and renders a null one as n/a, never a blank", () => {
    const html = render([
      row({}),
      row({
        rank: null,
        unrankedReason: "not_computable",
        address: "0x00000000000000000000000000000000000000bb",
        return: null,
        worstDrop: null,
        riskAdjustedReturn: null,
        vsBtc: null,
        recordDays: null,
      }),
    ]);
    expect(cells(html, "return")).toEqual(["+12.0%", "n/a"]);
    expect(cells(html, "worstDrop")).toEqual(["31.0%", "n/a"]);
    expect(cells(html, "riskAdjustedReturn")).toEqual(["0.39", "n/a"]);
    expect(cells(html, "vsBtc")).toEqual(["−18.0 points", "n/a"]);
    expect(cells(html, "recordDays")).toEqual(["906 days", "n/a"]);
    // The address and the row's "data up to" sit under the name (feedback of 2026-12-23).
    expect(cells(html, "address")).toEqual(["0x0000…00aa", "0x0000…00bb"]);
    expect(cells(html, "asOf")).toEqual([
      "Data up to 1 Jan 1970, 00:00 UTC",
      "Data up to 1 Jan 1970, 00:00 UTC",
    ]);
    expect(html).not.toContain(">Address<");
    expect(html).toContain('data-testid="leaderboard-scroll"');
  });

  it("shows why each unranked row has no rank", () => {
    const unranked = (suffix: string, unrankedReason: LeaderboardRow["unrankedReason"]) =>
      row({ rank: null, unrankedReason, address: `0x${suffix.padStart(40, "0")}` });
    const html = render([
      row({}),
      unranked("b1", "not_computable"),
      unranked("b2", "short_record"),
      unranked("b3", "zero_worst_drop"),
    ]);
    expect(cells(html, "rank")).toEqual([
      "1",
      "UnrankedReturn figures not computable",
      "UnrankedShort record",
      "UnrankedNo risk-adjusted return",
    ]);
    expect(html.indexOf('data-testid="ranked-rows"')).toBeLessThan(
      html.indexOf('data-testid="unranked-rows"'),
    );
  });
});
