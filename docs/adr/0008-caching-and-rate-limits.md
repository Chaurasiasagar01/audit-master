# ADR 0008: No database; cache in the platform, freeze the leaderboard in the repo

- Status: Accepted
- Changed by [ADR 0025](0025-live-leaderboard.md) on 2026-12-20: the leaderboard is no longer built from a frozen file; it is live, and a dated copy is saved each day.
- Date: 2026-12-20
- Source: plan (cache every response: 10 minutes for live audits, permanently for the frozen snapshot; back off on 429s; leaderboard served from the frozen snapshot).

## Context

Hyperliquid publishes no rate limits for the info endpoint. Launch traffic will concentrate on the leaderboard and on the audit pages it links to. Vercel functions have no durable disk, so the plan's "disk cache" cannot back the live route.

## Decision

- **Leaderboard and home** are static pages built from the frozen snapshot committed to the repo. They never call Hyperliquid.
- **Live audits** cache the finished report per address for 10 minutes in the platform's server-side data cache, and the API response is cacheable at the CDN for the same time.
- **BTC candles** are one cached response shared by all audits.
- **The snapshot script** uses a disk cache and keeps the raw responses with the snapshot.
- Both callers pass a cache into the same fetch layer ([ADR 0002](0002-one-engine-two-outputs.md)); the fetch layer retries 429s with backoff and then fails with a rate-limit error the page can show.
- No database in v1.

## Alternatives considered

- **A key-value store (for example Redis) for caching and per-visitor rate limits.** Would allow precise limits, but is the first piece of state and the first secret in the stack. Deferred to the answer on open question 5.
- **Serve audit pages for leaderboard addresses from the frozen snapshot.** Removes launch load entirely for those pages but shows stale figures on a page that presents itself as an audit. Left as open question 8.

## Consequences

- The site keeps serving the leaderboard if Hyperliquid is down or throttling.
- A fresh address costs a bounded number of upstream calls once per 10 minutes, however many people view it.
- Many distinct addresses requested at once are not throttled by anything in this design. That gap is open question 5.
- Refreshing the leaderboard is a pull request, which is slow by design and leaves a public history.
