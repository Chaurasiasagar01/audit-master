import { expect, test } from "@playwright/test";
import { expectPageIntact, LIMITED_VISITOR, pngSize, watchForBreakage } from "./helpers";

/**
 * The per-visitor limit on new audits (ADR 0028). The test server applies it
 * to one visitor only, so the other tests never meet it.
 *
 * These addresses have no recording: in fixture mode each is an audit that
 * runs and ends in `upstream_error`, held for 60 seconds.
 */
const unrecorded = (n: number) => `0x${"0".repeat(35)}a${n.toString(16).padStart(4, "0")}`;
const asLimited = { "x-real-ip": LIMITED_VISITOR };

test("a visitor who starts too many new audits is told to wait, and nobody else is", async ({
  browser,
  request,
}) => {
  // Start new audits until one is refused. Five are allowed at once.
  let started = 0;
  let refusedAddress = "";
  for (let n = 1; n <= 8 && refusedAddress === ""; n += 1) {
    const response = await request.get(`/api/audit?address=${unrecorded(n)}`, {
      headers: asLimited,
    });
    if (response.status() === 502) {
      started += 1;
      continue;
    }
    expect(response.status()).toBe(429);
    const body = (await response.json()) as { error: { code: string; message: string } };
    expect(body.error.code).toBe("too_many_audits");
    expect(body.error.message).toContain("Try again in a minute.");
    const retryAfter = Number(response.headers()["retry-after"]);
    expect(retryAfter).toBeGreaterThanOrEqual(1);
    expect(retryAfter).toBeLessThanOrEqual(60);
    expect(response.headers()["cache-control"]).toBe("no-store");
    refusedAddress = unrecorded(n);
  }
  expect(refusedAddress).not.toBe("");
  expect(started).toBeGreaterThanOrEqual(1);
  expect(started).toBeLessThanOrEqual(5);

  // The refusal was this visitor's alone: it was not kept for the address.
  const other = await request.get(`/api/audit?address=${refusedAddress}`);
  expect(other.status()).toBe(502);

  // An audit that is already cached is free, even with nothing left.
  const cached = await request.get(`/api/audit?address=${refusedAddress}`, { headers: asLimited });
  expect(cached.status()).toBe(502);

  // The page says it, with a way to try again, and the share image is never kept.
  const context = await browser.newContext({ extraHTTPHeaders: asLimited });
  const page = await context.newPage();
  const done = watchForBreakage(page);
  const fresh = unrecorded(99);
  await page.goto(`/a/${fresh}`);
  await expectPageIntact(page);
  const error = page.getByTestId("audit-error");
  await expect(error).toHaveAttribute("data-error-code", "too_many_audits");
  await expect(error.getByRole("heading", { level: 1 })).toContainText("Try again in a minute.");
  await expect(page.getByRole("link", { name: "Try again" })).toHaveAttribute(
    "href",
    `/a/${fresh}`,
  );
  done();

  const image = await page.request.get(`/a/${fresh}/opengraph-image`);
  expect(image.status()).toBe(200);
  expect(pngSize(await image.body())).toEqual({ width: 1200, height: 630 });
  expect(image.headers()["cache-control"]).toBe("no-store");
  await context.close();
});
