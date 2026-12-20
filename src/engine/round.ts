import { ROUND_DECIMALS } from "./constants";

/** Spec 04.1 rule 3: round to 6 decimals; negative zero becomes 0. */
export function round6(x: number): number {
  const rounded = Number(x.toFixed(ROUND_DECIMALS));
  return rounded === 0 ? 0 : rounded;
}

/** Parses a decimal string from the API. The fetch layer has validated its form. */
export function parseDecimal(value: string): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) throw new Error(`Not a finite decimal: ${JSON.stringify(value)}`);
  return parsed;
}
