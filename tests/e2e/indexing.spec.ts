import { expect, test } from "@playwright/test";
import { fixture, fixtureSnapshot, FORCED, FROZEN_FALLBACK } from "./helpers";

/** What search engines may index (ADR 0031). In the tests every recorded account is listed. */
const robots = 'meta[name="robots"]';
const canonical = 'link[rel="canonical"]';

test("robots.txt allows the site, keeps crawlers off the API and names the sitemap", async ({
  request,
  baseURL,
}) => {
  const response = await request.get("/robots.txt");
  expect(response.status()).toBe(200);
  const text = await response.text();
  expect(text).toContain("User-Agent: *");
  expect(text).toContain("Allow: /");
  expect(text).toContain("Disallow: /api/");
  expect(text).toContain("Disallow: /search");
  expect(text).toContain(`Sitemap: ${baseURL}/sitemap.xml`);
});

test("the sitemap is the static pages and the listed addresses, nothing else", async ({
  request,
  baseURL,
}) => {
  const response = await request.get("/sitemap.xml");
  expect(response.status()).toBe(200);
  const urls = [...(await response.text()).matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  const listed = fixtureSnapshot().rows.map((row) => `${baseURL}/a/${row.address}`);
  expect(listed.length).toBeGreaterThan(0);
  expect([...urls].sort()).toEqual(
    [baseURL!, `${baseURL}/leaderboard`, `${baseURL}/method`, ...listed].sort(),
  );
});

test("the static pages are indexable and name their own address", async ({ page, baseURL }) => {
  for (const path of ["/", "/leaderboard", "/method"]) {
    await page.goto(path);
    await expect(page.locator(robots)).toHaveCount(0);
    await expect(page.locator(canonical)).toHaveAttribute(
      "href",
      path === "/" ? baseURL! : `${baseURL}${path}`,
    );
  }
});

test("a listed address is indexable, and every spelling points at the lower-case page", async ({
  page,
  baseURL,
}) => {
  const { address } = fixture("account-active");
  await page.goto(`/a/${address.replace("0x", "0X").toUpperCase().replace("0X", "0x")}`);
  await expect(page.getByTestId("verdict")).toBeVisible();
  await expect(page.locator(robots)).toHaveAttribute("content", "index, follow");
  await expect(page.locator(canonical)).toHaveAttribute("href", `${baseURL}/a/${address}`);

  // So is the report from the daily copy, shown when the live fetch fails.
  await page.goto(`/a/${fixture(FROZEN_FALLBACK).address}`);
  await expect(page.getByTestId("frozen-notice")).toBeVisible();
  await expect(page.locator(robots)).toHaveAttribute("content", "index, follow");
});

test("an address that is not listed, an error and a malformed address are not indexed", async ({
  page,
}) => {
  for (const path of [fixture("never-used").address, FORCED.rate_limited, "garbage"]) {
    await page.goto(`/a/${path}`);
    await expect(page.getByTestId("audit-error")).toBeVisible();
    await expect(page.locator(robots)).toHaveAttribute("content", "noindex, nofollow");
  }
  await page.goto("/a/garbage");
  await expect(page.locator(canonical)).toHaveCount(0);
});
