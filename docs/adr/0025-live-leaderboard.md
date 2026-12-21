# ADR 0025: The leaderboard is live, refreshed an address at a time, with a dated copy saved each day

- Status: Proposed (the decision to go live is Priyansh's, in his handover for milestone 7 of 2026-12-20; Sagar chose the rolling refresh on Vercel on 2026-12-20 after the measurement below; the rules that make it buildable are the developer's and await a yes)
- Changed by [ADR 0026](0026-flow-adjusted-return.md) on 2026-12-20: the copy of 2026-12-20 was rebuilt with method 2.0.0 from the same inputs; a copy of another method version is not used as a fallback row.
- Confirmed in part by Priyansh's handover for milestone 7 (2026-12-20): the leaderboard is live, the page says how fresh it is, a dated copy with its hash is saved each day, a GitHub Action may write it, `pnpm snapshot --date` is the command that writes one copy, and the label reads "Describes itself as AI-driven". The handover still describes one refresh of the whole board every 3 hours; the rolling refresh of point 1 is Sagar's choice and the rules around it remain Proposed.
- Date: 2026-12-20
- Source: Priyansh's handover ("Decision: a live leaderboard": refresh every 3 hours with ISR, show "Updated X minutes ago", save a dated daily copy with its SHA-256, link the archive from the method page). Replaces the single frozen snapshot of the plan.
- Changes: [ADR 0008](0008-caching-and-rate-limits.md) (the leaderboard is no longer built from a frozen file), [ADR 0014](0014-fill-coverage.md) (no separate snapshot budget), [ADR 0021](0021-snapshot-layout-and-share-image.md) (a dated copy holds no raw inputs), [ADR 0024](0024-frozen-report-fallback.md) (the fallback reads the latest daily copy).

## Context

The handover asks for the leaderboard to be recomputed every 3 hours by the same engine as `/a/<address>`, with ISR on the page.

Measured on 2026-12-20 with the 17 listed vaults (one run against the live API, with Sagar's go-ahead):

- Several vaults have 15,000 to 50,000+ fills. A full page of 2,000 fills weighs about 120 of Hyperliquid's 1,200 weight a minute.
- At 1.5 seconds a request the run was rate limited on a vault with more than 50,000 fills. Requests must be paced by weight, not by count.
- With the live page budgets, 9 of the 17 took 76 requests and about 3,600 weight. The whole list is on the order of 10,000 weight: at least 8 minutes of Hyperliquid's allowance, about 20 at a pace that leaves room for visitors.
- A function on the host stops after 5 minutes. One refresh of the whole list cannot run in one.

Measured again on 2026-12-21 with the 26 addresses of the list sent with the handover for milestone 7 (20 vaults, 6 accounts; `pnpm snapshot` with the live page budgets, paced at 600 weight a minute, weight totalled from the answers by `requestWeight`):

- One full refresh is 289 requests and an estimated 15,845 weight: 13 minutes of Hyperliquid's whole allowance, and about 30 minutes as paced. No request was answered 429.
- By type: `userFunding` 6,293 (146 requests), `userFillsByTime` 6,128 (61), `userRole` 1,560 (26), `userNonFundingLedgerUpdates` 1,285 (30), `vaultDetails` 400 (20), `portfolio` 120 (6), BTC candles 59 (1).
- Five vaults reach the page budgets and weigh 1,600 to 1,670 each, in 28 requests. At the leaderboard's 500 weight a minute that is about 200 seconds, inside the 220-second limit of point 4 with little to spare. The lightest address weighs 121; the six accounts weigh 175 to 262.
- Spread over the 3 hours the board costs about 90 weight a minute on average.
- One request was answered with a body that is not JSON, and the run stopped at that address, as spec 06.2 has it. Run again, it resumed from its cache and finished. The daily job has no cache between runs, so the same answer costs it that day's copy.

## Decision

1. **Rolling refresh.** Each address has its own 3-hour slot (`refreshSlot` in `src/snapshot/board.ts`). The slots are spread evenly over the 3 hours, so with 26 addresses one falls due about every 7 minutes (10 with the first list of 17). A new slot number means a new audit.
2. **Each address is one cached unit**, keyed by address and slot, in the platform's shared cache (`agentUnit` in `src/app/_lib/board.ts`). It is the same engine and the same page budgets as the audit page.
3. **The pages are static and regenerate in the background every 5 minutes** (`/` and `/leaderboard`). A regeneration reads every address's unit: the cached ones return at once, and the one that is due is audited. A visitor never waits for Hyperliquid.
4. **A regeneration starts new audits only in its first minute**, and one audit gives up after 220 seconds, so a regeneration ends inside the host's 5 minutes. An address that is due but not started answers `deferred` and is tried at the next regeneration.
5. **Pacing by weight.** A leaderboard audit keeps its estimated weight under 500 a minute (`requestWeight` in `src/hyperliquid/client.ts`); the daily job under 600.
6. **What a row shows when its own slot has no audit yet** (deferred, rate limited, or an upstream error), newest first: the previous slot's audit if it is cached, then the address's report in the latest daily copy. Only when there is none is the address left off the board and named under it with the reason.
7. **A findings error is not retried.** `no_history`, `agent_wallet` and a kind that disagrees with the list put the address under the board, named with the reason, until its next slot.
8. **Freshness is stated.** The page shows when the board was last put together ("Updated X minutes ago" once the page is interactive, the time itself without JavaScript) and the time of the oldest figures on it.
9. **A dated copy every day.** A scheduled GitHub Action runs `pnpm snapshot --date <today>` and commits `data/snapshots/<date>/`: `leaderboard.json`, `reports/<address>.json`, `SHA256SUMS`, and `data/snapshots/current.json` naming the newest. The host cannot write to the repository, so this cannot be a function on the host. The method page lists the copies and their hashes.
10. **A copy holds no raw inputs.** They are megabytes for a busy vault. `pnpm snapshot --verify` checks a copy from its reports: each must hash to its row, and ranking them again must give `leaderboard.json` byte for byte. The tests still build copies with inputs and reproduce them.
11. **One budget.** The daily copy uses the live page budgets, so its figures are comparable with the site's of that day. `SNAPSHOT_FILLS_MAX_PAGES` and `SNAPSHOT_FUNDING_MAX_PAGES` are gone.
12. **A switch for the live API.** The site audits the list only when `AUDIT_LEADERBOARD=live` is set. Without it (local builds, CI) no audit is started and the board is the latest daily copy, so building the site never calls Hyperliquid by accident.
13. **The first copy is committed with this change**: `data/snapshots/2026-12-20`, the result of the measured run, so the first deployment has a full board before any slot has been audited.
14. **The label.** A sourced claim reads "Describes itself as AI-driven" and links to its source (the handover's wording). The site reports the claim and does not assert it. `claimedBy` stays in the list and is not shown.

## Alternatives considered

- **One ISR refresh of the whole list every 3 hours**, as the handover wrote it. It cannot finish inside one function (see the measurement).
- **A scheduled GitHub Action every 3 hours that commits the board.** No time limit and no build-time API calls, and the developer's recommendation. Not chosen: a commit and a deployment every 3 hours.
- **Smaller page budgets for the leaderboard**, so a whole refresh fits. The row and its audit page would then be computed differently.

## Consequences

- "Every 3 hours" is per address, and only while the site has visitors: regeneration is triggered by traffic. After a quiet night each visit-triggered regeneration catches up one or two addresses, so the board can take over an hour to be fully fresh. The page states the age of its oldest figures.
- The board is not one consistent moment: its rows are computed up to 3 hours apart.
- The live board cannot be checked against a file, only the daily copies can. The board on the site at a given hour and that day's copy are separate runs.
- It relies on the host's shared cache keeping a unit for hours and across function instances. **Not verified**: it cannot be tested locally. If a unit is lost, the row falls back to the latest daily copy.
- It relies on the host allowing a 5-minute function (`maxDuration = 300`). **Not verified** for the account's plan.
- The daily job stops at the first address that fails, as before, and then saves no copy that day. It can be run again by hand.
- The repository grows by about 0.6 MB a day for 17 addresses, and in proportion for 26. Pruning old reports is a later decision.
- Hyperliquid's load from the leaderboard is about one audit every 10 minutes, at most 500 weight a minute, beside the visitors' own audits. Open question 5 is unchanged.
- The exact extra weight per returned item is not published; `requestWeight` is an estimate that the measured run is consistent with.
