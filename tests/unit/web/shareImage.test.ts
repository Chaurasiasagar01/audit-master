import { describe, expect, it } from "vitest";
import { ERROR_TEXTS, ERROR_UI } from "@/content/errors";
import { BRAND, DEFAULT_SITE_URL, DISCLAIMER, siteUrl } from "@/content/site";
import { VERDICT_TEMPLATES } from "@/content/verdicts";
import { buildReport, serializeReport } from "@/engine/report";
import type { AuditErrorCode } from "@/hyperliquid/errors";
import {
  SHARE_IMAGE_SIZE,
  SHARE_IMAGE_TYPE,
  shareImageAlt,
  shareImageContent,
  shareImagePath,
  shareSentenceFontSize,
} from "@/lib/shareImage";
import { fixture, loadFixtureInputs } from "../../fixtures/replay";

const ok = async (label: string) => {
  const report = buildReport(await loadFixtureInputs(label));
  return { report, result: { ok: true as const, json: serializeReport(report) } };
};

const KEYS = ["address", "brand", "disclaimer", "sentence", "sentenceKind"];

describe("share image content (spec 05.3)", () => {
  it.each(["account-active", "vault-small", "vault-hlp", "account-perp-only"])(
    "%s: the brand, the shortened address, the verdict sentence and the disclaimer, and nothing else",
    async (label) => {
      const { report, result } = await ok(label);
      const { address } = fixture(label);
      const content = shareImageContent(address, result);
      expect(Object.keys(content).sort()).toEqual(KEYS);
      expect(content).toEqual({
        brand: BRAND,
        address: `${address.slice(0, 6)}…${address.slice(-4)}`,
        sentence: report.verdict.text,
        sentenceKind: "verdict",
        disclaimer: DISCLAIMER,
      });
      expect(content.disclaimer).toBe("Not financial advice, past data only.");
    },
  );

  it("covers a good record, a short record and a not-computable record", async () => {
    const ids = await Promise.all(
      ["account-active", "vault-hlp", "account-perp-only"].map(
        async (label) => (await ok(label)).report.verdict.templateId,
      ),
    );
    expect(ids).toEqual(["gain_ahead_of_btc", "short_record_gain", "floored"]);
  });

  it("shows the address as the report has it, whatever case was typed", async () => {
    const { result } = await ok("account-active");
    const { address } = fixture("account-active");
    const typed = ` 0x${address.slice(2).toUpperCase()} `;
    expect(shareImageContent(typed, result).address).toBe("0xb865…8980");
  });

  const CODES: AuditErrorCode[] = ["agent_wallet", "no_history", "rate_limited", "upstream_error"];
  it.each(CODES)("%s: the error sentence with no verdict", (code) => {
    const content = shareImageContent("0x59BFD4343ee1c0386e9473ae7a520706c9f07ec3", {
      ok: false,
      code,
    });
    expect(content).toEqual({
      brand: BRAND,
      address: "0x59bf…7ec3",
      sentence: ERROR_TEXTS[code].text,
      sentenceKind: "error",
      disclaimer: DISCLAIMER,
    });
    for (const template of VERDICT_TEMPLATES) expect(content.sentence).not.toBe(template.sentence);
  });

  it.each(["garbage", "0x123", "", "<script>alert(1)</script>", `0x${"a".repeat(400)}`])(
    "a malformed address shows no address at all: %s",
    (input) => {
      const content = shareImageContent(input, { ok: false, code: "invalid_address" });
      expect(content.address).toBeNull();
      expect(content.sentence).toBe("That doesn't look like a Hyperliquid address.");
      expect(content.sentenceKind).toBe("error");
      expect(content.brand).toBe(BRAND);
      expect(content.disclaimer).toBe(DISCLAIMER);
      expect(JSON.stringify(content)).not.toContain("script");
    },
  );

  it("a failure outside the spec's five cases is still an image, with no verdict", () => {
    const content = shareImageContent(fixture("account-active").address, null);
    expect(content.sentence).toBe(ERROR_UI.unexpected.text);
    expect(content.sentenceKind).toBe("error");
    expect(content.disclaimer).toBe(DISCLAIMER);
  });

  it("adds no wording: the alt text is the image's own text", async () => {
    const { report, result } = await ok("account-active");
    const content = shareImageContent(fixture("account-active").address, result);
    expect(shareImageAlt(content)).toBe(
      `${BRAND} · 0xb865…8980 · ${report.verdict.text} · ${DISCLAIMER}`,
    );
    expect(
      shareImageAlt(shareImageContent("garbage", { ok: false, code: "invalid_address" })),
    ).toBe(`${BRAND} · That doesn't look like a Hyperliquid address. · ${DISCLAIMER}`);
  });

  it("is the standard link-preview size, as a PNG", () => {
    expect(SHARE_IMAGE_SIZE).toEqual({ width: 1200, height: 630 });
    expect(SHARE_IMAGE_TYPE).toBe("image/png");
  });

  it("sets longer sentences smaller, so they wrap instead of clipping", () => {
    const longest = Math.max(
      ...VERDICT_TEMPLATES.map((template) => template.sentence.length),
      ...Object.values(ERROR_TEXTS).map((copy) => copy.text.length),
    );
    // Rough fit: characters per line at this size, times the lines the middle band holds.
    const size = shareSentenceFontSize("x".repeat(longest));
    const charsPerLine = Math.floor(1056 / (size * 0.6));
    const lines = Math.floor(330 / (size * 1.25));
    expect(charsPerLine * lines).toBeGreaterThanOrEqual(longest);
    expect(shareSentenceFontSize("short")).toBeGreaterThan(size);
    expect(shareSentenceFontSize("x".repeat(1000))).toBeLessThan(size);
  });

  it("serves the image under the audit page, with the input escaped", () => {
    expect(shareImagePath("0xabc")).toBe("/a/0xabc/opengraph-image");
    expect(shareImagePath("<script>")).toBe("/a/%3Cscript%3E/opengraph-image");
  });
});

describe("site URL setting (spec 07.6)", () => {
  it("defaults to localhost for development and tests", () => {
    expect(siteUrl(undefined).href).toBe(`${DEFAULT_SITE_URL}/`);
    expect(siteUrl("").href).toBe("http://localhost:3000/");
  });

  it("uses the origin of the configured URL", () => {
    expect(siteUrl("https://example.com").href).toBe("https://example.com/");
    expect(siteUrl(" https://example.com/some/path?x=1 ").href).toBe("https://example.com/");
  });

  it("refuses a value that is not an http(s) URL", () => {
    expect(() => siteUrl("example.com")).toThrow();
    expect(() => siteUrl("ftp://example.com")).toThrow(/http\(s\)/);
  });
});
