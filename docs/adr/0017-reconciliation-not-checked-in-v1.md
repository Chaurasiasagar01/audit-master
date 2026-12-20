# ADR 0017: Reports carry reconciliation numbers but no reconciliation verdict in v1

- Status: Accepted
- Date: 2026-12-20
- Source: measurement on 2026-12-20; Sagar's answer the same day (open questions 21 and 22).

## Context

`portfolio` PnL is net of fees and includes funding and unrealised PnL. The plan's check, `closed PnL − fees + funding ≈ change in PnL`, only holds when unrealised PnL is added, the fills are complete and the account holds no spot tokens. Two of four records met those conditions and reconciled within 0.05%; the other two failed for reasons that are not errors in the product's figures.

## Decision

- Every v1 report has `reconciliation.status: "not_checked"`.
- `expectedUsd` and `observedUsd` are still recorded when there are fills and both the fills and the funding were paged to the end; otherwise they are `null`.
- No tolerance is set. The status is produced by one function, `reconciliationStatus`, so a later rule is a one-function change.
- The day-1 evidence is published on the method page.
- Verdict templates may say "after fees".

## Alternatives considered

- **Fetch open positions per audit and give a verdict for perps-only records with complete fills.** One more request per dex, and a `mismatch` badge on honest accounts that hold spot or received a position by transfer.

## Consequences

- A report does not claim a check it cannot make.
- Funding is still fetched for every audit, to record the numbers.
