# ADR 0016: Dollar profit counts all PnL; the return index starts at the first positive reading

- Status: Accepted
- Date: 2026-12-20
- Source: measurement on 2026-12-20; Sagar's answer the same day (open question 20).

## Context

The `allTime` series does not start at the first trade. Its first reading is a zero anchor (account value 0, PnL 0) placed 0.6 to 6.3 days after the account's first activity, and PnL made before the anchor is inside the PnL of the next reading. That PnL has no earlier account value to divide by.

## Decision

- **Profit (USD)** is the last cumulative PnL minus the first, over the whole `allTime` series, so it includes PnL from before the first positive reading.
- **The return index** starts at the first reading with a positive account value, as already specified. Return, worst drop and every figure built on the index exclude PnL from before that reading.
- The method page states that up to about a week of early trading is in the dollar profit but not in the percentage return.

## Consequences

- Dollar profit and percentage return can disagree in sign for an account whose first days were unusual. The method page explains why.
- Record length is measured from the first positive reading, not from the first trade.
