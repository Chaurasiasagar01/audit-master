import { ESLint } from "eslint";
import { describe, expect, it } from "vitest";

/**
 * Proves the lint rule that keeps src/engine pure (ADR 0002, spec 07.2):
 * each snippet is linted as if it were a file under src/engine.
 */
const eslint = new ESLint();

async function ruleIdsFor(code: string, filePath: string): Promise<string[]> {
  const [result] = await eslint.lintText(code, { filePath });
  return (result?.messages ?? []).map((m) => m.ruleId ?? "fatal");
}

const banned: Array<[label: string, code: string]> = [
  ["network", "export const f = () => fetch('https://example.com');"],
  ["clock: Date.now", "export const f = () => Date.now();"],
  ["clock: new Date()", "export const f = () => new Date();"],
  ["environment", "export const f = () => process.env.HOME;"],
  ["randomness", "export const f = () => Math.random();"],
  ["Math.pow", "export const f = (x: number) => Math.pow(x, 2);"],
  ["** operator", "export const f = (x: number) => x ** 2;"],
  ["Math.log", "export const f = (x: number) => Math.log(x);"],
  ["node built-in", "import { readFileSync } from 'node:fs';\nexport const f = readFileSync;"],
  [
    "node:crypto outside hash.ts",
    "import { createHash } from 'node:crypto';\nexport const f = createHash;",
  ],
  ["I/O layer by alias", "import { x } from '@/hyperliquid/client';\nexport const f = x;"],
  ["I/O layer by relative path", "import { x } from '../hyperliquid/client';\nexport const f = x;"],
  ["web app", "import { x } from 'next/server';\nexport const f = x;"],
  ["globalThis", "export const f = () => globalThis.fetch;"],
  ["dynamic import", "export const f = () => import('./figures');"],
];

describe("engine purity lint rule", () => {
  it.each(banned)("rejects %s in src/engine", async (_label, code) => {
    const ids = await ruleIdsFor(code, "src/engine/example.ts");
    expect(ids.some((id) => id.startsWith("no-restricted-"))).toBe(true);
  });

  it("allows plain arithmetic and a timestamp passed in as data", async () => {
    const code =
      "export const f = (t: number, a: number, b: number) => new Date(t).getTime() + (a - b) / (a * b);\n";
    expect(await ruleIdsFor(code, "src/engine/example.ts")).toEqual([]);
  });

  it("allows node:crypto in src/engine/hash.ts and nothing else from node", async () => {
    const ok = "import { createHash } from 'node:crypto';\nexport const f = createHash;\n";
    expect(await ruleIdsFor(ok, "src/engine/hash.ts")).toEqual([]);
    const bad = "import { readFileSync } from 'node:fs';\nexport const f = readFileSync;\n";
    expect(await ruleIdsFor(bad, "src/engine/hash.ts")).toContain("no-restricted-imports");
  });

  it("does not apply outside src/engine", async () => {
    const code = "export const f = () => fetch('https://example.com');\n";
    expect(await ruleIdsFor(code, "src/hyperliquid/example.ts")).toEqual([]);
  });
});
