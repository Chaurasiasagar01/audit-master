import { expect, test } from "@playwright/test";
import { expectPageIntact, fixture, fixtureSnapshot, watchForBreakage } from "./helpers";

const LABEL = "Paste a Hyperliquid address or vault";

test("home: the brand, one search box, the top of the leaderboard and the disclaimer", async ({
  page,
}) => {
  const done = watchForBreakage(page);
  await page.goto("/");
  await expectPageIntact(page);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Agent Audit");
  await expect(page.getByRole("textbox")).toHaveCount(1);
  await expect(page.getByLabel(LABEL)).toBeVisible();

  // The top rows of the live leaderboard, in its order (spec 05.2: top 10).
  const { rows, listed } = fixtureSnapshot();
  const top = rows.slice(0, 10);
  const section = page.getByTestId("home-leaderboard");
  await expect(section.getByRole("heading", { level: 2 })).toHaveText("Leaderboard");
  const shown = section.getByTestId("leaderboard-row");
  await expect(shown).toHaveCount(top.length);
  for (const [i, row] of top.entries()) {
    await expect(shown.nth(i)).toHaveAttribute("data-address", row.address);
    await expect(shown.nth(i)).toHaveAttribute(
      "data-rank",
      row.rank === null ? "" : String(row.rank),
    );
    await expect(shown.nth(i).getByRole("link", { name: row.name })).toHaveAttribute(
      "href",
      `/a/${row.address}`,
    );
  }
  await expect(section).toContainText(`The first ${top.length} of ${listed} rows`);
  await expect(section.getByTestId("board-updated")).toHaveText(/^Updated .+ ago$/);
  done();

  // And a link to the full list.
  await section.getByRole("link", { name: "See the full leaderboard" }).click();
  await expect(page).toHaveURL("/leaderboard");
  // Visible rows only: after a client-side navigation Next keeps the previous page hidden in the DOM.
  await expect(page.getByTestId("leaderboard-row").filter({ visible: true })).toHaveCount(
    rows.length,
  );
});

test("a valid address goes to its audit page, lower-cased", async ({ page }) => {
  const { address } = fixture("account-active");
  await page.goto("/");
  await page.getByLabel(LABEL).fill(`  0x${address.slice(2).toUpperCase()} `);
  await page.getByLabel(LABEL).press("Enter");
  await expect(page).toHaveURL(`/a/${address}`);
  await expect(page.getByTestId("verdict")).toBeVisible();
});

test("a malformed address shows an inline message and does not navigate", async ({ page }) => {
  const done = watchForBreakage(page);
  await page.goto("/");
  for (const input of ["garbage", "", "0x123", "0xb8658b787e988494de815fec7f575cca79ab898"]) {
    await page.getByLabel(LABEL).fill(input);
    await page.getByRole("button", { name: "Audit" }).click();
    await expect(page.getByTestId("search-error")).toHaveText(
      "That doesn't look like a Hyperliquid address.",
    );
    await expect(page).toHaveURL("/");
  }
  // Typing again clears the message.
  await page.getByLabel(LABEL).fill("0x");
  await expect(page.getByTestId("search-error")).toHaveCount(0);
  await expectPageIntact(page);
  done();
});
