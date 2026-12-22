import { describe, expect, it } from "vitest";
import { FIGURE_ORDER, FIGURE_TEXTS } from "@/content/figures";
import { FLAG_TEXTS } from "@/content/flags";
import { ERROR_TEXTS } from "@/content/errors";
import { CHANGELOG } from "@/content/method";
import * as audit from "@/content/audit";
import * as errors from "@/content/errors";
import * as figures from "@/content/figures";
import * as flags from "@/content/flags";
import * as leaderboard from "@/content/leaderboard";
import * as method from "@/content/method";
import * as site from "@/content/site";
import * as timeline from "@/content/timeline";
import { BANNED_RECOMMENDATION_WORDING, findBannedWording } from "@/content/verdicts";
import { METHOD_VERSION } from "@/engine/constants";
import { FLAG_CODES } from "@/engine/report";
import { ERROR_STATUS } from "@/app/_lib/errorStatus";

describe("content covers the engine", () => {
  it("has a label, a text and an n/a reason for every flag code", () => {
    expect(Object.keys(FLAG_TEXTS).sort()).toEqual([...FLAG_CODES].sort());
    for (const code of FLAG_CODES) {
      expect(FLAG_TEXTS[code].label.text).not.toBe("");
      expect(FLAG_TEXTS[code].text.text).not.toBe("");
      expect(FLAG_TEXTS[code].reason.text).not.toBe("");
    }
  });

  it("lists every figure once, each with an ⓘ text, a definition and limits", () => {
    expect([...FIGURE_ORDER].sort()).toEqual(Object.keys(FIGURE_TEXTS).sort());
    for (const key of FIGURE_ORDER) {
      expect(FIGURE_TEXTS[key].info.text).not.toBe("");
      expect(FIGURE_TEXTS[key].definition.text).not.toBe("");
      expect(FIGURE_TEXTS[key].limits.length).toBeGreaterThan(0);
    }
  });

  it("uses the plan's ⓘ texts, and marks the one the plan does not have", () => {
    expect(FIGURE_TEXTS.return.info).toEqual({
      text: "What $100 following this account would be worth now",
      placeholder: false,
    });
    expect(FIGURE_TEXTS.worstPeriod.info.placeholder).toBe(true);
  });

  it("has a sentence and a status for every error code (spec 05.6)", () => {
    expect(ERROR_STATUS).toEqual({
      invalid_address: 400,
      agent_wallet: 422,
      no_history: 404,
      rate_limited: 503,
      upstream_error: 502,
      too_many_audits: 429,
    });
    expect(Object.keys(ERROR_TEXTS).sort()).toEqual(Object.keys(ERROR_STATUS).sort());
  });

  it("keeps the changelog in step with METHOD_VERSION", () => {
    expect(CHANGELOG[0]?.version).toBe(METHOD_VERSION);
  });
});

describe("no recommendation wording anywhere a visitor reads (spec 01, guardrail 1)", () => {
  /** Every `{ text, placeholder }` under a content module, with where it is. */
  function collect(value: unknown, path: string, out: Array<[string, string]>): void {
    if (value === null || typeof value !== "object") return;
    const record = value as Record<string, unknown>;
    if (typeof record.text === "string" && typeof record.placeholder === "boolean") {
      out.push([path, record.text]);
      return;
    }
    for (const [key, child] of Object.entries(record)) collect(child, `${path}.${key}`, out);
  }

  /**
   * Uses of a banned word that describe and do not recommend: the luck
   * check's "3 best trades" is the plan's own text, and a "spot buy" is a
   * kind of fill. Anything else must be reworded or added here on purpose.
   */
  const DESCRIPTIVE = ["best trades", "best closing fills", "spot buy"];

  const strings: Array<[string, string]> = [];
  collect(audit, "audit", strings);
  collect(errors, "errors", strings);
  collect(figures, "figures", strings);
  collect(flags, "flags", strings);
  collect(leaderboard, "leaderboard", strings);
  collect(method, "method", strings);
  collect(site, "site", strings);
  collect(timeline, "timeline", strings);

  it("reads every content file", () => {
    expect(strings.length).toBeGreaterThan(300);
  });

  it("finds none of Priyansh's banned words outside the descriptive uses", () => {
    const hits: string[] = [];
    for (const [path, text] of strings) {
      let rest = text.toLowerCase();
      for (const phrase of DESCRIPTIVE) rest = rest.replaceAll(phrase, "");
      for (const word of findBannedWording(rest, BANNED_RECOMMENDATION_WORDING)) {
        hits.push(`${path}: "${word}"`);
      }
    }
    expect(hits).toEqual([]);
  });

  it("would catch one", () => {
    expect(findBannedWording("The best agent to copy.", BANNED_RECOMMENDATION_WORDING)).toEqual([
      "best",
    ]);
  });
});
