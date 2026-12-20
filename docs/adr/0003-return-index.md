# ADR 0003: Figures use a PnL-based return index, with rules for broken steps

- Status: Accepted, amended by [ADR 0018](0018-floored-records-not-computable.md) (a floored record has no return-index figures)
- Changed by [ADR 0026](0026-flow-adjusted-return.md) on 2026-12-20: the step is divided by the money at work, not by the account value at its start, and a step with under $1 at work is skipped.
- Date: 2026-12-20
- Source: plan (Metrics section) for the index; Sagar's answer on 2026-12-20 for the broken-step rules.

## Context

Deposits and withdrawals move account value without anyone trading, so figures computed on account value would be wrong. Hyperliquid's `portfolio` endpoint gives account value and cumulative PnL on the same timestamps.

Live data on 2026-12-20 showed two cases the plan's formula does not cover:

- a first reading with account value 0, which makes the step a division by zero;
- an account with a single-step PnL fall about 16 times its previous account value, which would push a chained index below zero.

## Decision

For each step between consecutive readings, `r_t = (PnL_t − PnL_{t−1}) / AccountValue_{t−1}`. Chaining `(1 + r_t)` from 1 gives the return index. Return, worst drop, days underwater, worst week and the BTC comparison all use it.

Broken steps:

- If the previous account value is zero or negative, the step is skipped (the index is unchanged) and counted.
- If a step return is below −100%, it is floored at −100%. The index reaches 0 and stays there.
- Both appear on the report as data-quality flags with counts.

## Alternatives considered

- **Mark the whole report "not computable"** when any such step exists. Safer, but one bad reading at the start of a long record would hide the whole record.
- **Time-weighted return from ledger cash flows.** More exact, but needs every deposit and withdrawal paged for every account, and the plan chose the two-series method.

## Consequences

- Figures are comparable across accounts whatever their deposit history.
- A deposit or withdrawal inside a step still distorts that step, because the denominator is the value at the step's start. The error grows with reading spacing ([ADR 0004](0004-stitched-history-resolution.md)). The method page states this limit.
- A floored account shows a −100% return and cannot recover on the index, which is what a follower would have experienced. The flag tells the reader the step was extreme.
