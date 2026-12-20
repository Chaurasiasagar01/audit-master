import { VERDICT_TEMPLATES, type VerdictTemplateId } from "@/content/verdicts";
import { DAY_MS } from "./constants";

export type Verdict = { templateId: VerdictTemplateId; text: string };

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
          ...(computed.btcReturn === null
            ? {}
            : {
                btcReturn:
                  computed.btcReturn < 0
                    ? `a ${formatPercent(computed.btcReturn)} loss`
                    : formatPercent(computed.btcReturn),
              }),
        };

  const text = template.sentence.replace(/\{(\w+)\}/g, (_match, name: string) => {
    const value = slots[name];
    if (value === undefined) throw new Error(`Verdict template ${templateId} needs slot ${name}.`);
    return value;
  });
  return { templateId, text };
}
