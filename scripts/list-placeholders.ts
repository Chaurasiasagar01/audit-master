/**
 * Lists every user-facing string that is still a developer's stand-in, for
 * Priyansh to replace (spec 01, Ownership). Walks src/content for
 * `{ text, placeholder: true }`, the verdict templates and the dollar lines.
 *
 * Usage:
 *   pnpm placeholders                 prints each stand-in under its key
 *   pnpm placeholders --csv <file>    writes them as a sheet: one row each,
 *                                     with an empty column for the final wording
 *
 * The sheet starts with the verdicts and the error messages, the lines
 * people quote, and keeps the order of the files after that.
 */
import { writeFileSync } from "node:fs";
import * as audit from "../src/content/audit";
import * as errors from "../src/content/errors";
import * as figures from "../src/content/figures";
import * as flags from "../src/content/flags";
import * as leaderboard from "../src/content/leaderboard";
import * as method from "../src/content/method";
import * as timeline from "../src/content/timeline";
import {
  BANNED_OTHER_WORDING,
  VERDICT_DOLLAR_LINES,
  VERDICT_TEMPLATES,
} from "../src/content/verdicts";

type Row = { key: string; file: string; text: string };

function collect(value: unknown, path: string, file: string, out: Row[]): void {
  if (value === null || typeof value !== "object") return;
  const record = value as Record<string, unknown>;
  if (typeof record.text === "string" && typeof record.placeholder === "boolean") {
    if (record.placeholder) out.push({ key: path, file, text: record.text });
    return;
  }
  for (const [key, child] of Object.entries(record)) collect(child, `${path}.${key}`, file, out);
}

const rows: Row[] = [];
for (const template of VERDICT_TEMPLATES) {
  if (!template.placeholder) continue;
  rows.push({
    key: `verdicts.VERDICT_TEMPLATES.${template.id}`,
    file: "verdicts.ts",
    text: template.sentence,
  });
}
for (const line of VERDICT_DOLLAR_LINES) {
  if (!line.placeholder) continue;
  rows.push({
    key: `verdicts.VERDICT_DOLLAR_LINES.${line.id}`,
    file: "verdicts.ts",
    text: line.sentence,
  });
}
// The recommendation words are Priyansh's (2026-12-22); only the rest is a stand-in.
rows.push({
  key: "verdicts.BANNED_OTHER_WORDING (whole list)",
  file: "verdicts.ts",
  text: BANNED_OTHER_WORDING.join(", "),
});
collect(errors, "errors", "errors.ts", rows);
collect(flags, "flags", "flags.ts", rows);
collect(figures, "figures", "figures.ts", rows);
collect(audit, "audit", "audit.ts", rows);
collect(timeline, "timeline", "timeline.ts", rows);
collect(method, "method", "method.ts", rows);
collect(leaderboard, "leaderboard", "leaderboard.ts", rows);

/** The `{slots}` of a string: the final wording must keep each of them. */
function slotsOf(text: string): string {
  return [...new Set(text.match(/\{\w+\}/g) ?? [])].join(" ");
}

/** One CSV field (RFC 4180): quoted, with quotes doubled. */
const field = (value: string | number) => `"${String(value).replaceAll('"', '""')}"`;

function toCsv(list: readonly Row[]): string {
  const header = [
    "#",
    "File",
    "Key",
    "Current wording (stand-in)",
    "Slots to keep",
    "Final wording",
  ];
  const lines = [header.map(field).join(",")];
  list.forEach((row, i) => {
    lines.push([i + 1, row.file, row.key, row.text, slotsOf(row.text), ""].map(field).join(","));
  });
  return `${lines.join("\r\n")}\r\n`;
}

const csvAt = process.argv.indexOf("--csv");
if (csvAt >= 0) {
  const file = process.argv[csvAt + 1];
  if (file === undefined) throw new Error("Usage: pnpm placeholders --csv <file>");
  writeFileSync(file, toCsv(rows));
  console.log(`Wrote ${rows.length} placeholder strings to ${file}.`);
} else {
  for (const row of rows) console.log(`${row.key}\n    ${row.text}`);
  console.log(`\n${rows.length} placeholder strings in src/content.`);
}
