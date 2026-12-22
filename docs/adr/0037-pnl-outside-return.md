# ADR 0037: A record whose return leaves out a large profit or loss is flagged and not ranked, and the verdict says when return and profit disagree

- Status: Accepted (Priyansh, 2026-12-22: "Flag and unrank when PnL before the first reading is more than 20% of the first reading's value. Also add the verdict line for return and profit disagreeing in sign, in plain English. Apply the same 20% rule to Q40 (withdrawal steps): flag and unrank past it."). The details listed as Proposed below are settled as built: on 2026-12-22 Priyansh left the remaining choices to the developer ([ADR 0039](0039-delegated-decisions-and-alerts.md)).
- Date: 2026-12-22
- Source: open questions 40, 41 and 44. Adds to [ADR 0016](0016-profit-includes-early-pnl.md), [ADR 0026](0026-flow-adjusted-return.md), [ADR 0006](0006-leaderboard-ranking.md) and [ADR 0009](0009-templated-verdict.md).

## Context

Two rules keep profit or loss in the dollar profit and out of the percentage return:

- PnL from before the first reading with a positive account value has no account value to divide by (ADR 0016).
- PnL in a step with under $1 at work is skipped (ADR 0026).

Both are right for the return and can make it say little about the account. "Alpha Arena S1: GPT-5" received $10,000, had lost $6,773 by its first reading of $3,281, and ranked 1 of 24 with a return of +29.3% beside a profit of −$5,698. The recorded account `0xb865…8980` has +$13,202 in one skipped step and a return of −20.6% beside a profit of +$42,323.

## Decision

1. **The limit is 20% of the account value at the record's first reading** (`PNL_OUTSIDE_RETURN_MAX_SHARE`).
2. **PnL before the record**, the first record reading's PnL minus the first stitched reading's, is flagged `pnl_before_record` when its size is more than the limit.
3. **PnL in the skipped steps**, summed over every step skipped for low capital, is flagged `pnl_in_skipped_steps` when its size is more than the limit.
4. **A record with either flag has no rank.** Its unranked reason is `pnl_outside_return`. Its figures are still computed and shown.
5. **The report carries both amounts**, `record.pnlBeforeStartUsd` and `record.pnlSkippedUsd`, whether or not they pass the limit. Both are `null` when there is no record. Report schema 8.
6. **The verdict gains a second sentence when the return and the dollar profit disagree in sign.** It gives the dollar figure and says why the two differ. `verdict.dollarLineId` names it (`dollar_loss` or `dollar_profit`), or is `null`.

Details that are Proposed:

- **Size, not direction.** A gain outside the return counts like a loss. Priyansh wrote "PnL", and a hidden gain makes the return as uninformative as a hidden loss.
- **The two amounts are tested separately**, each against the limit, not added together.
- **Skipped steps are measured against the first reading's value too.** Priyansh said "the same 20% rule"; a skipped step has no money at work of its own to measure against.
- **"More than" 20%**: exactly 20% is not flagged.
- **Order of reasons on an unranked row**: not computable, short record, `pnl_outside_return`, zero worst drop.
- **The dollar line compares whole dollars**, as printed, so a profit that would print as "$0" never disagrees. A return of exactly zero reads "Made 0%" and counts as a gain. A record with no return (not computable, or floored) has no line.
- **The line is part of `verdict.text`**, after the template's sentence, so the share text and the share image carry it too.
- The wording of the two flags, the unranked label and the two lines are stand-ins in `src/content/`.

## Consequences

- From the daily copy of 2026-12-22, three of the 24 ranked addresses lose their rank: Alpha Arena S1 GPT-5 (−$6,773 against $3,281), Gemini (−$5,389 against $4,611) and Claude (−$2,076 against $8,009). The other three Alpha Arena accounts are under the limit and stay ranked. This is worked out from the saved reports, not from a fresh run.
- Among the recorded fixtures, `account-active` (`0xb865…8980`) is unranked: it carries both flags, for its skipped step and for its PnL from before the first reading.
- A verdict can be two sentences. The longest is about 280 characters; the share image sizes its type by length.
- Every report hash changes (new fields). No figure changes. Method version 2.6.0.
- The rule does not re-base the return. An account under the limit can still show a return and a profit of opposite signs, and the verdict line says so.
