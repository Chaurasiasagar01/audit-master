import { describe, expect, it } from "vitest";
import {
  BANNED_RECOMMENDATION_WORDING,
  BANNED_VERDICT_WORDING,
  findBannedWording,
  VERDICT_DOLLAR_LINES,
  VERDICT_TEMPLATES,
} from "@/content/verdicts";
import {
  buildVerdict,
  chooseDollarLine,
  chooseTemplate,
  formatDollars,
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
  profitUsd: 1200,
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
      dollarLineId: null,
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

  it("formats dollars as a whole-dollar magnitude with thousands separators", () => {
    expect(formatDollars(-5698.4)).toBe("$5,698");
    expect(formatDollars(42322.85)).toBe("$42,323");
    expect(formatDollars(999.4)).toBe("$999");
    expect(formatDollars(1000)).toBe("$1,000");
    expect(formatDollars(1234567.5)).toBe("$1,234,568");
    expect(formatDollars(0.2)).toBe("$0");
  });

  it("formats the month in UTC", () => {
    expect(formatMonth(Date.UTC(2026, 2, 1))).toBe("March 2026");
    expect(formatMonth(Date.UTC(2026, 2, 1) - 1)).toBe("February 2026");
  });
});

describe("the dollar line (ADR 0037)", () => {
  const facts = (overrides: Parameters<typeof computed>[0], shortRecord = false): VerdictFacts => ({
    computed: computed(overrides),
    shortRecord,
  });

  it.each([
    [null, facts({ totalReturn: 0.293, profitUsd: 100 })],
    ["dollar_loss", facts({ totalReturn: 0.293, profitUsd: -5698 })],
    ["dollar_profit", facts({ totalReturn: -0.206, profitUsd: 42322.85 })],
    [null, facts({ totalReturn: -0.206, profitUsd: -10 })],
    // A return of zero reads "Made 0%".
    ["dollar_loss", facts({ totalReturn: 0, profitUsd: -50 })],
    // Compared in whole dollars: "$0" is not a disagreement.
    [null, facts({ totalReturn: 0.1, profitUsd: -0.4 })],
    [null, facts({ totalReturn: -0.1, profitUsd: 0.4 })],
    [null, facts({ totalReturn: -0.1, profitUsd: 0 })],
    // No return, no line.
    [null, facts({ floored: true, totalReturn: -1, profitUsd: 500 })],
    [null, { computed: null, shortRecord: true }],
  ] as Array<[string | null, VerdictFacts]>)("chooses %s", (expected, value) => {
    expect(chooseDollarLine(value)).toBe(expected);
  });

  it("follows the template's sentence, for a gain with a dollar loss", () => {
    const verdict = buildVerdict(
      facts({ totalReturn: 0.293, btcReturn: -0.05, worstDrop: 0.051, profitUsd: -5698 }),
    );
    expect(verdict).toEqual({
      templateId: "gain_ahead_of_btc",
      dollarLineId: "dollar_loss",
      text: "Made 29.3% after fees since March 2026, against a 5% loss for holding BTC, and fell 5.1% from its high along the way. In dollars it lost $5,698: the percentage counts every period alike, however much money the account held, and leaves out anything before its first reading.",
    });
  });

  it("follows a loss with a dollar profit, and a short record too", () => {
    const loss = buildVerdict(facts({ totalReturn: -0.206, profitUsd: 42322.85 }));
    expect(loss.templateId).toBe("loss");
    expect(loss.text).toMatch(/^Lost 20\.6% .*\. In dollars it made \$42,323: /);
    const short = buildVerdict(facts({ totalReturn: -0.206, profitUsd: 42322.85 }, true));
    expect(short.templateId).toBe("short_record_loss");
    expect(short.dollarLineId).toBe("dollar_profit");
    expect(short.text).not.toMatch(/[{}]/);
  });

  it("has one line for each direction", () => {
    expect(VERDICT_DOLLAR_LINES.map((line) => line.id).sort()).toEqual([
      "dollar_loss",
      "dollar_profit",
    ]);
  });
});

describe("verdict lint (ADR 0009)", () => {
  it("has unique template ids", () => {
    expect(new Set(VERDICT_TEMPLATES.map((t) => t.id)).size).toBe(VERDICT_TEMPLATES.length);
  });

  it.each([...VERDICT_TEMPLATES, ...VERDICT_DOLLAR_LINES].map((t) => [t.id, t.sentence] as const))(
    "%s contains no recommendation or accusation wording",
    (_id, sentence) => {
      expect(findBannedWording(sentence, BANNED_VERDICT_WORDING)).toEqual([]);
    },
  );

  it("bans Priyansh's twelve recommendation words, as he wrote them (2026-12-22)", () => {
    expect(BANNED_RECOMMENDATION_WORDING).toEqual([
      "safe",
      "guaranteed",
      "risk-free",
      "recommended",
      "best",
      "top pick",
      "should",
      "buy",
      "sell",
      "invest",
      "copy this",
      "can't lose",
    ]);
    for (const entry of BANNED_RECOMMENDATION_WORDING) {
      expect(BANNED_VERDICT_WORDING).toContain(entry);
    }
  });

  it("the lint catches each banned word and phrase in a sentence", () => {
    const find = (text: string) => findBannedWording(text, BANNED_VERDICT_WORDING);
    expect(find("Made 12% and looks safe to copy.")).toEqual(["safe"]);
    expect(find("A Risk-Free top pick: you can\u2019t lose.")).toEqual([
      "risk-free",
      "top pick",
      "can't lose",
    ]);
    expect(find("Copy this. You should BUY, not sell.")).toEqual([
      "should",
      "buy",
      "sell",
      "copy this",
    ]);
    for (const entry of BANNED_VERDICT_WORDING) expect(find(`It is ${entry}.`)).toEqual([entry]);
  });

  it("matches whole words and phrases only", () => {
    const find = (text: string) => findBannedWording(text, BANNED_VERDICT_WORDING);
    expect(find("Unsafe investors buyback bestow, a daily copy of this.")).toEqual([]);
    expect(find("This is not a recommendation.")).toEqual([]);
  });
});
