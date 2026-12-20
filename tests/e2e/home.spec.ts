import { expect, test } from "@playwright/test";

test("home renders the brand and the disclaimer", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Agent Audit");
  await expect(page.getByText("Not financial advice, past data only.")).toBeVisible();
});
