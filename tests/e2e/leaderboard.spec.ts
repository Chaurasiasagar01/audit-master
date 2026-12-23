import { expect, test } from "@playwright/test";
import {
  expectPageIntact,
  fixture,
  fixtureSnapshot,
  recordedAt,
  SAVED_COPY_FIRST,
  sha256,
  watchForBreakage,
} from "./helpers";

/**
 * The leaderboard, computed by the site from the recorded fixtures
 * (spec 05.4, 06.4, 06.7, ADR 0025). `pnpm build:e2e` also saves a dated copy
 * of the same six addresses, whose rows are what the live board must show.
 * Three of the six recorded records are ranked, two are short, and one has
 * too much profit outside its return to be ranked (ADR 0037).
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
    ["account-long-record", 1, null],
    ["vault-small", 2, null],
    ["account-perp-only", 3, null],
    ["vault-young", null, "short_record"],
    // +$13,202 of PnL in a skipped step (ADR 0037).
    ["account-active", null, "pnl_outside_return"],
    ["vault-hlp", null, "short_record"],
  ]);
  expect(listed).toBe(6);
});

test("leaderboard: ranked rows, then unranked rows with their reasons, in the ranking order", async ({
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
    "Kind",
    "AI claim",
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
    pnl_outside_return: "Return leaves out a large profit or loss",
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
  await expect(first.locator('[data-column="return"]')).toHaveText("−39.0%");
  await expect(first.locator('[data-column="worstDrop"]')).toHaveText("62.9%");
  await expect(first.locator('[data-column="riskAdjustedReturn"]')).toHaveText("−0.62");
  await expect(first.locator('[data-column="vsBtc"]')).toHaveText("+12.0 points");
  await expect(first.locator('[data-column="recordDays"]')).toHaveText("745 days");
  await expect(first.locator('[data-column="address"]')).toHaveText("0xc965…c698");
  // The row's own "data up to", to set beside its audit page's (feedback of 2026-12-23).
  await expect(first.locator('[data-column="asOf"]')).toHaveText(
    /^Data up to \d{1,2} \w{3} \d{4}, \d{2}:\d{2} UTC$/,
  );
  // No countdown where the site does not audit the list itself.
  await expect(page.getByTestId("board-next-update")).toHaveCount(0);
  // On a phone the table scrolls sideways inside its panel; the page does not.
  await page.setViewportSize({ width: 390, height: 800 });
  const scroll = page.getByTestId("leaderboard-scroll");
  expect(await scroll.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
  await page.setViewportSize({ width: 1280, height: 800 });
  // On a laptop every column fits: nothing is cut off at the right edge.
  const [content, box] = await scroll.evaluate((el) => [el.scrollWidth, el.clientWidth]);
  expect(content).toBeLessThanOrEqual(box!);
  await expect(first.locator('[data-column="kind"]')).toHaveText("Account");

  // The row unranked by ADR 0037 keeps its figures.
  const outside = page.locator('[data-unranked-reason="pnl_outside_return"]');
  await expect(outside).toHaveCount(1);
  await expect(outside.locator('[data-column="return"]')).toHaveText("−20.6%");
  await expect(outside.locator('[data-column="address"]')).toHaveText("0xb865…8980");

  // No fixture entry has a sourced claim, so no AI-agent label appears anywhere.
  await expect(page.getByTestId("ai-claim-source")).toHaveCount(0);
  await expect(page.getByTestId("claim-count")).toContainText("0 of the 6");
  done();
});

test("the page says when the board was updated, and how old its oldest figures are", async ({
  page,
}) => {
  await page.goto("/leaderboard");
  // Fixture mode fixes the clock to the recording time, so both times are that moment.
  const updated = page.getByTestId("board-updated");
  await expect(updated).toHaveAttribute("data-updated-at", String(recordedAt));
  await expect(updated).toHaveAttribute("datetime", new Date(recordedAt).toISOString());
  // Once the page is interactive it counts from now: "Updated X ... ago".
  await expect(updated).toHaveText(/^Updated .+ ago$/);
  await expect(updated).toHaveAttribute("title", /UTC$/);
  await expect(page.getByTestId("board-oldest")).toHaveAttribute(
    "data-oldest-at",
    String(recordedAt),
  );
  await expect(page.getByTestId("board-freshness")).toContainText("about every 3 hours");
  // Every listed fixture could be read, so none is named as unavailable.
  await expect(page.getByTestId("board-unavailable")).toHaveCount(0);
});

test("the leaderboard links to the daily copies, which list the saved copy and its hash", async ({
  page,
}) => {
  await page.goto("/leaderboard");
  await page
    .getByRole("link", { name: "Daily copies of this leaderboard, and how to check them" })
    .click();
  await expect(page).toHaveURL("/method#daily-copies");
  const copy = page.locator("#daily-copies").getByTestId("daily-copy");
  await expect(copy).toHaveCount(1);
  await expect(copy).toHaveAttribute("data-date", current.date);
  await expect(copy.getByTestId("snapshot-hash")).toHaveText(sha256(bytes));
  await expect(copy.getByTestId("snapshot-hash")).toHaveText(current.leaderboardSha256);
});

test.describe("without client JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("the board and the time it was updated are in the HTML that arrives", async ({ page }) => {
    await page.goto("/leaderboard");
    await expect(page.getByTestId("leaderboard-row")).toHaveCount(rows.length);
    await expect(page.getByTestId("board-updated")).toHaveText(/^Updated \d+ \w+ \d{4}, .+ UTC$/);
  });
});

// One row's audit page shows its saved copy first, once (ADR 0040): savedCopyFirst.spec.ts opens it.
for (const row of rows.filter((each) => each.address !== fixture(SAVED_COPY_FIRST).address)) {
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
