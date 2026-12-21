import { expect, test } from "@playwright/test";

/** Error monitoring (ADR 0029): a fault in the browser reaches the server's log route. */
const ENDPOINT = "/api/client-error";
const report = { source: "error", message: "e2e", path: "/method" };

test("an uncaught error and an unhandled rejection in the browser are each reported once", async ({
  page,
}) => {
  // A beacon's body cannot be read back here; what it holds is unit-tested (errorReport.test.ts).
  const statuses: number[] = [];
  page.on("response", (response) => {
    if (new URL(response.url()).pathname === ENDPOINT) statuses.push(response.status());
  });
  await page.goto("/method?from=test");
  await page.evaluate(() => {
    setTimeout(() => {
      throw new Error("e2e uncaught");
    });
    setTimeout(() => {
      throw new Error("e2e uncaught");
    });
    void Promise.reject(new Error("e2e rejected"));
  });
  // Three faults, two different: the repeat is not sent again.
  await expect.poll(() => statuses.length).toBe(2);
  await page.waitForTimeout(300);
  expect(statuses).toEqual([204, 204]);
});

test("the report route takes only well-formed reports from the site's own pages", async ({
  request,
  baseURL,
}) => {
  const own = { Origin: baseURL! };
  expect((await request.post(ENDPOINT, { data: report, headers: own })).status()).toBe(204);
  expect((await request.post(ENDPOINT, { data: report })).status()).toBe(403);
  expect(
    (
      await request.post(ENDPOINT, { data: report, headers: { Origin: "https://example.com" } })
    ).status(),
  ).toBe(403);
  expect(
    (await request.post(ENDPOINT, { data: { ...report, source: "x" }, headers: own })).status(),
  ).toBe(400);
  expect(
    (
      await request.post(ENDPOINT, {
        data: "not json",
        headers: { ...own, "Content-Type": "text/plain" },
      })
    ).status(),
  ).toBe(400);
  expect(
    (
      await request.post(ENDPOINT, {
        data: { ...report, stack: "s".repeat(20_000) },
        headers: own,
      })
    ).status(),
  ).toBe(413);
  expect((await request.get(ENDPOINT)).status()).toBe(405);
});

test("no analytics script is asked for away from the host", async ({ page }) => {
  const asked: string[] = [];
  page.on("request", (request) => {
    if (/_vercel|vercel-scripts/.test(request.url())) asked.push(request.url());
  });
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  expect(asked).toEqual([]);
});
