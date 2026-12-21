# ADR 0023: The event timeline is part of the report, built from the ledger

- Status: Proposed (built on Sagar's instruction of 2026-12-20, "build the event timeline"; the rules below are the developer's and await a yes)
- Changed by [ADR 0026](0026-flow-adjusted-return.md) on 2026-12-20: the return index reads the ledger to date money movements, so "no figure is computed from it" no longer holds for the ledger.
- Changed by [ADR 0035](0035-timeline-latest-events.md) on 2026-12-21: the list is the latest 50 events, and a ledger past the budget is also read over its last 7 days. Priyansh confirmed the timeline's place and asked for the latest events in his handover for milestone 7.
- Date: 2026-12-20
- Source: the plan ("Deposits, withdrawals, transfers, liquidations (reconciliation and the event timeline)"), which names the timeline and defines nothing else about it (open question 10). Carries out the third point of [ADR 0020](0020-ledger-not-in-inputs-hash.md).

## Context

The account-value chart moves with deposits and withdrawals as well as trading, and the page had nothing to explain a jump. The data is `userNonFundingLedgerUpdates`. ADR 0020 took the ledger out of `inputsHash` while nothing read it, and said it rejoins the hash, with a method bump, when the timeline is built.

## Decision

1. **Every audit fetches the ledger**: the live route, the snapshot script and the tests. The `includeLedger` option is gone. `AuditInputs` carries `ledger` and `ledgerComplete`.
2. **One page budget for all callers**: 5 pages of 2,000 (`LEDGER_MAX_PAGES`, `LEDGER_PAGE_SIZE`), paged forward from the oldest. A leaderboard row and its live audit therefore read the same events and keep the same hash. When the budget runs out the report says so (`eventsCapped`), and what it holds are the earliest events.
3. **`inputsHash` covers the ledger.** `schemaVersion` is 2 and `methodVersion` is 1.1.0. Every report hash changed; no figure did (the golden figure files are byte-identical).
4. **The report gains `timeline`** (spec 04.4): the count and time range of the events read, whether the budget ran out, totals by kind, and a list of events as `[time, kind, Hyperliquid's type, dollars or null]`.
5. **The list is the latest 500 of the events read** (`TIMELINE_EVENTS_MAX`). Totals cover all of them. A vault's ledger holds every follower's deposit and withdrawal, so an unbounded list would put megabytes into a report.
6. **Ten kinds**, decided by one pure function, `classify` in `src/engine/timeline.ts`:

   | Kind | Hyperliquid type | Dollars |
   | --- | --- | --- |
   | `deposit` | `deposit` | `usdc` |
   | `withdrawal` | `withdraw` | `usdc` |
   | `transfer_in`, `transfer_out` | `send`, `spotTransfer`, `internalTransfer`, `subAccountTransfer` | `usdcValue`, else `usdc` |
   | `vault_deposit`, `vault_withdrawal` | `vaultDeposit`, `vaultWithdraw` naming another vault | `usdc`; `netWithdrawnUsd`, else `requestedUsd` |
   | `follower_deposit`, `follower_withdrawal` | the same two types naming the subject itself | the same |
   | `liquidation` | `liquidation` | `liquidatedNtlPos`: the size closed, not the loss |
   | `other` | everything else | `usdcValue`, else `usdc`, else none |

   A transfer is "in" when its destination is the subject. One that starts and ends at the subject is `other`.
7. **Unknown is shown, not guessed.** The ledger's fields are observed, not a contract. A field that is missing or not a plain decimal gives a `null` amount, shown as "n/a" and left out of the total; a kind with no amount at all has a `null` total. A type the method does not know is `other`, listed under Hyperliquid's own name. Neither is an error, because no figure depends on them.
8. **No figure is computed from the timeline**, and it adds no flag. The return index already ignores money moving in and out.
9. **On the page** it follows the account-value chart: a coverage line, a total per kind that occurred, and the listed events, latest first. Server-rendered. The method page defines every kind.

## Alternatives considered

- **A page-only timeline, fetched apart from the report.** No hash change, and a ledger failure could not fail an audit. But the events would be the one thing on the page a reader could not check against the downloaded file, and ADR 0020 had already decided the other way.
- **Embed every event.** Up to 10,000 rows in every vault report.
- **Mark events on the chart.** Useful, and not built: a busy vault has thousands.
- **A separate, larger budget for the snapshot.** The row and the live audit would then disagree for any address past the live budget.

## Consequences

- A live audit makes at least one more request, and up to five for an address with more than 8,000 ledger events. A ledger failure fails the audit, like any other input.
- For a vault past the budget, the timeline shows the oldest events, not the recent ones. The page and the method page say so. Reading the ledger backwards from now would fix it and needs the endpoint's `endTime` behaviour measured first.
- The snapshot's committed inputs grow by the ledger: about 2.5 MB for a vault at the budget.
- Reports built by method 1.0.0 cannot be reproduced by this engine. None were published.
- The wording (`src/content/timeline.ts`, the method page's timeline section) is a stand-in for Priyansh's.
