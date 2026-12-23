import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { expectPageIntact, fixture, goldenHashes, sha256, watchForBreakage } from "./helpers";

const FIGURES = [
  "return",
  "profitUsd",
  "vsBtc",
  "worstDrop",
  "daysUnderwater",
  "worstWeek",
  "riskAdjustedReturn",
  "recordLength",
  "luckCheck",
  "winRate",
  "feesUsd",
  "fundingUsd",
];

const figure = (page: Page, key: string) => page.locator(`[data-figure="${key}"]`);
const badge = (page: Page, code: string) => page.locator(`[data-badge="${code}"]`);

/**
 * The hash on the page, the X-Report-SHA256 header, the SHA-256 of the
 * downloaded file and the committed golden hash must all be one value.
 */
async function expectHashesAgree(page: Page, label: string): Promise<void> {
  const { address } = fixture(label);
  const golden = goldenHashes[label]!.reportSha256;

  const shown = (await page.getByTestId("report-sha256").innerText()).trim();
  expect(shown).toBe(golden);

  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("link", { name: "Download the report (JSON)" }).click(),
  ]);
  expect(download.suggestedFilename()).toBe(`agent-audit-${address}.json`);
  const file = readFileSync(await download.path());
  expect(sha256(file)).toBe(golden);

  const response = await page.request.get(`/api/audit?address=${address}`);
  expect(response.status()).toBe(200);
  expect(response.headers()["x-report-sha256"]).toBe(golden);
  expect(response.headers()["content-type"]).toBe("application/json");
  expect(response.headers()["cache-control"]).toBe("public, s-maxage=600");
  const body = await response.body();
  expect(sha256(body)).toBe(golden);
  expect(body.equals(file)).toBe(true);
}

test("a long record: every figure, flags, chart, BTC comparison and one hash everywhere", async ({
  page,
}) => {
  const done = watchForBreakage(page);
  const { address } = fixture("account-active");
  await page.goto(`/a/${address}`);
  await expectPageIntact(page);

  await expect(page.getByTestId("verdict")).toHaveText(
    // Return and dollar profit disagree in sign, so the dollar line follows (ADR 0037).
    "Lost 20.6% after fees since August 2026, and fell 70.1% from its high along the way. In dollars it made $42,323: the percentage counts every period alike, however much money the account held, and leaves out anything before its first reading.",
  );
  await expect(page.getByTestId("subject-address")).toHaveText(address);
  // A listed address showing a report is indexable (ADR 0031).
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "index, follow");

  for (const key of [...FIGURES, "worstPeriod"]) await expect(figure(page, key)).toBeVisible();
  await expect(figure(page, "return")).toContainText("−20.6%");
  await expect(figure(page, "profitUsd")).toContainText("$42,323.19");
  await expect(figure(page, "vsBtc")).toContainText("+6.7 points");
  await expect(figure(page, "worstDrop")).toContainText("70.1%");
  await expect(figure(page, "luckCheck")).toContainText("54.6%");
  // Fees paid in other tokens are valued and included, and the page says how much (ADR 0033).
  await expect(figure(page, "feesUsd")).toContainText("$607.63");
  await expect(page.getByTestId("fees-other-tokens")).toContainText(
    "Includes $0.73 from 12 fill(s) that paid the fee in another token",
  );
  await expect(page.getByTestId("fees-unconverted")).toHaveCount(0);
  // Funding is its own figure, with what it covers (ADR 0030).
  await expect(figure(page, "fundingUsd")).toContainText("$11,645.54");
  await expect(page.getByTestId("funding-coverage")).toContainText("288 payments");
  await expect(page.getByTestId("funding-coverage")).toContainText("Already inside the profit.");
  await expect(page.locator("[data-figure]").filter({ hasText: "n/a" })).toHaveCount(0);

  // Feedback of 2026-12-23: a figure says its period and its base, under it and behind its ⓘ.
  await expect(figure(page, "return")).toContainText(
    /^.*\d{1,2} \w{3} \d{4} to \d{1,2} \w{3} \d{4}, starting from an account value of \$[\d,.]+\./,
  );
  await expect(figure(page, "profitUsd")).toContainText(/Whole history up to .*Account value: \$/);
  await expect(figure(page, "vsBtc")).toContainText(/Holding BTC returned [+−][\d.]+%\./);
  // Days underwater is a whole number of days.
  await expect(figure(page, "daysUnderwater")).toContainText(/^\D*\d[\d,]* days/);
  await expect(figure(page, "daysUnderwater")).not.toContainText(/\d\.\d days/);
  // Reading spacing is behind the ⓘ of worst drop and days underwater, not under the figure.
  await expect(figure(page, "worstDrop")).not.toContainText("hours apart");
  await figure(page, "worstDrop").getByRole("button").click();
  await expect(page.getByTestId("figure-detail")).toContainText([
    /^For this account: from .* to .*\.$/,
    /Readings: typically 4\.3 hours apart, at most 7\.1 days apart/,
  ]);
  await page.keyboard.press("Escape");

  // Not a short record; the fills flag is shown with the fills the trade figures cover.
  await expect(badge(page, "short_record")).toHaveCount(0);
  await expect(badge(page, "fills_start_mid_position")).toBeVisible();
  await expect(badge(page, "fills_capped")).toHaveCount(0);
  // One step had no money at work once its withdrawals were counted (ADR 0026).
  await expect(badge(page, "steps_skipped_low_capital")).toBeVisible();
  // Its $13,202 of PnL is more than 20% of the first reading's value, and so
  // is the PnL from before that reading (ADR 0037).
  await expect(badge(page, "pnl_in_skipped_steps")).toBeVisible();
  await expect(badge(page, "pnl_before_record")).toBeVisible();
  await expect(badge(page, "flows_estimated")).toHaveCount(0);
  await expect(page.getByTestId("fills-coverage")).toHaveText(
    "Trade-level figures cover 728 fills, from 17 Aug 2026 to 18 Dec 2026.",
  );

  // The ⓘ popover opens from the keyboard and shows the plan's text.
  const info = figure(page, "return").getByRole("button", { name: "What is Return?" });
  await info.focus();
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("dialog").getByText("What $100 following this account would be worth now"),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);

  // Chart: one line through the actual readings, with shaded drawdown periods.
  const chart = page.getByTestId("account-value-chart");
  await expect(chart.locator(".recharts-line-curve")).toHaveCount(1);
  expect(await chart.locator(".recharts-reference-area").count()).toBeGreaterThan(0);
  await expect(page.getByTestId("chart-shading-note")).toContainText("Shaded");

  // The same data as a text table: one row per reading.
  await page.getByText("Chart data as a table (102 readings)").click();
  await expect(page.getByTestId("chart-table").locator("tbody tr")).toHaveCount(102);

  // Event timeline (ADR 0023): what the ledger holds, totals by kind, latest first.
  await expect(page.getByTestId("timeline-coverage")).toHaveText(
    "31 ledger events, from 17 Aug 2026 to 16 Dec 2026.",
  );
  const totals = page.getByTestId("timeline-totals");
  await expect(totals.locator('[data-kind="deposit"]')).toContainText("$227,997.89");
  await expect(totals.locator('[data-kind="deposit"]')).toContainText("10 event(s)");
  await expect(totals.locator('[data-kind="withdrawal"]')).toContainText("$29,999.00");
  // A kind whose events carry no dollar amount has no total: n/a, never $0.
  await expect(totals.locator('[data-kind="other"]')).toContainText("n/a");
  await expect(totals.locator('[data-kind="liquidation"]')).toHaveCount(0);
  const events = page.getByTestId("timeline-table").locator("tbody tr");
  await expect(events).toHaveCount(31);
  await expect(events.first()).toContainText("16 Dec 2026, 19:01 UTC");
  await expect(events.first()).toContainText("Transfer in");
  await expect(events.first()).toContainText("$49,999.56");

  await expect(page.getByTestId("btc-comparison")).toContainText("−27.3%");
  await expect(page.getByRole("button", { name: "Copy link" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Post on X" })).toBeVisible();

  await expectHashesAgree(page, "account-active");
  done();
});

test("a good vault: name, leader and description above the figures; a loss", async ({ page }) => {
  const done = watchForBreakage(page);
  const { address } = fixture("vault-small");
  await page.goto(`/a/${address}`);
  await expectPageIntact(page);

  await expect(page.getByTestId("verdict")).toContainText("Lost 56.8% after fees since July 2026");
  const vault = page.getByTestId("vault");
  await expect(vault).toContainText("korea wins again");
  await expect(vault).toContainText("0xd4ed6f78ee9540aa95a41939cf346830165bb75b");
  await expect(vault).toContainText("ai, crypto, and macro winners losers");
  // The follower count: listed addresses holding a share, without the leader (ADR 0032).
  await expect(page.getByTestId("vault-followers")).toHaveText("Followers: 10");
  // The vault block comes before the figures.
  expect(
    await vault.evaluate(
      (node) =>
        (node.compareDocumentPosition(document.querySelector("[data-figure]")!) &
          Node.DOCUMENT_POSITION_FOLLOWING) !==
        0,
    ),
  ).toBe(true);

  await expect(figure(page, "return")).toContainText("−56.8%");
  await expect(figure(page, "profitUsd")).toContainText("−$101,933.23");
  // One figure is null on this report: it says n/a and why.
  await expect(figure(page, "luckCheck")).toContainText("n/a");
  await expect(figure(page, "luckCheck")).toContainText("closed PnL is not positive");
  await expect(badge(page, "no_positive_closed_pnl")).toBeVisible();
  await expect(badge(page, "short_record")).toHaveCount(0);

  await expectHashesAgree(page, "vault-small");
  done();
});

test("a short record: the badge, the reason, and figures still shown", async ({ page }) => {
  const done = watchForBreakage(page);
  const { address } = fixture("vault-hlp");
  await page.goto(`/a/${address}`);
  await expectPageIntact(page);

  await expect(badge(page, "short_record")).toHaveText("Short record");
  await expect(page.getByTestId("badges")).toContainText("fewer than 20 closing fills");
  await expect(page.getByTestId("verdict")).toContainText("Short record:");
  await expect(page.getByTestId("vault")).toContainText("Hyperliquidity Provider (HLP)");
  // A full list is a lower bound, and says so.
  await expect(page.getByTestId("vault-followers")).toContainText("Followers: 99+");
  await expect(page.getByTestId("vault-followers")).toContainText("at most 100 holders");

  await expect(figure(page, "return")).toContainText("+247.1%");
  // The ledger read for this vault ends in 2023, so later deposits are dated by estimate.
  await expect(badge(page, "flows_estimated")).toBeVisible();
  await expect(page.getByTestId("badges")).toContainText("taken to have moved halfway through");
  await expect(figure(page, "winRate")).toContainText("n/a");
  await expect(figure(page, "winRate")).toContainText("no closing fills");
  await expect(page.getByTestId("fills-coverage")).toHaveText(
    "Hyperliquid returns no fills for this address.",
  );

  // A vault's ledger is its followers' money, and this one runs past the event budget.
  await expect(page.getByTestId("timeline-coverage")).toHaveText(
    "10,821 ledger events, from 4 May 2023 to 20 Dec 2026. This address has more events than an audit reads. These are its earliest and its latest: the events between 4 Sept 2023 and 13 Dec 2026 were not read. The list shows the latest 50. Older events are not shown. The totals cover all 10,821.",
  );
  await expect(
    page.getByTestId("timeline-totals").locator('[data-kind="follower_deposit"]'),
  ).toBeVisible();
  await expect(page.getByTestId("timeline-table").locator("tbody tr")).toHaveCount(50);

  await expectHashesAgree(page, "vault-hlp");
  done();
});

test("a record that lost nearly everything is computed, not floored", async ({ page }) => {
  // Before ADR 0026 a deposit inside one step made this record not computable.
  const done = watchForBreakage(page);
  const { address } = fixture("account-perp-only");
  await page.goto(`/a/${address}`);
  await expectPageIntact(page);

  await expect(badge(page, "not_computable")).toHaveCount(0);
  await expect(badge(page, "step_floored")).toHaveCount(0);
  await expect(figure(page, "return")).toContainText("−90.0%");
  await expect(figure(page, "worstDrop")).toContainText("99.7%");
  // Dollar profit and percentage return can disagree in sign: most was lost while the account was small.
  await expect(figure(page, "profitUsd")).toContainText("$30,731.51");
  await expect(figure(page, "recordLength")).toContainText("283 days");
  await expect(page.getByTestId("btc-comparison")).toContainText("−32.7%");

  await expectHashesAgree(page, "account-perp-only");
  done();
});

test.describe("without client JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("a report can be read: verdict, figures, table, hash and a working download link", async ({
    page,
  }) => {
    const { address } = fixture("account-active");
    await page.goto(`/a/${address}`);
    await expect(page.getByTestId("verdict")).toContainText("Lost 20.6% after fees");
    // Open question 22: said under the verdict, not in it.
    await expect(page.getByTestId("open-positions-note")).toHaveText(
      "Open positions are valued at current prices, so these figures include gains and losses that are not yet realised.",
    );
    await expect(figure(page, "return")).toContainText("−20.6%");
    await expect(page.getByTestId("report-sha256")).toHaveText(
      goldenHashes["account-active"]!.reportSha256,
    );
    // The ⓘ text is a native disclosure, and the chart data is a table.
    await figure(page, "return").locator("summary").click();
    await expect(
      figure(page, "return").getByText("What $100 following this account would be worth now"),
    ).toBeVisible();
    await page.getByText("Chart data as a table (102 readings)").click();
    await expect(page.getByTestId("chart-table").locator("tbody tr")).toHaveCount(102);
    await expect(page.getByRole("link", { name: "Download the report (JSON)" })).toHaveAttribute(
      "href",
      `/api/audit?address=${address}`,
    );
  });

  test("the search form still works", async ({ page }) => {
    const { address } = fixture("vault-small");
    await page.goto("/");
    await page
      .getByLabel("Paste a Hyperliquid address or vault")
      .fill(address.toUpperCase().replace("0X", "0x"));
    await page.getByRole("button", { name: "Audit" }).click();
    await expect(page).toHaveURL(`/a/${address}`);
    await expect(page.getByTestId("verdict")).toBeVisible();

    await page.goto("/");
    await page.getByLabel("Paste a Hyperliquid address or vault").fill("not-an-address");
    await page.getByRole("button", { name: "Audit" }).click();
    // Without JavaScript there is no inline message: the audit page says it instead.
    await expect(page.getByTestId("audit-error")).toHaveAttribute(
      "data-error-code",
      "invalid_address",
    );
  });
});
