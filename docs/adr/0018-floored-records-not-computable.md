# ADR 0018: A floored record has no return-index figures

- Status: Accepted
- Changed by [ADR 0026](0026-flow-adjusted-return.md) on 2026-12-20: a deposit inside a step no longer floors it; a floor now means a loss larger than the money at work.
- Date: 2026-12-20
- Source: finding while building the engine; Sagar's answer the same day (open question 24). Amends [ADR 0003](0003-return-index.md).

## Context

ADR 0003 floors a step return below −100% at −100%, after which the index is 0 and the report shows a −100% return. Three of the six recorded accounts were floored, and in all three the floored step contained a deposit: the account value at the start of the step was small (100.00, 639.50, 9,999.59), 40,000 to 200,000 arrived inside the step, and an ordinary loss on the new capital (−167, −5,780, −12,670) was divided by the old, small value. Two of the three were profitable in dollars (+30,732 and +3,488). New accounts and vaults often start with a small test deposit, so this is common.

## Decision

When any step is floored, the report's return-index figures are not computable:

- `return`, `vsBtc`, `worstDrop`, `daysUnderwater`, `worstWeek`, `worstPeriod` and `riskAdjustedReturn` are `null`;
- the flags are `step_floored` (with its count) and `not_computable`;
- the verdict is the `floored` template, which describes the data and makes no claim about the account;
- profit (USD), the BTC return over the same dates, the record's dates and spacing, and the trade-level figures are still reported;
- the readings and the index stay embedded, so the floored step can be inspected;
- on the leaderboard the row is unranked with `unrankedReason: "not_computable"`.

The skipped-step rule of ADR 0003 is unchanged.

## Alternatives considered

- **Keep −100%.** Prints a total loss for accounts that made money.
- **Correct each step's denominator with ledger deposits and withdrawals.** Would fix false floors and inflated gains alike, but needs the full ledger for every audit and an unmeasured answer for vault follower flows. Deferred, not rejected.

## Consequences

- No report shows a −100% return produced by a deposit. A genuine wipeout larger than the starting value of its step is also shown as not computable; the flag and the readings say why.
- Some listed agents will have no return and no rank.
- The opposite distortion remains: a deposit inside a step inflates a gain, and nothing detects it (open question 25). The method page states this limit.
