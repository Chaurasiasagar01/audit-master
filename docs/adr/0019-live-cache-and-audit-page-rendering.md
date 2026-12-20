# ADR 0019: Live results are cached as values with `use cache: remote`; the audit page renders in one piece

- Status: Proposed (developer decisions made while building the web app on 2026-12-20; awaiting Sagar's yes)
- Date: 2026-12-20
- Source: [ADR 0008](0008-caching-and-rate-limits.md) and spec 05, applied to Next.js 16.5 with Cache Components. Not in the plan.

## Context

ADR 0008 asks for the finished report to be cached per address for 10 minutes in the platform's data cache, and for BTC candles to be one shared cached response. In Next.js 16.5 with `cacheComponents`, the platform cache is reached through the `use cache` directives, which memoise a function. It is not a get/set store, and an error thrown out of a cached function loses its class and code. Spec 05.7 also asks that a report be readable without client JavaScript, while a page that streams its content behind a fallback needs JavaScript to reveal it.

## Decision

1. **One cached function per address.** `cachedAudit(address)` in `src/app/_lib/audit.ts` runs `fetchInputs` and `buildReport` under `use cache: remote` and returns a plain value: the canonical report bytes with their hash, or an error code. The page and `/api/audit` both read it, so they show the same report.
2. **Lifetime.** `revalidate` 600 seconds, `expire` 601 (`LIVE_CACHE_LIFE`), so a result is not served stale after 10 minutes. `agent_wallet` and `no_history` results are cached the same way. A malformed address never reaches the cache.
3. **Transient errors are held for 60 seconds.** `rate_limited` and `upstream_error` use `TRANSIENT_ERROR_LIFE` (`revalidate` 60, `expire` 61), and `Retry-After` is 60 (`TRANSIENT_ERROR_SECONDS`), matching "Try again in a minute". First built on Next's `seconds` profile, which revalidates after 1 second, so reloads a second apart each ran a full audit against a struggling upstream.
4. **The live `ResponseCache`** (`src/hyperliquid/platformCache.ts`) answers the BTC candle request read-through from one shared `use cache: remote` entry, validated before it is kept. Every other request belongs to one address and is covered by item 1, so it is not stored a second time. The file sits beside `cache.ts` so scripts and unit tests do not load `next/cache`.
5. **The audit page blocks.** `/a/[address]` exports `instant = false` and awaits the audit without a `<Suspense>` fallback, so the HTML that arrives is the whole report. The chart, the ⓘ popovers (a native `<details>` until the page is interactive) and the share buttons are enhancements.
6. **The download is the page's own bytes.** With JavaScript, the download button saves the exact report the page was rendered from, so its SHA-256 is the hash on the page even if the cache has moved on. Without JavaScript it links to `/api/audit`, whose response carries its own hash.
7. **An unexpected failure** (not one of the five codes of spec 05.6) is a `500` with code `internal_error` on the API route and the app's error page on `/a/<address>`.
8. **Test mode.** When `AUDIT_FIXTURES_DIR` names the fixtures directory, the server answers every Hyperliquid request from the recordings with the clock fixed to `manifest.recordedAt` (`src/hyperliquid/fixtureMode.ts`). Two reserved addresses force `rate_limited` and `upstream_error`. The variable must never be set in a deployment. A production deployment refuses to start an audit with it set.
9. **A live audit has a deadline.** The client made for one audit refuses to start a request 45 seconds after it was created (`AUDIT_DEADLINE_MS`) and fails with `upstream_error`, reason `deadline`. `/a/[address]`, its share image and `/api/audit` export `maxDuration = 60`, so our JSON error arrives before the host's timeout. Scripts set no deadline.

## Alternatives considered

- **Throw errors from the cached function.** They arrive as a generic error with no code, so the page could not tell a rate limit from a missing account.
- **A key-value store behind `ResponseCache`** (for example the host's runtime cache API). A new dependency for one shared response.
- **Stream the audit behind a skeleton.** Faster first paint, but the report is hidden without JavaScript on the first visit to an address.
- **A nonce-based content security policy.** It forces every page to render per request; the home, method and leaderboard pages are static. The policy in `next.config.ts` therefore allows inline scripts and styles from the app itself.

## Consequences

- A first visit to an address waits for the whole audit before any HTML arrives. For a busy account at full page budget that is several seconds; there is no loading state.
- A rate-limited address keeps showing the rate-limit message for up to a minute after Hyperliquid recovers.
- Durable caching across server instances depends on the host providing a remote cache handler; on a single Node server the entries are in memory.
- Superseded by [ADR 0020](0020-ledger-not-in-inputs-hash.md), which takes the ledger out of `inputsHash`: fixture mode no longer reads the ledger recordings. As first written: fixture mode read them, because `inputsHash` covered the ledger and the committed golden hashes were built with it. The live path does not fetch the ledger, so a live report of the same account has a different `inputsHash` (open question 27).
