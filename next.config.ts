import type { NextConfig } from "next";

/**
 * Security headers (spec 07.6). The policy has no nonce, because a nonce
 * forces every page to render per request and the home, method and
 * leaderboard pages are static (spec 05.1). Next's own inline scripts and
 * the chart's inline styles therefore need 'unsafe-inline'.
 */
const isDev = process.env.NODE_ENV === "development";
const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' blob: data:",
  "font-src 'self'",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const SNAPSHOT_FILES = [
  "data/snapshots/current.json",
  "data/snapshots/*/leaderboard.json",
  "data/snapshots/*/reports/*.json",
];

const nextConfig: NextConfig = {
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "Content-Security-Policy", value: contentSecurityPolicy },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "DENY" },
        ],
      },
    ];
  },
  // The latest daily copy is read at run time: by the audit routes when a
  // live fetch fails (ADR 0024), and by the pages that show the leaderboard
  // for an address whose turn has not come (ADR 0025). Those files ship
  // with their functions.
  outputFileTracingIncludes: {
    "/a/**": SNAPSHOT_FILES,
    "/api/audit": SNAPSHOT_FILES,
    "/": SNAPSHOT_FILES,
    "/leaderboard": SNAPSHOT_FILES,
  },
  // Building the leaderboard pages may audit an address or two against
  // Hyperliquid, paced by its rate limit (ADR 0025). The default is 60 seconds.
  staticPageGenerationTimeout: 600,
  // The raw inputs are for reproducing the snapshot from the repo. No route
  // reads them, and they are megabytes per address, so they stay out.
  outputFileTracingExcludes: {
    "/**": ["data/snapshots/*/inputs/**"],
  },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
