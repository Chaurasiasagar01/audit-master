import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { expect, type Page } from "@playwright/test";

const ROOT = path.resolve(__dirname, "..");

type Fixture = { address: string; label: string; details?: { master?: string } };

const manifest = JSON.parse(readFileSync(path.join(ROOT, "fixtures/manifest.json"), "utf8")) as {
  recordedAt: number;
  accounts: Fixture[];
};

/** The moment the fixtures were recorded: the clock of the app under test. */
export const recordedAt = manifest.recordedAt;

export const goldenHashes = JSON.parse(
  readFileSync(path.join(ROOT, "golden/report-hashes.json"), "utf8"),
) as Record<string, { address: string; reportSha256: string }>;

export function fixture(label: string): Fixture {
  const found = manifest.accounts.find((account) => account.label === label);
  if (!found) throw new Error(`No fixture labelled ${label}`);
  return found;
}

/** Addresses that fixture mode turns into errors (src/hyperliquid/fixtureMode.ts). */
export const FORCED = {
  rate_limited: "0x0000000000000000000000000000000000000429",
  upstream_error: "0x0000000000000000000000000000000000000502",
};

/**
 * The listed fixture whose live fetch the test server makes fail, so its
 * audit is the snapshot's frozen report (ADR 0024). playwright.config.ts
 * names the same address in AUDIT_FIXTURES_FAIL.
 */
export const FROZEN_FALLBACK = "account-long-record";

/**
 * The listed fixture whose audit page shows its saved copy first, while the
 * live audit runs (ADR 0040). playwright.config.ts names the same address
 * in AUDIT_FIXTURES_SAVED_COPY_FIRST. Only one test may open its audit: the
 * saved copy is shown once, until the audit behind it has ended.
 */
export const SAVED_COPY_FIRST = "vault-young";

/**
 * The one visitor the test server limits (ADR 0028): requests that carry
 * this address in `x-real-ip`. playwright.config.ts names the same one in
 * AUDIT_FIXTURES_LIMIT_VISITOR.
 */
export const LIMITED_VISITOR = "203.0.113.9";

export const DISCLAIMER = "Not financial advice, past data only.";

export const sha256 = (bytes: Buffer | string): string =>
  createHash("sha256").update(bytes).digest("hex");

/** Fails the test on any uncaught page error or console error. Call before navigating. */
export function watchForBreakage(page: Page): () => void {
  const problems: string[] = [];
  page.on("pageerror", (error) => problems.push(`pageerror: ${error.message}`));
  page.on("console", (message) => {
    if (message.type() === "error") problems.push(`console: ${message.text()}`);
  });
  return () => expect(problems, "page errors").toEqual([]);
}

/** What every page must have, whatever it shows. */
export async function expectPageIntact(page: Page): Promise<void> {
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByText(DISCLAIMER)).toBeVisible();
  await expect(page.getByText("Application error")).toHaveCount(0);
}

/**
 * The snapshot `pnpm build:e2e` builds from the recorded fixtures, which is
 * the one the app under test was built from (tests/fixtures/snapshots).
 */
export type SnapshotRow = {
  rank: number | null;
  unrankedReason: string | null;
  address: string;
  name: string;
  reportSha256: string;
  return: number | null;
};

export function fixtureSnapshot(): {
  current: { date: string; leaderboardSha256: string };
  bytes: Buffer;
  rows: SnapshotRow[];
  listed: number;
} {
  const root = path.join(ROOT, "fixtures/snapshots");
  const current = JSON.parse(readFileSync(path.join(root, "current.json"), "utf8")) as {
    date: string;
    leaderboardSha256: string;
  };
  const bytes = readFileSync(path.join(root, current.date, "leaderboard.json"));
  const leaderboard = JSON.parse(bytes.toString("utf8")) as { listed: number; rows: SnapshotRow[] };
  return { current, bytes, rows: leaderboard.rows, listed: leaderboard.listed };
}

/** Width and height from a PNG's header, after checking it is a PNG. */
export function pngSize(bytes: Buffer): { width: number; height: number } {
  expect(bytes.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
  expect(bytes.subarray(12, 16).toString("ascii")).toBe("IHDR");
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}
