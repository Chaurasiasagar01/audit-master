import { expect, test } from "@playwright/test";
import { expectPageIntact, fixture, FORCED, watchForBreakage } from "./helpers";

/** Every error state of spec 05.6, on the audit page and on the API route. */
const CASES = [
  {
    name: "invalid address, visited directly",
    path: "garbage",
    code: "invalid_address",
    status: 400,
    sentence: "That doesn't look like a Hyperliquid address.",
  },
  {
    name: "agent wallet",
    path: fixture("agent-wallet").address,
    code: "agent_wallet",
    status: 422,
    sentence: "Agent wallets hold no history.",
  },
  {
    name: "no history",
    path: fixture("never-used").address,
    code: "no_history",
    status: 404,
    sentence: "No trading history found for this address.",
  },
  {
    name: "rate limited",
    path: FORCED.rate_limited,
    code: "rate_limited",
    status: 503,
    sentence: "Hyperliquid is busy. Try again in a minute.",
  },
  {
    name: "upstream error",
    path: FORCED.upstream_error,
    code: "upstream_error",
    status: 502,
    sentence: "Couldn't reach Hyperliquid.",
  },
];

for (const { name, path, code, status, sentence } of CASES) {
  test(`${name}: the page explains it and the API answers ${status}`, async ({ page }) => {
    const done = watchForBreakage(page);
    await page.goto(`/a/${path}`);
    await expectPageIntact(page);
    const error = page.getByTestId("audit-error");
    await expect(error).toHaveAttribute("data-error-code", code);
    await expect(error.getByRole("heading", { level: 1 })).toContainText(sentence);
    await expect(page.getByTestId("verdict")).toHaveCount(0);
    await expect(error.getByRole("link", { name: "Audit another address" })).toBeVisible();
    done();

    const response = await page.request.get(`/api/audit?address=${path}`);
    expect(response.status()).toBe(status);
    const body = (await response.json()) as { error: { code: string; message: string } };
    expect(body.error.code).toBe(code);
    expect(body.error.message).toContain(sentence);
    expect(response.headers()["x-report-sha256"]).toBeUndefined();
    expect(response.headers()["retry-after"]).toBe(code === "rate_limited" ? "60" : undefined);
  });
}

test("agent wallet: links to the master account's audit", async ({ page }) => {
  const agent = fixture("agent-wallet");
  const master = agent.details!.master!;
  await page.goto(`/a/${agent.address}`);
  const link = page.getByTestId("master-link");
  await expect(link).toHaveAttribute("href", `/a/${master}`);
  await expect(page.getByTestId("audit-error")).toContainText(master);

  const response = await page.request.get(`/api/audit?address=${agent.address}`);
  expect(((await response.json()) as { error: { master: string } }).error.master).toBe(master);

  // Following it is not a broken page either (no recording for the master: an upstream error).
  await link.click();
  await expect(page).toHaveURL(`/a/${master}`);
  await expectPageIntact(page);
});

test("rate limited and upstream error offer a retry", async ({ page }) => {
  for (const address of [FORCED.rate_limited, FORCED.upstream_error]) {
    await page.goto(`/a/${address}`);
    await expect(page.getByRole("link", { name: "Try again" })).toHaveAttribute(
      "href",
      `/a/${address}`,
    );
  }
});

test("other malformed addresses break no page", async ({ page }) => {
  const done = watchForBreakage(page);
  for (const path of [
    "0x123",
    "0xZZ58b787e988494de815fec7f575cca79ab8980ZZ",
    "b8658b787e988494de815fec7f575cca79ab8980",
    "%3Cscript%3Ealert(1)%3C%2Fscript%3E",
    `${"0x"}${"a".repeat(400)}`,
  ]) {
    await page.goto(`/a/${path}`);
    await expectPageIntact(page);
    await expect(page.getByTestId("audit-error")).toHaveAttribute(
      "data-error-code",
      "invalid_address",
    );
  }
  done();

  const missing = await page.request.get("/api/audit");
  expect(missing.status()).toBe(400);
});

test("an unknown route is a tidy 404", async ({ page }) => {
  const response = await page.goto("/no-such-page");
  expect(response?.status()).toBe(404);
  await expectPageIntact(page);
});
