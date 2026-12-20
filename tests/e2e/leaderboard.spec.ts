import { expect, test } from "@playwright/test";
import { expectPageIntact, fixture, fixtureSnapshot, sha256, watchForBreakage } from "./helpers";

/**
 * The leaderboard, against the snapshot built from the recorded fixtures
 * (spec 05.4, 06.4, 06.7). Two of the six recorded records can be ranked;
 * three are floored and one is short, which exercises the unranked paths.
 */
const { current, bytes, rows, listed } = fixtureSnapshot();

test("the fixture snapshot is the expected one", () => {
  const label = (address: string) =>
    [
      "account-active",
      "vault-small",
      "vault-young",
      "account-perp-only",
      "account-long-record",
      "vault-hlp",
    ].find((name) => fixture(name).address === address);
  expect(rows.map((row) => [label(row.address), row.rank, row.unrankedReason])).toEqual([
    ["account-active", 1, null],
    ["vault-small", 2, null],
    ["vault-young", null, "not_computable"],
    ["account-perp-only", null, "not_computable"],
    ["account-long-record", null, "not_computable"],
    ["vault-hlp", null, "short_record"],
  ]);
  expect(listed).toBe(6);
});

test("leaderboard: ranked rows, then unranked rows with their reasons, in the frozen order", async ({
  page,
}) => {
  const done = watchForBreakage(page);
  await page.goto("/leaderboard");
  await expectPageIntact(page);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Leaderboard");

  // The columns of spec 05.4.
  await expect(page.getByTestId("leaderboard-table").locator("thead th")).toHaveText([
    "Rank",
    "Name",
    "Address",
    "Kind",
    "AI-agent claim",
    "Return",
    "Worst drop",
    "Risk-adjusted return",
    "vs holding BTC",
    "Record length",
  ]);

  const shown = page.getByTestId("leaderboard-row");
  await expect(shown).toHaveCount(rows.length);
  const REASONS: Record<string, string> = {
    not_computable: "Return figures not computable",
    short_record: "Short record",
    zero_worst_drop: "No risk-adjusted return",
  };
  for (const [i, row] of rows.entries()) {
    const line = shown.nth(i);
    await expect(line).toHaveAttribute("data-address", row.address);
    await expect(line).toHaveAttribute("data-unranked-reason", row.unrankedReason ?? "");
    const rank = line.locator('[data-column="rank"]');
    if (row.rank !== null) {
      await expect(rank).toHaveText(String(row.rank));
    } else {
      await expect(rank).toContainText("Unranked");
      await expect(rank).toContainText(REASONS[row.unrankedReason!]!);
    }
    await expect(line.getByRole("link", { name: row.name })).toHaveAttribute(
      "href",
      `/a/${row.address}`,
    );
    // A null figure is "n/a", never a blank.
    await expect(line.locator('[data-column="return"]')).toHaveText(
      row.return === null ? "n/a" : /^[+−]?[\d,.]+%$/,
    );
    for (const cell of await line.locator("td, th").allInnerTexts()) {
      expect(cell.trim()).not.toBe("");
    }
  }

  // Ranked rows come first, numbered from 1; unranked rows follow in address order.
  const ranked = rows.filter((row) => row.rank !== null);
  const unranked = rows.filter((row) => row.rank === null);
  await expect(page.getByTestId("ranked-rows").getByTestId("leaderboard-row")).toHaveCount(
    ranked.length,
  );
  await expect(page.getByTestId("unranked-rows").getByTestId("leaderboard-row")).toHaveCount(
    unranked.length,
  );
  expect(ranked.map((row) => row.rank)).toEqual(ranked.map((_, i) => i + 1));
  expect(rows.slice(0, ranked.length)).toEqual(ranked);
  expect(unranked.map((row) => row.address)).toEqual(unranked.map((row) => row.address).sort());

  // The figures of the top row, as the audit page prints them.
  const first = shown.first();
  await expect(first.locator('[data-column="return"]')).toHaveText("+148.1%");
  await expect(first.locator('[data-column="worstDrop"]')).toHaveText("79.0%");
  await expect(first.locator('[data-column="riskAdjustedReturn"]')).toHaveText("1.87");
  await expect(first.locator('[data-column="vsBtc"]')).toHaveText("+175.3 points");
  await expect(first.locator('[data-column="recordDays"]')).toHaveText("122 days");
  await expect(first.locator('[data-column="address"]')).toHaveText("0xb865…8980");
  await expect(first.locator('[data-column="kind"]')).toHaveText("Account");

  // No fixture entry has a sourced claim, so no AI-agent label appears anywhere.
  await expect(page.getByTestId("ai-claim-source")).toHaveCount(0);
  await expect(page.getByTestId("claim-count")).toContainText("0 of the 6");
  done();
});

test("the snapshot date and hash on the page are the committed file's", async ({ page }) => {
  await page.goto("/leaderboard");
  const shown = (await page.getByTestId("snapshot-hash").innerText()).trim();
  expect(shown).toBe(sha256(bytes));
  expect(shown).toBe(current.leaderboardSha256);
  await expect(page.getByTestId("snapshot-date")).toHaveAttribute("data-date", current.date);
  await expect(page.getByTestId("snapshot-date")).toContainText("20 Dec 2026");

  // The method page shows the same value, and the leaderboard links to it.
  await page.getByRole("link", { name: "How to check this hash" }).click();
  await expect(page).toHaveURL("/method#verify-snapshot");
  await expect(page.locator("#verify-snapshot").getByTestId("snapshot-hash")).toHaveText(shown);
});

for (const row of rows) {
  test(`row ${row.name} opens its audit page, with the row's report hash`, async ({ page }) => {
    const done = watchForBreakage(page);
    await page.goto("/leaderboard");
    await page
      .locator(`[data-testid="leaderboard-row"][data-address="${row.address}"]`)
      .getByRole("link", { name: row.name })
      .click();
    await expect(page).toHaveURL(`/a/${row.address}`);
    await expectPageIntact(page);
    await expect(page.getByTestId("verdict")).toBeVisible();
    await expect(page.getByTestId("subject-address")).toHaveText(row.address);
    // Same engine, same inputs: the frozen row and the live audit share one hash.
    // (One row's live fetch is made to fail; its page is the frozen report itself: fallback.spec.ts.)
    await expect(page.getByTestId("report-sha256")).toHaveText(row.reportSha256);
    // Listed without a sourced claim: the audit page shows no AI-agent label.
    await expect(page.getByTestId("ai-claim")).toHaveCount(0);
    done();
  });
}

test("the header links to the leaderboard from every page", async ({ page }) => {
  for (const path of ["/", "/method", `/a/${fixture("account-active").address}`]) {
    await page.goto(path);
    await page.getByRole("banner").getByRole("link", { name: "Leaderboard" }).click();
    await expect(page).toHaveURL("/leaderboard");
  }
});
