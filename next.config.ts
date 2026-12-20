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
  // The audit routes read the published snapshot at request time: the "AI
  // agent" claim of a listed address, and its frozen report when the live
  // fetch fails (ADR 0024). Those files ship with their functions.
  outputFileTracingIncludes: {
    "/a/**": SNAPSHOT_FILES,
    "/api/audit": SNAPSHOT_FILES,
  },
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
