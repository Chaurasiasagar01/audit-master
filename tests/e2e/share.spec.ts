import { expect, test } from "@playwright/test";
import { fixture, FORCED, pngSize } from "./helpers";

/**
 * The share image (spec 05.1, 05.3) and the link-preview metadata of the
 * audit page. The image's text is checked by tests/unit/web/shareImage.test.ts;
 * here: every state is a 1200 by 630 PNG, never an error response.
 */
const STATES = [
  {
    name: "a good account",
    path: fixture("account-active").address,
    cache: "public, s-maxage=600",
  },
  { name: "a vault", path: fixture("vault-small").address, cache: "public, s-maxage=600" },
  { name: "a short record", path: fixture("vault-hlp").address, cache: "public, s-maxage=600" },
  {
    name: "a record that lost nearly everything",
    path: fixture("account-perp-only").address,
    cache: "public, s-maxage=600",
  },
  { name: "an invalid address", path: "garbage", cache: "public, s-maxage=600" },
  { name: "an agent wallet", path: fixture("agent-wallet").address, cache: "public, s-maxage=600" },
  { name: "no history", path: fixture("never-used").address, cache: "public, s-maxage=600" },
  { name: "rate limited", path: FORCED.rate_limited, cache: "public, s-maxage=60" },
  { name: "an upstream error", path: FORCED.upstream_error, cache: "public, s-maxage=60" },
];

for (const { name, path, cache } of STATES) {
  test(`share image for ${name}: 200, image/png, 1200 by 630`, async ({ request }) => {
    const response = await request.get(`/a/${path}/opengraph-image`);
    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"]).toBe("image/png");
    expect(response.headers()["cache-control"]).toBe(cache);
    // The site-wide headers apply and do not break the image.
    expect(response.headers()["x-content-type-options"]).toBe("nosniff");
    expect(pngSize(await response.body())).toEqual({ width: 1200, height: 630 });
  });
}

test("other malformed addresses still get an image", async ({ request }) => {
  for (const path of ["0x123", "%3Cscript%3Ealert(1)%3C%2Fscript%3E", `0x${"a".repeat(400)}`]) {
    const response = await request.get(`/a/${path}/opengraph-image`);
    expect(response.status()).toBe(200);
    expect(pngSize(await response.body())).toEqual({ width: 1200, height: 630 });
  }
});

const meta = (property: string) => `meta[property="${property}"]`;
const named = (name: string) => `meta[name="${name}"]`;

test("audit page: og:image is an absolute URL that resolves to the share image", async ({
  page,
  baseURL,
}) => {
  const { address } = fixture("account-active");
  await page.goto(`/a/${address}`);
  const verdict = (await page.getByTestId("verdict").innerText()).trim();

  const image = await page.locator(meta("og:image")).getAttribute("content");
  expect(image).toBe(`${baseURL}/a/${address}/opengraph-image`);
  expect(new URL(image!).protocol).toMatch(/^https?:$/);
  await expect(page.locator(named("twitter:image"))).toHaveAttribute("content", image!);
  await expect(page.locator(named("twitter:card"))).toHaveAttribute(
    "content",
    "summary_large_image",
  );
  await expect(page.locator(meta("og:image:width"))).toHaveAttribute("content", "1200");
  await expect(page.locator(meta("og:image:height"))).toHaveAttribute("content", "630");
  await expect(page.locator(meta("og:image:type"))).toHaveAttribute("content", "image/png");

  // The URL in the metadata serves the same bytes as the route.
  const viaMetadata = await page.request.get(image!);
  expect(viaMetadata.status()).toBe(200);
  expect(viaMetadata.headers()["content-type"]).toBe("image/png");
  const direct = await page.request.get(`/a/${address}/opengraph-image`);
  expect((await viaMetadata.body()).equals(await direct.body())).toBe(true);
  expect(pngSize(await viaMetadata.body())).toEqual({ width: 1200, height: 630 });

  // Title and description; the description is the verdict, and so is the image's alt text.
  // A listed address is titled by its name on the list (ADR 0036).
  await expect(page).toHaveTitle("Recorded fixture account-active · Quartermaster | Agent Audit");
  await expect(page.locator(meta("og:title"))).toHaveAttribute(
    "content",
    "Recorded fixture account-active",
  );
  await expect(page.locator(meta("og:description"))).toHaveAttribute("content", verdict);
  await expect(page.locator(named("twitter:title"))).toHaveAttribute(
    "content",
    "Recorded fixture account-active",
  );
  await expect(page.locator(named("twitter:description"))).toHaveAttribute("content", verdict);
  await expect(page.locator(meta("og:site_name"))).toHaveAttribute(
    "content",
    "Quartermaster | Agent Audit",
  );
  const alt = await page.locator(meta("og:image:alt")).getAttribute("content");
  expect(alt).toBe(
    `Quartermaster | Agent Audit · 0xb865…8980 · ${verdict} · Not financial advice, past data only.`,
  );

  // A listed address showing a report is indexable (ADR 0031).
  await expect(page.locator(named("robots"))).toHaveAttribute("content", "index, follow");
});

test("an error page has preview metadata too, with the error sentence and no verdict", async ({
  page,
  baseURL,
}) => {
  // An address that is not listed keeps the shortened address as its title (ADR 0036).
  await page.goto(`/a/${fixture("never-used").address}`);
  await expect(page).toHaveTitle("Audit 0x0000…00ff · Quartermaster | Agent Audit");

  await page.goto("/a/garbage");
  await expect(page).toHaveTitle("Audit · Quartermaster | Agent Audit");
  const image = await page.locator(meta("og:image")).getAttribute("content");
  expect(image).toBe(`${baseURL}/a/garbage/opengraph-image`);
  await expect(page.locator(meta("og:description"))).toHaveAttribute(
    "content",
    "That doesn't look like a Hyperliquid address.",
  );
  await expect(page.locator(meta("og:image:alt"))).toHaveAttribute(
    "content",
    "Quartermaster | Agent Audit · That doesn't look like a Hyperliquid address. · Not financial advice, past data only.",
  );
  await expect(page.locator(named("robots"))).toHaveAttribute("content", /noindex/);
  expect((await page.request.get(image!)).status()).toBe(200);
});

test.describe("without client JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("the preview metadata is in the HTML that arrives", async ({ page, baseURL }) => {
    const { address } = fixture("vault-small");
    const response = await page.goto(`/a/${address}`);
    const html = await response!.text();
    expect(html).toContain(
      `<meta property="og:image" content="${baseURL}/a/${address}/opengraph-image"/>`,
    );
    expect(html).toContain('<meta name="twitter:card" content="summary_large_image"/>');
    await expect(page.getByTestId("verdict")).toBeVisible();
  });
});
