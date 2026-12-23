import { defineConfig, devices } from "@playwright/test";

const PORT = 3100;
/** The recorded fixture "account-long-record". No other test audits it live. */
const FROZEN_FALLBACK_ADDRESS = "0xc965e4fc96e905be274d371a8e502b4dd1a6c698";
/** The recorded fixture "vault-young". No other test opens its audit. tests/e2e/helpers.ts names the same one. */
const SAVED_COPY_FIRST_ADDRESS = "0x5580ac4fc2d0b5e1792edf0b3ede4f97edca57b1";
/** The one visitor the per-visitor limit applies to (ADR 0028). tests/e2e/helpers.ts names the same one. */
const LIMITED_VISITOR = "203.0.113.9";

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    trace: "on-first-retry",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    // Run next directly: Playwright cannot stop the server when pnpm sits in between.
    command: `node node_modules/next/dist/bin/next start --port ${PORT}`,
    url: `http://127.0.0.1:${PORT}`,
    // Tests never call the live API: the server replays the recorded fixtures
    // (src/hyperliquid/fixtureMode.ts). Never reuse a server that might not be in that mode.
    env: {
      AUDIT_FIXTURES_DIR: "tests/fixtures",
      // One listed address whose live fetch fails, for the frozen-report
      // fallback (ADR 0024). tests/e2e/helpers.ts names the same address.
      AUDIT_FIXTURES_FAIL: `${FROZEN_FALLBACK_ADDRESS}=upstream_error`,
      // The limit on new audits is off for the tests, except for this visitor.
      AUDIT_FIXTURES_LIMIT_VISITOR: LIMITED_VISITOR,
      // The saved copy first (ADR 0040) is off for the tests, except for this address.
      AUDIT_FIXTURES_SAVED_COPY_FIRST: SAVED_COPY_FIRST_ADDRESS,
    },
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
