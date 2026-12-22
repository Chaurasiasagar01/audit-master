import { expect, test } from "@playwright/test";
import { expectPageIntact, fixtureSnapshot, sha256, watchForBreakage } from "./helpers";

const FLAG_CODES = [
  "btc_not_available",
  "fills_capped",
  "fills_start_mid_position",
  "flows_estimated",
  "no_closing_fills",
  "no_positive_closed_pnl",
  "not_computable",
  "pnl_before_record",
  "pnl_in_skipped_steps",
  "step_floored",
  "steps_skipped_low_capital",
  "stitch_window_skipped",
  "worst_week_not_available",
  "zero_worst_drop",
];

test("method: every figure, constant, flag, limit, the evidence, hash check and changelog", async ({
  page,
}) => {
  const done = watchForBreakage(page);
  await page.goto("/method");
  await expectPageIntact(page);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Method");
  await expect(page.getByTestId("method-version")).toContainText("2.6.0");

  // Every figure has its definition and limits.
  await expect(page.locator("#figures [data-figure]")).toHaveCount(13);
  await expect(page.locator("#figures")).toContainText(
    "What $100 following this account would be worth now",
  );

  // The event timeline: what it is, its limits, and every kind of event.
  await expect(page.locator("#timeline")).toContainText(
    "to date the deposits and withdrawals inside each step",
  );
  await expect(page.locator("#timeline")).toContainText("10,000 ledger events");
  await expect(page.getByTestId("timeline-kinds").locator("[data-kind]")).toHaveCount(10);

  // Every flag code, in plain English.
  await expect(page.locator("[data-flag]")).toHaveCount(FLAG_CODES.length);
  for (const code of FLAG_CODES) {
    await expect(page.locator(`[data-flag="${code}"] dd`)).not.toBeEmpty();
  }

  // The constants the spec names (05.5), read from the engine.
  const constants = page.getByTestId("constants-table");
  for (const value of ["36 hours", "30 days", "20 closing fills", "10,000 fills", "20%", "6"]) {
    await expect(constants.getByRole("cell", { name: value, exact: false }).first()).toBeVisible();
  }

  // Stitching rule, the limits that must be stated, and that fills can be incomplete.
  await expect(page.locator("#readings")).toContainText("Stitching rule");
  const limits = page.locator("#limits");
  await expect(limits).toContainText("Deposits and withdrawals inside a step");
  await expect(limits).toContainText("taken to have moved halfway through the step");
  await expect(limits).toContainText("Early PnL");
  await expect(limits).toContainText("Fills can be incomplete");

  // Day-1 reconciliation evidence.
  await expect(page.getByTestId("reconciliation-table").locator("tbody tr")).toHaveCount(11);
  await expect(page.locator("#reconciliation")).toContainText("not_checked");

  // How to verify a report hash.
  await expect(page.locator("#verify")).toContainText("shasum -a 256");
  await expect(page.locator("#verify")).toContainText("X-Report-SHA256");

  // The one-line ranking rule and its limit for losing accounts (ADR 0006).
  await expect(page.getByTestId("ranking-rule")).toHaveText(
    "Ranked rows are sorted by risk-adjusted return (return divided by worst drop), highest first, and ties break by address.",
  );
  await expect(page.getByTestId("ranking-limit")).toContainText(
    "only informative for profitable accounts",
  );
  await expect(page.locator("#ranking")).toContainText("not a recommendation");

  // The daily copies, their hashes and how to check one (spec 05.5, 06.5, ADR 0025).
  const { current, bytes } = fixtureSnapshot();
  const snapshot = page.locator("#daily-copies");
  await expect(snapshot).toContainText("at most every 3 hours");
  await expect(snapshot.getByTestId("snapshot-hash")).toHaveText(current.leaderboardSha256);
  await expect(snapshot.getByTestId("snapshot-hash")).toHaveText(sha256(bytes));
  await expect(snapshot.getByTestId("snapshot-date")).toHaveText(current.date);
  await expect(snapshot).toContainText(
    `shasum -a 256 data/snapshots/${current.date}/leaderboard.json`,
  );
  await expect(snapshot).toContainText("shasum -a 256 -c SHA256SUMS");

  await expect(page.getByTestId("changelog")).toContainText("1.0.0");
  done();
});

test("the header links home and to the method page", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Method" }).click();
  await expect(page).toHaveURL("/method");
  await page.getByRole("link", { name: "Quartermaster | Agent Audit" }).click();
  await expect(page).toHaveURL("/");
});
