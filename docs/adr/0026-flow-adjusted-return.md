# ADR 0026: A step's return is divided by the money at work, dated from the ledger

- Status: Proposed (Sagar chose the three rules on 2026-12-20: correct the step from the ledger, skip a step with under $1 at work, and estimate at mid-step what the ledger does not date; the formula, the estimated-step tolerance and the two extra ledger types are the developer's and await a yes)
- Date: 2026-12-20
- Source: open questions 25 and 36; the live run of 2026-12-20.
- Changes: [ADR 0003](0003-return-index.md) (the denominator, and the zero-value rule), [ADR 0018](0018-floored-records-not-computable.md) (what a floor now means), [ADR 0023](0023-event-timeline.md) (a figure is now built with the ledger).

## Context

ADR 0003 divides a step's change in PnL by the account value at the start of the step. Two things break that.

1. **A deposit inside the step.** The gain or loss was made on more money than the step started with. A loss could exceed 100% (ADR 0018 made such a record not computable), and a gain looked larger than it was, which nothing caught (question 25). On the recorded account `0xb865…8980` the return read +148%.
2. **An emptied account.** "Lever AI" was withdrawn down to $0.000003 in March 2025 and kept reporting readings. One cent of PnL on that is a step return of +302,367%. It ranked first on the leaderboard with a return of +117,621% (question 36). This is not a deposit: the ledger correction alone leaves it at about +112,900%.

Measured on 2026-12-20 over the 17 listed vaults and the 6 recorded accounts:

- The money moved in a step can be read exactly from the readings: `(AccountValue_t − AccountValue_{t−1}) − (PnL_t − PnL_{t−1})`.
- Where the ledger was read to its end, its events add up to that amount in every step: the largest difference is 0.1% of the account value. The one exception, a closed vault paying out, went away once `vaultDistribution` was read as money out.
- For the HLP vault the ledger read ends in 2023 (10,000 events), so almost none of its steps are dated.

## Decision

1. **The step return is PnL over the money at work** (a modified Dietz return per step):

   ```
   F_t = (AccountValue_t − AccountValue_{t−1}) − (PnL_t − PnL_{t−1})        money moved in the step
   C_t = AccountValue_{t−1} + Σ w_k × f_k + ½ × (F_t − Σ f_k)               money at work
   w_k = (t − t_k) / (t − t_{t−1})                                          share of the step the money was there
   r_t = (PnL_t − PnL_{t−1}) / C_t
   ```

   `f_k` at `t_k` are the ledger's money movements after the step's start and up to its end, positive in.
2. **The amount comes from the readings, the date from the ledger.** Whatever part of `F_t` the ledger does not date is taken to have moved halfway through the step. So a ledger that ran out, an event with no amount, or a type read the wrong way cannot change how much money is counted, only when.
3. **A step with under $1 at work is skipped and counted** (`MIN_STEP_CAPITAL_USD`). This replaces the rule "previous account value zero or less": a step that starts empty and receives a deposit is now computed. Flag `steps_skipped_low_capital` replaces `steps_skipped_zero_value`.
4. **A step is counted as estimated** when the undated money is more than 1% of the money at work (`FLOW_ESTIMATED_MIN_SHARE`, **[Proposed]**: the largest rounding difference measured is 0.1%). Flag `flows_estimated` with the count. The figures are still shown.
5. **Which ledger updates are money movements** (`src/engine/flows.ts`): the timeline's deposits, withdrawals, transfers in and out, and vault deposits and withdrawals from either side, signed from the subject's side. Two more types, which the timeline lists under "other": `vaultCreate` (the leader's first deposit) and `vaultDistribution` (a closed vault paying out). Movements inside the subject (`accountClassTransfer`) and liquidations are not flows.
6. **The floor stays.** A step return below −100% is floored and the record has no return-index figures (ADR 0018). It now means a loss larger than the money at work, which should not happen.
7. **Versions.** `methodVersion` 2.0.0, report `schemaVersion` 3 (two flag codes changed). Every return-index figure of every report can change.
8. **The copy of 2026-12-20 is rebuilt** from the inputs of the same run, with no new request. It had not been deployed.

## What changed, measured

| Subject | Before | After |
| --- | --- | --- |
| Lever AI | +117,621%, rank 1 | −69.4%, rank 13, 192 steps skipped |
| Catrix | −62.9% | −6.7% |
| AceVault Hyper01 | +38.7% | +27.9% |
| FuturAI Medium Volatility | +35.6% | +24.0% |
| AIQuantPulse | +3.8% | −2.5% |
| Recorded `0xb865…8980` | +148.1% | −20.6%, 1 step skipped |
| Three recorded records | not computable (floored) | −0.9%, −90.0%, −39.0% |
| HLP (recorded) | +370.0% | +247.1%, 106 steps estimated |

No listed vault and no recorded account is floored any more.

## Alternatives considered

- **Flag and unrank** a record with a suspect step. Smaller, but the figures are lost and a threshold for "suspect" is needed.
- **Remove the row.** The artefact would remain for any address a visitor audits.
- **A $100 minimum** (Hyperliquid's own minimum for a vault). It would skip steps of real small accounts. Any minimum from 1 cent to $10 gives the same result on today's data.
- **Leave undated steps uncorrected**, or make such a record not computable. The first keeps the inflation for the largest vaults; the second shows them no figures.

## Consequences

- **A skipped step can hide a real gain or loss.** When more is withdrawn inside a step than the account held at its start (a profit made and taken out between two readings), the money at work is nothing or less and the step is skipped. On the recorded account `0xb865…8980` one such step holds +$13,202 of PnL. It is in the dollar profit and not in the return. Open question 40.
- **Dollar profit and percentage return disagree more often, even in sign.** The return is time-weighted: a loss made on little money and a larger dollar gain made later on more money give a negative return with a positive profit. `0xb865…8980`: +$42,323 and −20.6%. `0xc410…7fa9`: +$30,732 and −90.0%.
- Inside a step the money is treated as earning evenly over time. A deposit just before a sharp move is under- or over-counted. The coarser the readings, the larger the error.
- A record whose ledger was not read to its end (over 10,000 events) is estimated for most of its life. HLP is the only such subject measured.
- `vaultCreate` and `vaultDistribution` were seen only on a vault's own ledger. Their direction on the other side (the leader's account, a follower's account) is inferred, not measured. Decision 2 limits what a wrong guess can do.
- No recorded account is floored, so the audit page of a floored record is no longer covered by Playwright. A unit test renders it from a made-up record.
- A daily copy made by method 1.1.0 is not used as a fallback row on a 2.0.0 board, and `pnpm snapshot --verify` checks a copy against the method version the copy itself states.
