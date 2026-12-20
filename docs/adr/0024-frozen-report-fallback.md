# ADR 0024: A listed address falls back to its frozen report when the live fetch fails

- Status: Proposed (built on Sagar's instruction of 2026-12-20, "build the frozen-report fallback"; the rules below are the developer's and await a yes)
- Changed by [ADR 0025](0025-live-leaderboard.md) on 2026-12-20: "the published snapshot" is now the latest daily copy.
- Date: 2026-12-20
- Source: open question 8, whose proposal was "keep live, show 'leaderboard figures as of <date>' on the row, and fall back to the frozen report if the live fetch fails". The first two parts were built with the leaderboard. This is the third.

## Context

Every leaderboard row links to `/a/<address>`, which runs a live audit. At launch those are the pages most likely to be opened, and a live audit can fail: Hyperliquid allows 1,200 weight per minute per IP and one audit can use more (open question 5). A visitor who clicks a row and gets "Hyperliquid is busy" sees a broken leaderboard, while the report for that address, built by the same engine, is already committed in the snapshot.

## Decision

1. **When.** Only when the live audit ends in `rate_limited` or `upstream_error`: the fetch did not complete. `invalid_address`, `agent_wallet` and `no_history` are findings about the address and are never replaced. A fault of our own (`internal_error`) is not replaced either.
2. **Who.** Only an address in the published snapshot (`data/snapshots/current.json`). Every other address keeps the error.
3. **What.** The exact bytes of `data/snapshots/<date>/reports/<address>.json`. They must hash to the row's `reportSha256`, and the report's `schemaVersion` must be the one this build draws. If either check fails, or the file is missing, the error is shown as before. A report is never served under a hash that is not its own.
4. **Where: everywhere the audit is read.** The fallback is in `audit()`, the one entry point, so the page, its link-preview text, the share image and `GET /api/audit` always agree. The rule itself is a pure function, `withFrozenFallback` in `src/snapshot/fallback.ts`.
5. **It is said.** The page shows a notice above the verdict with the snapshot date and a link to try again. The API adds `X-Report-Source: snapshot` and `X-Snapshot-Date: <date>`; a live report carries `X-Report-Source: live`. The report bytes are not changed, so the hash on the page, the download and the header are the row's `reportSha256` and can be checked against the repository.
6. **For as long as the failure is held.** The fallback is applied outside the cache. The failure is still held for 60 seconds ([ADR 0019](0019-live-cache-and-audit-page-rendering.md)); the next visit after that tries Hyperliquid again. A frozen answer from the API and the share image carries `s-maxage=60`, not 600.
7. **The share image is the frozen verdict**, with no extra line. The image shows only the brand, the address, the verdict and the disclaimer ([ADR 0021](0021-snapshot-layout-and-share-image.md)), and has no wording for this case.
8. **The report files ship with the audit routes** (`outputFileTracingIncludes` in `next.config.ts`). The raw inputs are excluded: no route reads them.

## Alternatives considered

- **Fall back on the page only, and keep the API's error.** The page and the API would then disagree about the same address at the same moment, and the page's download link without JavaScript would fetch an error.
- **Serve listed addresses from the snapshot always** ([ADR 0008](0008-caching-and-rate-limits.md), alternative). Removes the load, but a page that presents itself as an audit would show figures as old as the snapshot. Not chosen in open question 8.
- **Fall back to the last good live report.** Needs a store that outlives the 10-minute cache: the first piece of state in the stack.
- **Also fall back on `internal_error`.** A fault in our own code is a bug to see and fix, not to cover.

## Consequences

- A visitor may read figures as old as the snapshot on a page whose address bar says nothing of it. The notice is the only signal on the page, so its wording matters; it is a stand-in for Priyansh's.
- A link preview fetched during a failure shows the frozen verdict with no sign that it is frozen. Platforms keep previews for their own time.
- An API client that does not read `X-Report-Source` cannot tell the two apart except by the report's `asOf`.
- After a method change that bumps `schemaVersion`, the fallback is off until a new snapshot is published.
- The fallback does not reduce the load on Hyperliquid: the live fetch is tried first. Open question 5 is unchanged.
- Tests reach it with a test-only setting, `AUDIT_FIXTURES_FAIL`, which makes the live fetch of one recorded address fail in fixture mode.
