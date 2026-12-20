# ADR 0014: Page fills to the end for the snapshot, keep a small budget live, and state the coverage

- Status: Accepted
- Changed by [ADR 0025](0025-live-leaderboard.md) on 2026-12-20: there is no separate snapshot budget; the daily copy uses the live page budgets.
- Date: 2026-12-20
- Source: measurement on 2026-12-20; Sagar's answer the same day (open questions 18 and 23).

## Context

The plan keeps "the 10,000 most recent fills". Measured: `userFillsByTime` pages forward from the oldest retrievable fill and does not stop at 10,000 (28,372 fills were paged for one account), and there is no way to page backwards. Fills can also be missing when paging reaches the end: one account's first BTC fill closed a position no fill had opened, and another had perp PnL months before its first retrievable perp fill.

## Decision

- The fetch layer pages fills forward from time 0 up to a page budget passed by the caller.
  - Live audits: 5 pages (10,000 fills), `LIVE_FILLS_MAX_PAGES`.
  - Snapshot script: 100 pages (200,000 fills), `SNAPSHOT_FILLS_MAX_PAGES`, so a listed account's fills are paged to the end in practice.
- When the budget runs out, the report carries the flag `fills_capped`, and `trades.fillsFrom` / `trades.fillsTo` say which period the trade-level figures cover. Capped fills are the **earliest** retrievable ones.
- When any coin's first retrievable fill starts from a non-zero position, the report carries the flag `fills_start_mid_position` with the number of such coins.
- The funding budget follows the same split (20 pages live, 400 for the snapshot).

## Alternatives considered

- **The most recent 2,000 fills from `userFills`.** Always recent, one request, but a fixed small sample for every busy account.
- **Search for the start time that yields the last 10,000.** Unbounded number of requests against a 1,200-weight-per-minute limit.

## Consequences

- Trade-level figures for a busy account differ between a live audit (first 10,000 fills) and its leaderboard row (all fills). Both state their coverage. Return-index figures are unaffected.
- The snapshot run is slow for busy accounts, which is acceptable for a script run by hand.
- "Trades" always means retrievable fills. The method page says fills can be incomplete.
