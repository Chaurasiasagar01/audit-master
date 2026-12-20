import { expect, test } from "@playwright/test";
import { expectPageIntact, fixture, watchForBreakage } from "./helpers";

const LABEL = "Paste a Hyperliquid address or vault";

test("home: the brand, one search box, the leaderboard slot and the disclaimer", async ({
  page,
}) => {
  const done = watchForBreakage(page);
  await page.goto("/");
  await expectPageIntact(page);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Agent Audit");
  await expect(page.getByRole("textbox")).toHaveCount(1);
  await expect(page.getByLabel(LABEL)).toBeVisible();
  await expect(page.getByTestId("leaderboard-slot")).toBeVisible();
  done();
});

test("a valid address goes to its audit page, lower-cased", async ({ page }) => {
  const { address } = fixture("account-active");
  await page.goto("/");
  await page.getByLabel(LABEL).fill(`  0x${address.slice(2).toUpperCase()} `);
  await page.getByLabel(LABEL).press("Enter");
  await expect(page).toHaveURL(`/a/${address}`);
  await expect(page.getByTestId("verdict")).toBeVisible();
});

test("a malformed address shows an inline message and does not navigate", async ({ page }) => {
  const done = watchForBreakage(page);
  await page.goto("/");
  for (const input of ["garbage", "", "0x123", "0xb8658b787e988494de815fec7f575cca79ab898"]) {
    await page.getByLabel(LABEL).fill(input);
    await page.getByRole("button", { name: "Audit" }).click();
    await expect(page.getByTestId("search-error")).toHaveText(
      "That doesn't look like a Hyperliquid address.",
    );
    await expect(page).toHaveURL("/");
  }
  // Typing again clears the message.
  await page.getByLabel(LABEL).fill("0x");
  await expect(page.getByTestId("search-error")).toHaveCount(0);
  await expectPageIntact(page);
  done();
});
