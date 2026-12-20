# ADR 0006: Rank by the plain ratio; zero-drop accounts unranked

- Status: Accepted
- Date: 2026-12-20
- Source: plan (rank by risk-adjusted return; short records unranked); Sagar's answers on 2026-12-20 for the edge cases and for the precedence of unranked reasons.

## Context

Risk-adjusted return is return divided by worst drop. The plan does not say what happens when the return is negative or the worst drop is zero.

## Decision

- Ranked accounts are sorted by the ratio exactly as defined, highest first. Accounts with a negative return sort below profitable ones by their negative ratio.
- An account with a worst drop of zero shows the ratio as "n/a" and is listed unranked.
- Short-record accounts are listed unranked (plan).
- Ties and the order of unranked rows break by address, so the order is reproducible.
- A row with more than one reason to be unranked shows the first that applies of: figures not computable, short record, worst drop of zero. (Sagar, 2026-12-20.) Not-computable rows are defined in [ADR 0018](0018-floored-records-not-computable.md).

## Alternatives considered

- **Rank profitable accounts by ratio and losing accounts by return.** Easier to read at the bottom of the table, but it is two rules, and "the same rules applied to every agent" is the product's promise.

## Consequences

- One rule, stated in one line on the method page.
- Among losing accounts the ratio orders oddly: a loss with a deep drawdown has a ratio closer to zero than the same loss with a shallow one, so it ranks higher. The method page should say that the ratio is only informative for profitable accounts.
- The ranking is a sort order of past figures and is never worded as a recommendation.
