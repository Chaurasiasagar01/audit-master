import { describe, expect, it } from "vitest";
import { FIGURE_ORDER, FIGURE_TEXTS } from "@/content/figures";
import { FLAG_TEXTS } from "@/content/flags";
import { ERROR_TEXTS } from "@/content/errors";
import { CHANGELOG } from "@/content/method";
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
