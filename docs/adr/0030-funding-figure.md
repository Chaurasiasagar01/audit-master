# ADR 0030: Funding is its own figure, beside the profit and never inside a sum

- Status: Accepted (Priyansh, 2026-12-22: "Yes to everything else as built: … funding shown separately"). Built on Sagar's instruction of 2026-12-21, "build the funding figure". The wording is still his to write.
- Date: 2026-12-21
- Source: open question 16. The plan's summary promises what an account "made after fees and funding", fetches `userFunding`, and has a row for fees but none for funding.

## Context

Funding payments were already fetched on every audit, for the reconciliation numbers, and were already inside `inputsHash`. Nothing showed them. For an account that holds positions for long, funding can be larger than its fees: the recorded account `0xb865…8980` paid $606.90 in fees and $11,645.54 in funding.

## Decision

1. **A new figure, "Funding":** the sum of `delta.usdc` over every retrieved funding payment. Positive when the account received more than it paid, negative when it paid more.
2. **It covers what an audit reads:** payments from the first retrieved fill onward, at most 10,000 (`LIVE_FUNDING_MAX_PAGES × FUNDING_PAGE_SIZE`), the earliest first. No new request is made.
3. **The report says what it covers:** a new `funding` section with `netUsd`, `count`, `from`, `to` and `capped`. The page shows the count, the dates, and a note when the budget ran out.
4. **With no fill it is `null`, not zero.** Funding is read from the first fill, so without one it was not read. The page shows "n/a" and says why. When funding was read and there was none, it is 0.
5. **It is never added to anything.** Hyperliquid's PnL is already net of funding **[Measured]**, so the profit and the return include it. The page says "Already inside the profit."
6. **No flag is added.** `capped` and the `null` are in the section itself.
7. **Report schema 4, method version 2.1.0.** Every report hash changes; no other figure does.
8. On the page it sits with the trade-level figures, after fees. It is not on the leaderboard and not in the verdict.

## Alternatives considered

- **Leave funding inside the PnL and show nothing.** Then "after fees and funding" names a number the reader cannot see.
- **Two figures, received and paid.** More to read for little: the net is what moved the account.
- **Read funding for the whole life of the account, without the budget.** A busy account has tens of thousands of payments (spec 02); the budget is why a live audit finishes.
- **Read funding when there are no fills.** A position can arrive by transfer and earn funding with no fill. It would add up to 20 requests to every audit of an account that never traded, to cover a rare case; the report says it was not read.

## Consequences

- The figure is as complete as the funding the audit read. For a busy account it is the earliest 10,000 payments and the page says so.
- It can disagree with a reader's own total when a position arrived without a fill, or when fills are missing from the start of the record ([ADR 0014](0014-fill-coverage.md)).
- The daily copies saved before this change hold reports of schema 3. Until the next copy is saved, the frozen-report fallback and the leaderboard's fallback to the daily copy do not use them ([ADR 0024](0024-frozen-report-fallback.md), [ADR 0025](0025-live-leaderboard.md)).
- **Checked:** for the two golden accounts the figure equals the "sum of funding" measured by hand on day 1 (−11,645.54 over 288 payments; −4,798.33 over 905), which is on the method page.
