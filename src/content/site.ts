/**
 * Site-wide strings. ADR 0011: the brand is one configuration value, so a
 * rename is a one-line edit. It is not part of the report JSON.
 */
export const BRAND = "Quartermaster | Agent Audit";

/** The two halves of the brand, for the places that set them apart visually. */
const [org = BRAND, product = ""] = BRAND.split(" | ");
export const BRAND_PARTS = { org, product } as const;

/** Spec 01, guardrail 6: this line appears on every page. [Plan] */
export const DISCLAIMER = "Not financial advice, past data only.";

/**
 * The site's public address: the one piece of configuration besides the
 * brand (spec 07.6). Link previews need absolute URLs, so it is the base of
 * the page metadata. The domain is not decided (open question 15):
 *
 *   NEXT_PUBLIC_SITE_URL=https://<domain>   MUST be set for a deployment.
 *
 * Without it the site says it lives on localhost, which is right for
 * development and tests and makes every link preview fail in production.
 */
export const DEFAULT_SITE_URL = "http://localhost:3000";

export function siteUrl(value: string | undefined = process.env.NEXT_PUBLIC_SITE_URL): URL {
  if (value === undefined || value.trim() === "") return new URL(DEFAULT_SITE_URL);
  const url = new URL(value.trim());
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    throw new Error(`NEXT_PUBLIC_SITE_URL must be an http(s) URL, got "${value}".`);
  }
  return new URL(url.origin);
}
