import { readFileSync } from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";
import {
  expectPageIntact,
  fixture,
  fixtureSnapshot,
  FORCED,
  FROZEN_FALLBACK,
  pngSize,
  sha256,
  watchForBreakage,
} from "./helpers";

/**
 * The frozen-report fallback (ADR 0024). The test server makes the live
 * fetch of one listed address fail (playwright.config.ts); its audit must
 * then be the snapshot's frozen report, said to be so, everywhere.
 */
const { current, rows } = fixtureSnapshot();
const address = fixture(FROZEN_FALLBACK).address;
const row = rows.find((candidate) => candidate.address === address)!;
const committed = readFileSync(
  path.resolve(__dirname, "../fixtures/snapshots", current.date, "reports", `${address}.json`),
);

test("a listed address whose live fetch fails shows its frozen report, and says so", async ({
  page,
}) => {
  const done = watchForBreakage(page);
  const response = await page.goto(`/a/${address}`);
  expect(response?.status()).toBe(200);
  await expectPageIntact(page);

  const notice = page.getByTestId("frozen-notice");
  await expect(notice).toBeVisible();
  await expect(notice).toHaveAttribute("data-snapshot-date", current.date);
  await expect(notice).toContainText("20 Dec 2026");
  await expect(notice.getByRole("link")).toHaveAttribute("href", `/a/${address}`);

  // The report under the notice is the committed file: same hash as the leaderboard row.
  await expect(page.getByTestId("verdict")).toBeVisible();
  await expect(page.getByTestId("subject-address")).toHaveText(address);
  await expect(page.getByTestId("report-sha256")).toHaveText(row.reportSha256);
  expect(sha256(committed)).toBe(row.reportSha256);

  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("link", { name: "Download the report (JSON)" }).click(),
  ]);
  expect(readFileSync(await download.path()).equals(committed)).toBe(true);
  done();
});

test("the API serves the same frozen bytes, marked as the snapshot's", async ({ request }) => {
  const response = await request.get(`/api/audit?address=${address}`);
  expect(response.status()).toBe(200);
  expect((await response.body()).equals(committed)).toBe(true);
  const headers = response.headers();
  expect(headers["x-report-sha256"]).toBe(row.reportSha256);
  expect(headers["x-report-source"]).toBe("snapshot");
  expect(headers["x-snapshot-date"]).toBe(current.date);
  // Held only as long as the failure is, so the next minute tries the live audit again.
  expect(headers["cache-control"]).toBe("public, s-maxage=60");
});

test("a live report is marked live and carries no snapshot date", async ({ request, page }) => {
  const live = fixture("account-active").address;
  const response = await request.get(`/api/audit?address=${live}`);
  expect(response.headers()["x-report-source"]).toBe("live");
  expect(response.headers()["x-snapshot-date"]).toBeUndefined();
  await page.goto(`/a/${live}`);
  await expect(page.getByTestId("verdict")).toBeVisible();
  await expect(page.getByTestId("frozen-notice")).toHaveCount(0);
});

test("the share image and the preview text use the frozen verdict", async ({ request, page }) => {
  const image = await request.get(`/a/${address}/opengraph-image`);
  expect(image.status()).toBe(200);
  expect(pngSize(await image.body())).toEqual({ width: 1200, height: 630 });
  expect(image.headers()["cache-control"]).toBe("public, s-maxage=60");

  await page.goto(`/a/${address}`);
  const verdict = (JSON.parse(committed.toString("utf8")) as { verdict: { text: string } }).verdict
    .text;
  await expect(page.locator('meta[property="og:description"]')).toHaveAttribute("content", verdict);
});

test("an address that is not listed still gets the error when its fetch fails", async ({
  page,
  request,
}) => {
  const unlisted = FORCED.upstream_error;
  expect((await request.get(`/api/audit?address=${unlisted}`)).status()).toBe(502);
  await page.goto(`/a/${unlisted}`);
  await expect(page.getByTestId("frozen-notice")).toHaveCount(0);
  await expect(page.getByTestId("verdict")).toHaveCount(0);
});

test.describe("without client JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("the notice and the frozen report are in the HTML that arrives", async ({ page }) => {
    await page.goto(`/a/${address}`);
    await expect(page.getByTestId("frozen-notice")).toBeVisible();
    await expect(page.getByTestId("report-sha256")).toHaveText(row.reportSha256);
  });
});
