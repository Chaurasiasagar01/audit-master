/**
 * Display formatting for the pages. Fixed locale and UTC throughout, so the
 * server and the browser print the same text whatever the visitor's settings.
 */
const LOCALE = "en-US";
const MINUS = "−";

const DATE = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});
const DATE_TIME = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
  timeZone: "UTC",
});

/** "20 Dec 2026" (UTC). */
export function formatDate(timestampMs: number): string {
  return DATE.format(timestampMs);
}

/** "20 Dec 2026, 14:05 UTC". */
export function formatDateTime(timestampMs: number): string {
  return `${DATE_TIME.format(timestampMs)} UTC`;
}

function magnitude(value: number, fractionDigits: number): string {
  return Math.abs(value).toLocaleString(LOCALE, {
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  });
}

/** A fraction as a signed percent: 1.480822 → "+148.1%", −0.5 → "−50.0%". */
export function formatSignedPercent(fraction: number): string {
  const text = magnitude(fraction * 100, 1);
  if (Number(text.replace(/,/g, "")) === 0) return `${text}%`;
  return `${fraction < 0 ? MINUS : "+"}${text}%`;
}

/** A fraction as an unsigned percent: 0.790386 → "79.0%". */
export function formatPercent(fraction: number): string {
  return `${fraction < 0 ? MINUS : ""}${magnitude(fraction * 100, 1)}%`;
}

/** A difference of two percentages, in percentage points: 1.75342 → "+175.3". */
export function formatSignedPoints(fraction: number): string {
  const text = magnitude(fraction * 100, 1);
  if (Number(text.replace(/,/g, "")) === 0) return text;
  return `${fraction < 0 ? MINUS : "+"}${text}`;
}

/** Dollars: 42323.189 → "$42,323.19", −750.65 → "−$750.65". */
export function formatUsd(value: number): string {
  const text = magnitude(value, 2);
  return `${value < 0 && Number(text.replace(/,/g, "")) !== 0 ? MINUS : ""}$${text}`;
}

/** A plain number with a fixed number of decimals. */
export function formatNumber(value: number, fractionDigits = 0): string {
  const text = magnitude(value, fractionDigits);
  return `${value < 0 && Number(text.replace(/,/g, "")) !== 0 ? MINUS : ""}${text}`;
}

/** A gap in hours as "33 minutes", "4.3 hours" or "14.1 days". */
export function formatGap(hours: number): string {
  if (hours < 1) return `${formatNumber(hours * 60)} minutes`;
  if (hours < 48) return `${formatNumber(hours, 1)} hours`;
  return `${formatNumber(hours / 24, 1)} days`;
}

/** "0xb865…8980" */
export function shortAddress(address: string): string {
  return address.length <= 12 ? address : `${address.slice(0, 6)}…${address.slice(-4)}`;
}

/** Fills `{name}` slots in a sentence. An unknown slot is left as written. */
export function fill(template: string, slots: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in slots ? String(slots[name]) : match,
  );
}
