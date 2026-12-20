import { expect, test } from "@playwright/test";
import { expectPageIntact, watchForBreakage } from "./helpers";

const FLAG_CODES = [
  "btc_not_available",
  "fills_capped",
  "fills_start_mid_position",
  "no_closing_fills",
  "no_positive_closed_pnl",
  "not_computable",
  "step_floored",
  "steps_skipped_zero_value",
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
  await expect(page.getByTestId("method-version")).toContainText("1.0.0");

  // Every figure has its definition and limits.
  await expect(page.locator("#figures [data-figure]")).toHaveCount(12);
  await expect(page.locator("#figures")).toContainText(
    "What $100 following this account would be worth now",
  );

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
  await expect(limits).toContainText("makes the gain look larger than it was");
  await expect(limits).toContainText("Early PnL");
  await expect(limits).toContainText("Fills can be incomplete");

  // Day-1 reconciliation evidence.
  await expect(page.getByTestId("reconciliation-table").locator("tbody tr")).toHaveCount(11);
  await expect(page.locator("#reconciliation")).toContainText("not_checked");

  // How to verify a report hash; the snapshot hash is a marked slot until milestone 6.
  await expect(page.locator("#verify")).toContainText("shasum -a 256");
  await expect(page.locator("#verify")).toContainText("X-Report-SHA256");
  await expect(page.getByTestId("snapshot-hash-slot")).toBeVisible();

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
