import { expect, test } from "@playwright/test";
import {
  expectPageIntact,
  fixture,
  fixtureSnapshot,
  SAVED_COPY_FIRST,
  watchForBreakage,
} from "./helpers";

/**
 * The saved copy first (ADR 0040). A new audit takes about half a minute,
 * so the audit page of a listed address shows the report of the daily copy
 * at once, says the live audit is running, and gives way to it.
 *
 * The test server does this for one address only (playwright.config.ts),
 * and only until the audit behind it has ended, so this is one test.
 */
const { current, rows } = fixtureSnapshot();
const address = fixture(SAVED_COPY_FIRST).address;
const row = rows.find((candidate) => candidate.address === address)!;

test("a listed address shows its saved copy at once, then the live audit", async ({ page }) => {
  const done = watchForBreakage(page);
  const response = await page.goto(`/a/${address}`);
  expect(response?.status()).toBe(200);
  // In the HTML that arrives, so it is read without client JavaScript too.
  expect(await response!.text()).toContain('data-live-pending="true"');
  await expectPageIntact(page);

  const notice = page.getByTestId("frozen-notice");
  await expect(notice).toBeVisible();
  await expect(notice).toHaveAttribute("data-live-pending", "true");
  await expect(notice).toHaveAttribute("data-snapshot-date", current.date);
  await expect(notice).toContainText("The live audit is running");
  await expect(notice).toContainText("20 Dec 2026");
  await expect(notice).not.toContainText("could not be reached");
  await expect(page.getByTestId("pending-auto")).toBeVisible();

  // The report under the notice is the daily copy's: the leaderboard row's hash.
  await expect(page.getByTestId("verdict")).toBeVisible();
  await expect(page.getByTestId("subject-address")).toHaveText(address);
  await expect(page.getByTestId("report-sha256")).toHaveText(row.reportSha256);

  // The audit ran after the response. The link asks again and gets the live report.
  await notice.getByRole("link", { name: "Load the live audit now" }).click();
  await expect(page.getByTestId("frozen-notice")).toHaveCount(0);
  await expect(page.getByTestId("verdict")).toBeVisible();
  await expect(page.getByTestId("subject-address")).toHaveText(address);
  done();
});
