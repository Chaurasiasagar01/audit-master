import { describe, expect, it } from "vitest";
import { BANNED_VERDICT_WORDING, VERDICT_TEMPLATES } from "@/content/verdicts";
import {
  buildVerdict,
  chooseTemplate,
  formatMonth,
  formatPercent,
  type VerdictFacts,
} from "@/engine/verdict";
import { DAY } from "./helpers";

const start = Date.UTC(2026, 2, 14);
const computed = (overrides: Partial<NonNullable<VerdictFacts["computed"]>> = {}) => ({
  totalReturn: 0.12,
  worstDrop: 0.31,
  btcReturn: 0.3 as number | null,
  start,
  end: start + 200 * DAY,
  floored: false,
  ...overrides,
});

describe("template choice", () => {
  it.each([
    ["not_computable", { computed: null, shortRecord: true }],
    ["floored", { computed: computed({ floored: true, totalReturn: -1 }), shortRecord: true }],
    ["short_record_gain", { computed: computed(), shortRecord: true }],
    ["short_record_loss", { computed: computed({ totalReturn: -0.01 }), shortRecord: true }],
    ["loss", { computed: computed({ totalReturn: -0.2 }), shortRecord: false }],
    ["gain", { computed: computed({ btcReturn: null }), shortRecord: false }],
    ["gain_behind_btc", { computed: computed(), shortRecord: false }],
    ["gain_behind_btc", { computed: computed({ totalReturn: 0.3 }), shortRecord: false }],
    ["gain_ahead_of_btc", { computed: computed({ totalReturn: 0.5 }), shortRecord: false }],
    [
      "gain_ahead_of_btc",
      { computed: computed({ totalReturn: 0, btcReturn: -0.1 }), shortRecord: false },
    ],
  ] as Array<[string, VerdictFacts]>)("chooses %s", (expected, facts) => {
    expect(chooseTemplate(facts)).toBe(expected);
  });
});

describe("verdict text", () => {
  it("fills the plan's example sentence", () => {
    expect(buildVerdict({ computed: computed(), shortRecord: false })).toEqual({
      templateId: "gain_behind_btc",
      text: "Made 12% after fees since March 2026, against 30% for holding BTC, and fell 31% from its high along the way.",
    });
  });

  it("says a BTC loss in words rather than as a bare percentage", () => {
    const { text } = buildVerdict({
      computed: computed({ btcReturn: -0.273 }),
      shortRecord: false,
    });
    expect(text).toContain("against a 27.3% loss for holding BTC");
  });

  it("fills every template with no slot left over", () => {
    const cases: VerdictFacts[] = [
      { computed: null, shortRecord: true },
      { computed: computed({ floored: true }), shortRecord: false },
      { computed: computed(), shortRecord: true },
      { computed: computed({ totalReturn: -0.4 }), shortRecord: true },
      { computed: computed({ totalReturn: -0.4 }), shortRecord: false },
      { computed: computed({ btcReturn: null }), shortRecord: false },
      { computed: computed(), shortRecord: false },
      { computed: computed({ totalReturn: 0.9 }), shortRecord: false },
    ];
    const used = new Set<string>();
    for (const facts of cases) {
      const verdict = buildVerdict(facts);
      used.add(verdict.templateId);
      expect(verdict.text).not.toMatch(/[{}]/);
      expect(verdict.text.endsWith(".")).toBe(true);
    }
    expect([...used].sort()).toEqual(VERDICT_TEMPLATES.map((t) => t.id).sort());
  });

  it("formats percentages as magnitudes with at most one decimal", () => {
    expect(formatPercent(0.12)).toBe("12%");
    expect(formatPercent(-0.3)).toBe("30%");
    expect(formatPercent(0.1234)).toBe("12.3%");
    expect(formatPercent(0.0004)).toBe("0%");
    expect(formatPercent(3.699945)).toBe("370%");
    expect(formatPercent(-1)).toBe("100%");
  });

  it("formats the month in UTC", () => {
    expect(formatMonth(Date.UTC(2026, 2, 1))).toBe("March 2026");
    expect(formatMonth(Date.UTC(2026, 2, 1) - 1)).toBe("February 2026");
  });
});

describe("verdict lint (ADR 0009)", () => {
  it("has unique template ids", () => {
    expect(new Set(VERDICT_TEMPLATES.map((t) => t.id)).size).toBe(VERDICT_TEMPLATES.length);
  });

  it.each(VERDICT_TEMPLATES.map((t) => [t.id, t.sentence] as const))(
    "%s contains no recommendation or accusation wording",
    (_id, sentence) => {
      for (const banned of BANNED_VERDICT_WORDING) {
        expect(sentence).not.toMatch(new RegExp(`\\b${banned}\\b`, "i"));
      }
    },
  );

  it("the lint itself catches a recommending sentence", () => {
    const bad = "Made 12% and looks safe to copy.";
    expect(BANNED_VERDICT_WORDING.some((w) => new RegExp(`\\b${w}\\b`, "i").test(bad))).toBe(true);
  });
});
