import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { expect, type Page } from "@playwright/test";

const ROOT = path.resolve(__dirname, "..");

type Fixture = { address: string; label: string; details?: { master?: string } };

const manifest = JSON.parse(readFileSync(path.join(ROOT, "fixtures/manifest.json"), "utf8")) as {
  accounts: Fixture[];
};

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
