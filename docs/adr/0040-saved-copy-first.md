# ADR 0040: A listed address's audit page shows its saved daily copy at once, while the live audit runs

- Status: Accepted, under the delegation of 2026-12-22 ([ADR 0039](0039-delegated-decisions-and-alerts.md)).
- Date: 2026-12-23
- Source: Priyansh's testing feedback of 2026-12-23 (a first audit is slow), and the timing measured the same day.

## Context

A new audit makes up to 33 calls to Hyperliquid, under its rate limit. **[Measured 2026-12-23]** on the production build, the first audit of a listed account took 27 seconds (29 calls, no retries); the same page a moment later took 0.05 seconds, from the 10-minute cache ([ADR 0008](0008-caching-and-rate-limits.md)). The audit page renders in one piece ([ADR 0019](0019-live-cache-and-audit-page-rendering.md)), so the visitor looked at a blank tab for those 27 seconds.

Every listed address already has a finished report in the repository: the one in the latest daily copy ([ADR 0025](0025-live-leaderboard.md)), at most a day old. It is what the page shows when the live audit fails ([ADR 0024](0024-frozen-report-fallback.md)).

## Decision

1. **The audit page of a listed address shows the daily copy's report at once when this server process does not know the live report to be in the cache.** The page is still one piece, readable without client JavaScript.
2. **It says so.** The notice above the report reads that the live audit is running, gives the copy's date and says its figures stop there. It is the notice of ADR 0024 with other words, and carries `data-live-pending="true"`. The hash shown is the copy's.
3. **The live audit starts after the response has gone** (`after`), in the same request. It is the same cached audit as before: one per address, held 10 minutes.
4. **The page then loads the live report on its own**: it asks again 3, 15, 30, 50 and 75 seconds after it loaded. Each ask joins the audit that is running; none starts another. A link in the notice does the same by hand, and is the only way without JavaScript.
5. **Only the audit page.** `/api/audit` and the share image wait for the live audit as before: the route is documented as the live report, and its bytes and headers do not change.
6. **Only listed addresses.** Any other address has no saved report, and waits as before.
7. **The per-visitor limit is unchanged** ([ADR 0028](0028-per-visitor-limit.md)): the audit started behind the saved copy is taken from the visitor's allowance, and a visitor with none left is refused before anything is shown.
8. **When the live audit then fails**, the next ask shows the same report under the notice of ADR 0024 (Hyperliquid could not be reached), for the 60 seconds the failure is held.

## Alternatives considered

- **Start the audit while rendering and answer when 2 seconds have passed.** Built first. **[Measured 2026-12-23]** Next keeps a response open until every cached call begun while rendering it has ended, with or without `after`: the saved copy's HTML arrived in 0.04 seconds and the connection stayed open for the audit's 27 seconds. A browser draws the page meanwhile, but the tab keeps loading and nothing after the response can rely on it having ended. Starting the audit inside `after` ends the response in 0.19 seconds.
- **Stream the page: a loading state, then the report.** The usual Next pattern. It gives up the page in one piece of ADR 0019: without JavaScript the visitor would see only the loading state.
- **Serve the report stale and refresh it behind** (`expire` far above `revalidate`). It helps only an address someone has audited before on this deployment, and shows a report up to a day old as if live, with no notice.
- **Reuse the leaderboard's own report, at most 3 hours old.** The board audits each address on its 3-hour slot through a different cache entry, which the audit page cannot read without a second audit path. The daily copy is in the repository and is already wired to the page. This can still be added: it would only make the report shown first fresher.

## Consequences

- **[Measured 2026-12-23]** on the production build, the same cold listed address: the page with the saved copy in 0.19 seconds; asked again at 10 seconds, the saved copy still; at 35 seconds, the live report, with no notice. One audit ran (28 seconds, 29 calls).
- A visitor to a listed address sees figures up to a day old for about half a minute, under a notice. An address that is not listed still waits the full time.
- "Known to be in the cache" is per server process. On a host with several, a process that has not seen the address shows the saved copy although the report is cached; the ask at 3 seconds then gets it.
- The audit runs after the response, inside the request's `maxDuration` (60 seconds, above the audit's own 45). `after` is best effort: if the host stops the function, the next ask starts the audit again.
- **Not verified on the host**: that Vercel keeps the function alive for `after` as long as documented. Check after the first deployment: open a listed address nobody has opened, and watch the notice give way.
- A search engine that fetches a cold listed page reads the saved copy's report. It is a true report of the address, dated.
- In the tests the behaviour is off, because a recorded audit takes milliseconds, except for the one address named in `AUDIT_FIXTURES_SAVED_COPY_FIRST`.
- Three sentences were added, as stand-ins: `pendingNotice`, `pendingAuto`, `pendingRetry` in `src/content/audit.ts`.
