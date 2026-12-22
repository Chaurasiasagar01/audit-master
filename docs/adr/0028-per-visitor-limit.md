# ADR 0028: Each visitor has an allowance of new audits, kept in the server process

- Status: Accepted (Priyansh, 2026-12-22: "Yes to everything else as built: … the visitor limit"). Built on Sagar's instruction of 2026-12-21, "build the per-visitor rate limiting", with the developer's rules and figures (5 at once, one a minute), which that yes confirms.
- Confirmed in part by Priyansh's handover for milestone 7 (2026-12-20): a limit that holds across server instances is "not for launch. Caching protects Hyperliquid; revisit if traffic grows." Keeping the count in the server process therefore stands for launch. The figures (5 at once, one a minute) are still the developer's.
- Date: 2026-12-21
- Source: open question 5. Adds to [ADR 0008](0008-caching-and-rate-limits.md) and [ADR 0027](0027-shared-weight-budget.md).

## Context

A live audit of an address that is not cached calls Hyperliquid up to 33 times. [ADR 0027](0027-shared-weight-budget.md) keeps a server process inside Hyperliquid's limit, but it treats all callers as one: a script asking for new addresses spends the whole allowance and everyone else is answered "busy".

Question 5 named two ways to limit a visitor: the host's firewall, or a key-value store. Both are Priyansh's to choose, and both need something outside the repo. This is the part that needs neither.

## Decision

1. **A visitor is an IP address**, as the host reports it: `x-real-ip`, then the first entry of `x-forwarded-for`. An IPv6 address counts by its /64. A request with no readable address shares one allowance with every other such request.
2. **Each visitor may start 5 new audits at once, and one more each minute** (`VISITOR_AUDITS_BURST`, `VISITOR_AUDIT_REFILL_SECONDS` in `src/lib/visitorLimit.ts`).
3. **Only an audit that runs is counted.** A report read back from the cache costs nothing: reloading, opening a shared link, the share image of a page just viewed. Whatever the audit finds, it counts, because Hyperliquid was called.
4. **A visitor with none left is refused before anything is looked up**, with one exception: an address this process has just answered, which is known to be cached.
5. **The refusal is a new state**, `too_many_audits`: HTTP 429 on the API route with `Retry-After` set to the seconds until the next audit is available (at most 60), `Cache-Control: no-store`; the same sentence on the page, with a link to try again; the share image carries the sentence and is not cached. It is never stored for the address, so the next visitor is unaffected.
6. **The audit page, the share image and the API route share one allowance** per visitor. A malformed address never counts.
7. **The leaderboard is not a visitor** and is not limited by this.
8. **The log line** is `{"event":"visitor_limited","address","retryAfterSeconds"}`. It does not carry the visitor's IP address; the host's request log has it.
9. **No frozen report stands in for a refusal** ([ADR 0024](0024-frozen-report-fallback.md) is unchanged).
10. **In fixture mode the limit is off**, except for the one visitor named in `AUDIT_FIXTURES_LIMIT_VISITOR`, so that Playwright can reach it.

## How it is built

- The check happens before the cached audit is called; the charge happens inside it, on the line that is only reached when the report is not cached. The visitor is handed in through shared state keyed by address, not as an argument, because an argument would become part of the cache key.
- State that every route must share is kept on `globalThis` (`src/app/_lib/processWide.ts`). **Measured on 2026-12-21:** Next bundles pages and route handlers apart, each with its own copy of module state, so a visitor refused by `/api/audit` was still served by `/a/<address>`. The same was true of the weight budget of ADR 0027, which is corrected here: it is now one per process, as that ADR says.
- The limiter reads a monotonic clock, not the date. Next refuses `Date.now()` while a page renders.

## Alternatives considered

- **The host's firewall** (a rate-limit rule on `/a/*` and `/api/audit`). It counts every request, cached or not, so the limit would have to be loose enough for someone reading the leaderboard, and it is configured in the host account, not in the repo. It can be added on top of this at any time.
- **A key-value store.** One count for all instances, which this does not give. It is the first piece of state and the first secret in the stack ([ADR 0008](0008-caching-and-rate-limits.md)). The limiter is two small functions; a store would replace what is behind them.
- **Counting every request for an audit.** Simpler, but it punishes reading cached reports, which is most of what a visitor does.
- **Counting by weight spent, not by audits.** Fairer between a quiet address and a busy one, but the weight is only known once the audit has run, and "5 audits" can be explained in a sentence.

## Consequences

- **It is per process, like ADR 0027.** Two function instances each count separately, and a new instance has forgotten everyone. A determined script spread over instances gets more than its share. Question 5 stays open for the firewall or a store.
- **It is by IP address.** People behind one address (an office, a mobile carrier) share an allowance; someone with many addresses has many. The site-wide weight budget still stands behind it.
- **The headers must come from the host.** Vercel sets them. Served directly, with nothing in front, a caller could write its own `x-real-ip` and never be limited.
- **A visitor with none left may be refused a cached report**, when it was cached by another instance or before this one started. The wait is at most a minute.
- **Opening more than five leaderboard rows nobody has opened in the last 10 minutes, inside a minute, ends in the refusal.** The rows' audit pages are not warmed by the leaderboard's own audits.
- A page render asks twice (Next renders it in two passes), so a refused page logs two `visitor_limited` lines.
- At most 10,000 visitors and 10,000 addresses are remembered; the oldest are forgotten first.
- **Verified** with Playwright in fixture mode and, on 2026-12-21, by hand against the live API with a production build: five audits across the API route and the page, the sixth refused with 429 and `Retry-After: 59`, a cached address still served, another visitor unaffected. **Not verified:** the behaviour on the host, where the headers and the number of instances are the host's.
