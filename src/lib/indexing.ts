import type { MetadataRoute } from "next";

/**
 * What search engines may index (ADR 0031, open question 11).
 *
 * The home page, the leaderboard, the method page, and the audit pages of
 * the addresses on the leaderboard list. Nothing else: an audit page exists
 * for every address anyone types, and those are not pages we chose to publish.
 *
 * No I/O here, so the rules can be tested alone.
 */

/** The pages that are the same for everyone. */
export const STATIC_PATHS = ["/", "/leaderboard", "/method"] as const;

/** Never fetched by a crawler: the report as JSON, the form's redirect, the fault intake. */
export const DISALLOWED_PATHS = ["/api/", "/search"] as const;

/**
 * False on a deployment that is not the public site. Vercel sets
 * `VERCEL_ENV` to `preview` or `development` there; a preview of a pull
 * request must not compete with the site in search results.
 */
export function indexingAllowed(vercelEnv: string | undefined = process.env.VERCEL_ENV): boolean {
  return vercelEnv !== "preview" && vercelEnv !== "development";
}

/**
 * An audit page is indexable only for a listed address, and only when it
 * shows a report. An error state of a listed address ("Hyperliquid is busy")
 * is not something to keep in an index.
 */
export function auditPageIndexable(page: {
  listed: boolean;
  hasReport: boolean;
  allowed: boolean;
}): boolean {
  return page.allowed && page.listed && page.hasReport;
}

/** The path every form of an address's audit page points to: the address in lower case. */
export function auditPagePath(address: string): string {
  return `/a/${address.toLowerCase()}`;
}

export function robotsFile(origin: string, allowed: boolean): MetadataRoute.Robots {
  if (!allowed) return { rules: { userAgent: "*", disallow: "/" } };
  return {
    rules: { userAgent: "*", allow: "/", disallow: [...DISALLOWED_PATHS] },
    sitemap: `${origin}/sitemap.xml`,
  };
}

/** Every indexable page, and no other. No dates: the pages do not carry one that means anything here. */
export function sitemapFile(
  origin: string,
  listedAddresses: readonly string[],
  allowed: boolean,
): MetadataRoute.Sitemap {
  if (!allowed) return [];
  return [
    ...STATIC_PATHS.map((path) => ({ url: `${origin}${path === "/" ? "" : path}` })),
    ...listedAddresses.map((address) => ({ url: `${origin}${auditPagePath(address)}` })),
  ];
}
