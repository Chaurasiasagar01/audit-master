import {
  VERDICT_DOLLAR_LINES,
  VERDICT_TEMPLATES,
  type VerdictDollarLineId,
  type VerdictTemplateId,
} from "@/content/verdicts";
import { DAY_MS } from "./constants";

export type Verdict = {
  templateId: VerdictTemplateId;
  /** The second sentence, when return and dollar profit disagree in sign (ADR 0037). */
  dollarLineId: VerdictDollarLineId | null;
  /** The template's sentence, then the dollar line when there is one. */
  text: string;
};

/** What template choice depends on. All from the report, so the verdict is covered by its hash. */
export type VerdictFacts = {
  /** Null when the return-index figures could not be computed. */
  computed: {
    totalReturn: number;
    worstDrop: number;
    btcReturn: number | null;
    start: number;
    end: number;
    floored: boolean;
    /** Dollar profit over the whole history, as `figures.profitUsd` before rounding. */
    profitUsd: number;
  } | null;
  shortRecord: boolean;
};

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

/** A fraction as a percent magnitude: 0.1234 → "12.3%", −0.3 → "30%". */
export function formatPercent(fraction: number): string {
  const magnitude = fraction < 0 ? -fraction : fraction;
  const tenths = Math.round(magnitude * 1000);
  const whole = Math.floor(tenths / 10);
  const tenth = tenths - whole * 10;
  return tenth === 0 ? `${whole}%` : `${whole}.${tenth}%`;
}

/** Dollars as a whole-dollar magnitude: −5698.4 → "$5,698". */
export function formatDollars(amount: number): string {
  const digits = String(Math.round(amount < 0 ? -amount : amount));
  let grouped = "";
  for (let i = 0; i < digits.length; i += 1) {
    if (i > 0 && (digits.length - i) % 3 === 0) grouped += ",";
    grouped += digits[i]!;
  }
  return `$${grouped}`;
}

/** The UTC month and year of a timestamp: "March 2026". */
export function formatMonth(timestampMs: number): string {
  const date = new Date(timestampMs);
  return `${MONTHS[date.getUTCMonth()]!} ${date.getUTCFullYear()}`;
}

/** Template choice (spec 04.5). Order matters: the first matching case wins. */
export function chooseTemplate(facts: VerdictFacts): VerdictTemplateId {
  const { computed } = facts;
  if (computed === null) return "not_computable";
  if (computed.floored) return "floored";
  if (facts.shortRecord)
    return computed.totalReturn < 0 ? "short_record_loss" : "short_record_gain";
  if (computed.totalReturn < 0) return "loss";
  if (computed.btcReturn === null) return "gain";
  return computed.totalReturn > computed.btcReturn ? "gain_ahead_of_btc" : "gain_behind_btc";
}

/**
 * The dollar line (ADR 0037): added when the sentence says "Made" and the
 * dollar profit is a loss, or says "Lost" and it is a gain. Compared in whole
 * dollars, as shown, so a profit that prints as "$0" never disagrees. A
 * record without a return has no line.
 */
export function chooseDollarLine(facts: VerdictFacts): VerdictDollarLineId | null {
  const { computed } = facts;
  if (computed === null || computed.floored) return null;
  const dollars = Math.round(computed.profitUsd);
  if (computed.totalReturn >= 0 && dollars < 0) return "dollar_loss";
  if (computed.totalReturn < 0 && dollars > 0) return "dollar_profit";
  return null;
}

function fill(id: string, sentence: string, slots: Record<string, string>): string {
  return sentence.replace(/\{(\w+)\}/g, (_match, name: string) => {
    const value = slots[name];
    if (value === undefined) throw new Error(`Verdict template ${id} needs slot ${name}.`);
    return value;
  });
}

export function buildVerdict(facts: VerdictFacts): Verdict {
  const templateId = chooseTemplate(facts);
  const template = VERDICT_TEMPLATES.find((candidate) => candidate.id === templateId);
  if (template === undefined) throw new Error(`No verdict template with id ${templateId}.`);

  const { computed } = facts;
  const slots: Record<string, string> =
    computed === null
      ? {}
      : {
          return: formatPercent(computed.totalReturn),
          worstDrop: formatPercent(computed.worstDrop),
          since: formatMonth(computed.start),
          days: String(Math.floor((computed.end - computed.start) / DAY_MS)),
          profit: formatDollars(computed.profitUsd),
          ...(computed.btcReturn === null
            ? {}
            : {
                btcReturn:
                  computed.btcReturn < 0
                    ? `a ${formatPercent(computed.btcReturn)} loss`
                    : formatPercent(computed.btcReturn),
              }),
        };

  const sentence = fill(templateId, template.sentence, slots);
  const dollarLineId = chooseDollarLine(facts);
  if (dollarLineId === null) return { templateId, dollarLineId, text: sentence };

  const line = VERDICT_DOLLAR_LINES.find((candidate) => candidate.id === dollarLineId);
  if (line === undefined) throw new Error(`No verdict dollar line with id ${dollarLineId}.`);
  return {
    templateId,
    dollarLineId,
    text: `${sentence} ${fill(dollarLineId, line.sentence, slots)}`,
  };
}
