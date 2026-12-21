# ADR 0015: Fees paid is the sum of `fee`; `builderFee` is not added

- Status: Accepted, changed by [ADR 0033](0033-fees-in-other-tokens.md) (fees in other tokens are now valued where they can be)
- Date: 2026-12-20
- Source: measurement on 2026-12-20; Sagar's answer the same day (open question 19). Replaces the plan's "fee (+ builderFee)".

## Context

On all 46 fills carrying a `builderFee`, `fee` was at least as large, and the median fee rate (0.0586% of notional) was the builder rate (0.0500%) plus an ordinary fee rate. `fee` already includes `builderFee`.

## Decision

Fees paid is the sum of `fee` over all fills whose `feeToken` is `USDC`. `builderFee` is not added. Fills with another fee token are counted in `feesNonUsdcFillCount` and not converted (unchanged, open question 6).

## Consequences

- Builder fees are counted once.
- Rebates (negative `fee`) reduce the total, so the figure is net fees.
- The evidence is 46 fills on two accounts. If a fill is ever seen with `builderFee > fee`, this decision needs revisiting.
