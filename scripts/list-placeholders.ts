/**
 * Lists every user-facing string that is still a developer's stand-in, for
 * Priyansh to replace (spec 01, Ownership). Walks src/content for
 * `{ text, placeholder: true }` and the verdict templates.
 *
 * Usage: pnpm placeholders
 */
import * as audit from "../src/content/audit";
import * as errors from "../src/content/errors";
import * as figures from "../src/content/figures";
import * as flags from "../src/content/flags";
import * as leaderboard from "../src/content/leaderboard";
import * as method from "../src/content/method";
import {
  BANNED_OTHER_WORDING,
  VERDICT_DOLLAR_LINES,
  VERDICT_TEMPLATES,
} from "../src/content/verdicts";

export function collect(value: unknown, path: string, out: Array<[string, string]>): void {
  if (value === null || typeof value !== "object") return;
  const record = value as Record<string, unknown>;
  if (typeof record.text === "string" && typeof record.placeholder === "boolean") {
    if (record.placeholder) out.push([path, record.text]);
    return;
  }
  for (const [key, child] of Object.entries(record)) collect(child, `${path}.${key}`, out);
}

const out: Array<[string, string]> = [];
for (const template of VERDICT_TEMPLATES) {
  if (template.placeholder)
    out.push([`verdicts.VERDICT_TEMPLATES.${template.id}`, template.sentence]);
}
for (const line of VERDICT_DOLLAR_LINES) {
  if (line.placeholder) out.push([`verdicts.VERDICT_DOLLAR_LINES.${line.id}`, line.sentence]);
}
// The recommendation words are Priyansh's (2026-12-22); only the rest is a stand-in.
out.push(["verdicts.BANNED_OTHER_WORDING (whole list)", BANNED_OTHER_WORDING.join(", ")]);
collect(errors, "errors", out);
collect(flags, "flags", out);
collect(figures, "figures", out);
collect(audit, "audit", out);
collect(method, "method", out);
collect(leaderboard, "leaderboard", out);

for (const [path, text] of out) console.log(`${path}\n    ${text}`);
console.log(`\n${out.length} placeholder strings in src/content.`);
