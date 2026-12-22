/**
 * Verdict templates (spec 04.5, ADR 0009). One sentence, chosen and filled by
 * a pure function of the report's figures. Never LLM text.
 *
 * WORDING IS PRIYANSH'S. Only `gain_behind_btc` follows the plan's example
 * sentence. Every template marked `placeholder: true` is a stand-in written
 * by the developer so the product can be built, and must be replaced.
 *
 * A change to any sentence changes report bytes and hashes, so it needs a
 * METHOD_VERSION bump (spec 04.6).
 *
 * Slots: {return} {btcReturn} {worstDrop} {since} {days}. Percent slots are
 * magnitudes ("12%"), so the sentence supplies the direction.
 *
 * A second sentence, one of VERDICT_DOLLAR_LINES, follows the template's when
 * the percentage return and the dollar profit point in opposite directions
 * (ADR 0037). Its one slot is {profit}, a magnitude in whole dollars
 * ("$5,698").
 */
export type VerdictTemplateId =
  | "gain_ahead_of_btc"
  | "gain_behind_btc"
  | "gain"
  | "loss"
  | "floored"
  | "short_record_gain"
  | "short_record_loss"
  | "not_computable";

export type VerdictTemplate = {
  id: VerdictTemplateId;
  sentence: string;
  placeholder: boolean;
};

export const VERDICT_TEMPLATES: readonly VerdictTemplate[] = [
  {
    id: "gain_behind_btc",
    // Plan: "Made 12% after fees since March, against 30% for holding BTC, and fell 31% from its high along the way."
    sentence:
      "Made {return} after fees since {since}, against {btcReturn} for holding BTC, and fell {worstDrop} from its high along the way.",
    placeholder: false,
  },
  {
    id: "gain_ahead_of_btc",
    sentence:
      "Made {return} after fees since {since}, against {btcReturn} for holding BTC, and fell {worstDrop} from its high along the way.",
    placeholder: true,
  },
  {
    id: "gain",
    sentence:
      "Made {return} after fees since {since}, and fell {worstDrop} from its high along the way.",
    placeholder: true,
  },
  {
    id: "loss",
    sentence:
      "Lost {return} after fees since {since}, and fell {worstDrop} from its high along the way.",
    placeholder: true,
  },
  {
    id: "floored",
    sentence:
      "The return index fell to zero: in one period between readings the recorded loss was larger than the account value at the start of that period.",
    placeholder: true,
  },
  {
    id: "short_record_gain",
    sentence:
      "Short record: made {return} after fees over {days} days, and fell {worstDrop} from its high along the way.",
    placeholder: true,
  },
  {
    id: "short_record_loss",
    sentence:
      "Short record: lost {return} after fees over {days} days, and fell {worstDrop} from its high along the way.",
    placeholder: true,
  },
  {
    id: "not_computable",
    sentence: "The figures could not be computed from this address's public history.",
    placeholder: true,
  },
];

/** Which way the dollar profit points when it disagrees with the return (ADR 0037). */
export type VerdictDollarLineId = "dollar_loss" | "dollar_profit";

export type VerdictDollarLine = {
  id: VerdictDollarLineId;
  sentence: string;
  placeholder: boolean;
};

/**
 * [Decided by Priyansh, 2026-12-22: "add the verdict line for return and
 * profit disagreeing in sign, in plain English".] The wording is a stand-in.
 */
export const VERDICT_DOLLAR_LINES: readonly VerdictDollarLine[] = [
  {
    // After a sentence that says "Made".
    id: "dollar_loss",
    sentence:
      "In dollars it lost {profit}: the percentage counts every period alike, however much money the account held, and leaves out anything before its first reading.",
    placeholder: true,
  },
  {
    // After a sentence that says "Lost".
    id: "dollar_profit",
    sentence:
      "In dollars it made {profit}: the percentage counts every period alike, however much money the account held, and leaves out anything before its first reading.",
    placeholder: true,
  },
];

/**
 * Recommendation wording a verdict may never contain (spec 04.5).
 * [Decided by Priyansh, 2026-12-22: his list, word for word.]
 */
export const BANNED_RECOMMENDATION_WORDING: readonly string[] = [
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
];

/**
 * Wording that predicts or accuses, which a verdict may not contain either
 * (spec 01: past data only, and no "scam" wording). Not in Priyansh's list,
 * which names recommendation words only: THIS LIST IS A STAND-IN.
 */
export const BANNED_OTHER_WORDING: readonly string[] = [
  "will",
  "expect",
  "expected",
  "scam",
  "fraud",
  "rug",
];

/** Everything the verdict lint rejects. */
export const BANNED_VERDICT_WORDING: readonly string[] = [
  ...BANNED_RECOMMENDATION_WORDING,
  ...BANNED_OTHER_WORDING,
];

/**
 * The entries of `banned` that `text` contains. An entry matches as a whole
 * word or phrase, in any case, with a straight or a curly apostrophe.
 */
export function findBannedWording(text: string, banned: readonly string[]): string[] {
  const plain = text.replaceAll("\u2019", "'").toLowerCase();
  return banned.filter((entry) => {
    const escaped = entry.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`(^|[^a-z0-9])${escaped}($|[^a-z0-9])`).test(plain);
  });
}
