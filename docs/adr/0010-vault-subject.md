# ADR 0010: A vault audit covers the vault's own account

- Status: Accepted
- Date: 2026-12-20
- Source: plan's proposal ("the vault, because that is what followers hold"); confirmed by Sagar on 2026-12-20.

## Context

A Hyperliquid vault has its own address and a leader address. The plan left open which one a vault audit measures.

## Decision

For a vault, the readings series is `vaultDetails.portfolio` for the vault address, and fills are fetched for the vault address. The leader's address is shown as information and is not audited as part of the vault's report.

## Consequences

- The report reflects what a depositor in the vault experienced, before any leader commission. `vaultDetails` exposes `leaderCommission`; whether to show it is not specified in the plan and is not part of v1 figures.
- A leader's personal account can be audited separately by pasting its address.
- Vault deposits and withdrawals by followers are the cash flows the return index is designed to ignore ([ADR 0003](0003-return-index.md)).
