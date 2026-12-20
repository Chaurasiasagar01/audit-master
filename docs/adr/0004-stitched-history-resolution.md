# ADR 0004: Stitch history windows and state the reading spacing

- Status: Accepted
- Date: 2026-12-20
- Source: measurement on 2026-12-20; Sagar's answer the same day. Resolves the plan's risk "portfolio history is too coarse".

## Context

The plan assumed `allTime` readings could be resampled to daily closes for days underwater and worst week, and listed "how are readings spaced?" as a day-1 question.

Measured: `allTime` holds roughly 50 to 105 readings whatever the account's age. Readings were about 22 hours apart for a 31-day account, 7 days apart at 479 days, and 14 days apart beyond 3 years. The `month`, `week` and `day` windows are finer (about 10 to 22 hours, 3 hours and 30 minutes). Every window's PnL restarts at zero, all windows end at the same timestamp, and where two windows share a timestamp their PnL change to the end agreed exactly (one account checked).

The leaderboard only lists accounts with 30+ days of history, so nearly every listed account has a coarse `allTime` series.

## Decision

1. Build one readings series: `allTime` for older history, with `month`, then `week`, then `day` spliced in over the period each covers, their PnL rebased onto the `allTime` basis using the shared end point.
2. Every report states its reading spacing (median gap, largest gap, and the date from which readings are at most 36 hours apart).
3. Worst drop is computed on the stitched readings and presented with that spacing, as a floor on the true fall.
4. Worst week is computed only inside the daily-resolution span and labelled with the dates it covers.
5. A new figure, worst period between readings, covers the whole record.
6. Days underwater is measured from reading timestamps, since daily closes do not exist for most of an older record.

## Alternatives considered

- **Rebuild daily PnL from fills and funding** (the plan's stated fallback). Only the 10,000 most recent fills exist, which for an active bot can be a few days, and it omits unrealised PnL.
- **Use `allTime` alone.** Simplest, but throws away a month of near-daily data.
- **Collect our own daily readings going forward.** Needs a store and a scheduler, and gives nothing at launch. Worth revisiting after v1.

## Consequences

- Recent history is seen in finer detail than old history. A drawdown last week is more likely to be caught than one two years ago. The stated spacing is how the report is honest about that.
- Worst drop understates intra-period falls on old records. Two accounts of different ages are not measured at the same resolution, which the method page must say.
- A report is not reproducible by re-fetching later, because `allTime` is resampled as the account ages. Reports therefore embed their readings ([ADR 0007](0007-report-hashing.md)).
- The stitching identity rests on one account so far and must be re-confirmed on three before figures are trusted.
