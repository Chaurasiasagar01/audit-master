import { describe, expect, it } from "vitest";
import {
  auditPageIndexable,
  auditPagePath,
  indexingAllowed,
  robotsFile,
  sitemapFile,
} from "@/lib/indexing";

const ORIGIN = "https://example.test";

describe("what search engines may index (ADR 0031)", () => {
  it("indexes the public site and local builds, never a preview deployment", () => {
    expect(indexingAllowed("production")).toBe(true);
    expect(indexingAllowed(undefined)).toBe(true);
    expect(indexingAllowed("preview")).toBe(false);
    expect(indexingAllowed("development")).toBe(false);
  });

  it("indexes an audit page only for a listed address that shows a report", () => {
    const page = { listed: true, hasReport: true, allowed: true };
    expect(auditPageIndexable(page)).toBe(true);
    expect(auditPageIndexable({ ...page, listed: false })).toBe(false);
    expect(auditPageIndexable({ ...page, hasReport: false })).toBe(false);
    expect(auditPageIndexable({ ...page, allowed: false })).toBe(false);
  });

  it("points every spelling of an address at the lower-case page", () => {
    expect(auditPagePath("0xAbC0000000000000000000000000000000000DeF")).toBe(
      "/a/0xabc0000000000000000000000000000000000def",
    );
  });

  it("robots.txt allows the site, keeps crawlers off the API and names the sitemap", () => {
    expect(robotsFile(ORIGIN, true)).toEqual({
      rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/search"] },
      sitemap: `${ORIGIN}/sitemap.xml`,
    });
  });

  it("robots.txt turns everything away when indexing is not allowed", () => {
    expect(robotsFile(ORIGIN, false)).toEqual({ rules: { userAgent: "*", disallow: "/" } });
  });

  it("the sitemap is the three static pages and the listed addresses, nothing else", () => {
    expect(sitemapFile(ORIGIN, ["0xaa", "0xbb"], true).map((entry) => entry.url)).toEqual([
      ORIGIN,
      `${ORIGIN}/leaderboard`,
      `${ORIGIN}/method`,
      `${ORIGIN}/a/0xaa`,
      `${ORIGIN}/a/0xbb`,
    ]);
    expect(sitemapFile(ORIGIN, ["0xaa"], false)).toEqual([]);
  });
});
