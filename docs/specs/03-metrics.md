# 3. Metrics

Tags are explained in the [docs index](../README.md).

Every figure is computed the same way for every address. **[Plan]** The engine functions in this spec are pure: the same inputs always give the same outputs.

## 3.1 The readings series

The headline figures use the non-perp windows of `portfolio` (`allTime`, `month`, `week`, `day`), which cover the account as a whole. **[Plan: "v1 audits the account as a whole"]** For a vault, the series comes from `vaultDetails.portfolio`. **[Decided]** ([ADR 0010](../adr/0010-vault-subject.md))

The plan also names `perpAllTime`. No figure is defined on it, and since method 2.4.0 the four perps-only windows are not kept in the inputs. **[Decided]** by the handover for milestone 7 ([ADR 0034](../adr/0034-perp-windows-dropped.md))

### Stitching **[Decided]** ([ADR 0004](../adr/0004-stitched-history-resolution.md))

`allTime` readings get coarser as an account ages (up to 14 days apart), so the engine splices in the finer windows for recent history.

Each reading is `(t, accountValue, pnl)`, with `pnl` put on the `allTime` basis:

```
pnl_allTime(t) = pnl_window(t) + (pnl_allTime(end) − pnl_window(end))
```

Procedure:

1. Start with the `allTime` readings.
2. For `month`, then `week`, then `day`: let `T` be the window's first timestamp. Drop every reading at or after `T` from the series so far, then append the window's readings, rebased as above.
3. The result is strictly increasing in time.

Precondition: a window is spliced only if its last timestamp equals the `allTime` last timestamp. Otherwise it is skipped and the report carries the flag `stitch_window_skipped`. **[Proposed]** The matching end timestamps and the rebasing identity were confirmed on one account **[Measured]** and must be re-confirmed on 3 accounts as part of the day-1 check.

### Stated resolution

The report states how far apart its readings are: the median and largest gap over the whole record, and the date from which the record is at daily resolution. **[Decided]**

The **daily-resolution span** is the longest run of readings ending at the last reading in which every gap is at most 36 hours. **[Proposed]** (`month` windows showed gaps of up to 26 hours **[Measured]**; 36 hours leaves headroom. The constant is named in code and on the method page.)

## 3.2 Return index **[Plan; step formula changed by [ADR 0026](../adr/0026-flow-adjusted-return.md)]** ([ADR 0003](../adr/0003-return-index.md))

Account value moves when money is deposited or withdrawn, so every figure is built on a return index instead. For each step between two consecutive readings:

```
r_t = (PnL_t − PnL_{t−1}) / C_t
```

`C_t` is the money at work over the step **[Decided 2026-12-20: correct the step from the ledger; formula Proposed]**:

```
F_t = (AccountValue_t − AccountValue_{t−1}) − (PnL_t − PnL_{t−1})
C_t = AccountValue_{t−1} + Σ w_k × f_k + ½ × (F_t − Σ f_k)
w_k = (t − t_k) / (t − t_{t−1})
```

- `F_t` is the money moved in or out over the step. It is read from the readings and is exact.
- `f_k` at time `t_k` are the money movements in the ledger after the step's start and up to its end, positive in (`src/engine/flows.ts`; the types are listed in ADR 0026). Each counts for the share of the step it was present.
- The part of `F_t` the ledger does not date is taken to have moved halfway through the step. **[Decided 2026-12-20]**

The plan's formula divided by `AccountValue_{t−1}`. With no money moved in a step the two are the same.

Chaining `(1 + r)` gives an index that starts at 1 and ignores money moving in and out:

```
I_0 = 1,   I_t = I_{t−1} × (1 + r_t)
```

Rules for steps the formula does not cover:

| Case | Rule | Flag on the report |
| --- | --- | --- |
| `C_t < $1` | The step is skipped: `I_t = I_{t−1}`. Skipped steps are counted. **[Decided 2026-12-20]** This covers an emptied account, and a step in which more was withdrawn than it started with. | `steps_skipped_low_capital` with the count |
| Undated money over 1% of `C_t` | The step is computed and counted as estimated. **[Proposed]** | `flows_estimated` with the count |
| `r_t < −1` | The step return is floored at −1. The index goes to 0 and stays there. The report's return-index figures are then `null`. ([ADR 0018](../adr/0018-floored-records-not-computable.md)) Since ADR 0026 this means a loss larger than the money at work. | `step_floored` with the count, and `not_computable` |

The record starts at the first reading with a positive account value. Readings before it are dropped. **[Proposed]** Measured: the first `allTime` reading is a zero anchor placed up to about 6 days after the account's first trade, and PnL from before it sits in the next reading. That PnL is in profit (USD) and not in the return index. **[Decided]** ([ADR 0016](../adr/0016-profit-includes-early-pnl.md))

Known limits, stated on the method page **[Proposed wording]**:

- Inside a step the money is treated as earning evenly over time, so a deposit just before a sharp move is under- or over-counted. The coarser the readings, the larger the error.
- When the ledger read for an audit does not date the money that moved, the mid-step assumption stands in.
- A skipped step's PnL is in profit (USD) and not in the return.
- Profit (USD) and return can disagree in sign: the return is time-weighted. The verdict then carries a second sentence with the dollar figure ([spec 04.5](04-report-and-hash.md)).

Profit or loss outside the return **[Decided by Priyansh, 2026-12-22; details Proposed]** ([ADR 0037](../adr/0037-pnl-outside-return.md)): the report records the PnL from before the record's first reading (`record.pnlBeforeStartUsd`) and the PnL in the skipped steps (`record.pnlSkippedUsd`). When the size of either is more than 20% of the account value at the first reading (`PNL_OUTSIDE_RETURN_MAX_SHARE`), the report carries the flag `pnl_before_record` or `pnl_in_skipped_steps` and the record gets no leaderboard rank. The figures are still computed and shown.

## 3.3 Figures

`I_end` is the last index value. Windows run from the record start to the last reading.

| Figure | Plain English (the ⓘ text) **[Plan]** | Definition |
| --- | --- | --- |
| Return | What $100 following this account would be worth now | `I_end − 1` **[Plan]** |
| Profit (USD) | Dollars made or lost from trading | Last cumulative PnL minus first, over the whole `allTime` series, including readings before the record start **[Plan; Decided]** ([ADR 0016](../adr/0016-profit-includes-early-pnl.md)) |
| vs holding BTC | Did it beat simply holding Bitcoin over the same dates? | Return minus BTC's price change over the same window **[Plan]**; see 3.4 |
| Worst drop | The biggest fall from a high a follower would have sat through | Max drawdown of the return index: `max over t of (1 − I_t / max_{s≤t} I_s)` **[Plan]**. Measured on the stitched readings, so it is a floor: falls between readings are not seen. Reported with the reading spacing. **[Decided]** |
| Days underwater | Longest stretch spent below a previous high | Longest time, in days, from a reading that sets a running peak to the next reading at or above that peak (or to the last reading if it never recovers). Only stretches with at least one reading below the peak count, and when several readings in a row sit exactly at the peak the stretch starts at the last of them; a record that never falls has 0. Taken from reading timestamps, so its precision is the reading spacing. **[Plan definition; timestamp method and the two clarifications Proposed]** |
| Worst week | The single worst 7 days | Lowest 7-day change in the daily-close index, within the daily-resolution span only; see 3.5 **[Plan definition; span limit Decided]** |
| Worst period between readings | (ⓘ text needed from Priyansh) | Lowest single-step return over the whole record, with its two dates. Shown where the record is not at daily resolution throughout. **[Decided]** |
| Risk-adjusted return | Return earned per unit of pain | `Return ÷ Worst drop` (a Calmar-style ratio). Ranks the leaderboard. `null` when worst drop is 0. **[Plan; null rule Decided]** |
| Luck check | How much of the profit came from its 3 best trades | Sum of `closedPnl` of the top 3 closing fills ÷ total closed PnL; see 3.6 **[Plan]** |
| Win rate and trades | How often closed trades made money, and how many there were | Share of closing fills with `closedPnl > 0`; count of closing fills **[Plan]** |
| Fees paid | What trading cost | Sum of `fee` (+ `builderFee`) over fills; see 3.6 **[Plan]** |
| Funding | What holding positions earned or cost in funding payments | Sum of `usdc` over the retrieved funding payments; see 3.6 **[Proposed]** ([ADR 0030](../adr/0030-funding-figure.md)) |
| Record length | How long it has traded, and whether that includes a bad market | Record start to last reading, in days; flags whether the window includes a BTC fall of 20% or more **[Plan]** |

## 3.4 BTC comparison

Source: Hyperliquid BTC daily candles. **[Plan]**

- BTC price at a time `t` is the close of the last daily candle that closed at or before `t`. **[Proposed]** Only completed candles are used, so the figure does not move within a day and both ends are treated alike. Each end can be up to one day stale; the method page says so.
- `btcReturn = price(end) / price(start) − 1`, where start and end are the record start and the last reading.
- `vsBtc = Return − btcReturn`. **[Plan]**
- **Bad-market flag:** true when the maximum peak-to-trough fall in BTC daily closes between start and end is 20% or more. **[Plan; "peak-to-trough in daily closes" Proposed]**

## 3.5 Worst week **[Plan; span limit Decided]**

1. Take the daily-resolution span from 3.1.
2. Resample it to daily closes: for each 00:00 UTC inside the span, the index value at the last reading at or before that time. **[Plan: "resample to daily closes"; UTC Proposed]**
3. `worstWeek = min over days d of (I_d / I_{d−7} − 1)`, reported with the two dates.
4. If the span holds fewer than 8 daily closes, `worstWeek` is `null`.

The page labels the figure with the dates it covers ("worst week since 20 Nov"), because for an older account it covers only recent history. If the build slips, this figure is second in the cut order. **[Plan]**

## 3.6 Trade-level figures

Built from the fills the fetch layer retrieved: up to 10,000 for a live audit, all retrievable fills for the snapshot. The report says which period they cover and whether the budget ran out (`fills_capped`), and flags fills that start mid-position (`fills_start_mid_position`). **[Decided]** ([ADR 0014](../adr/0014-fill-coverage.md)) Everything built on the return index covers the full history. **[Plan]**

**Closing fill:** a fill whose `closedPnl` is not zero. **[Decided]** ([ADR 0005](../adr/0005-closing-fill-definition.md)) Exact break-even closes are therefore not counted.

- **Trades:** count of closing fills.
- **Summation order:** sums run over fills in the order the fetch layer returns them (ascending time), so they are reproducible. **[Proposed]**
- **Win rate:** closing fills with `closedPnl > 0` ÷ count of closing fills. `null` when the count is 0.
- **Luck check:** sum of the 3 largest `closedPnl` values among closing fills ÷ sum of `closedPnl` over all closing fills. With fewer than 3 closing fills, all of them are used. **[Plan]** When total closed PnL is zero or negative the ratio has no meaning and is `null` with the reason `no_positive_closed_pnl`. **[Proposed]**
- <a id="fees-paid"></a>**Fees paid:** sum of `fee` over all fills, not only closing fills. `builderFee` is not added, because `fee` already includes it **[Measured]**. **[Decided]** ([ADR 0015](../adr/0015-fees-are-the-fee-field.md)) Rebates are negative fees, so the figure is net. Fills carry a `feeToken` **[Measured]**: a fee in `USDC`, `USDH`, `USDT0` or `USDE` counts as that many dollars; a spot buy's fee in any other token is the coin bought and is valued at `fee × px`; any other fee is not valued, and the fill is counted in `feesUnconvertedFillCount` and left out. `feesOtherTokensUsd` and `feesOtherTokensFillCount` record the part of the total not paid in USDC. **[Proposed]** ([ADR 0033](../adr/0033-fees-in-other-tokens.md))
- <a id="funding"></a>**Funding** **[Proposed]** ([ADR 0030](../adr/0030-funding-figure.md)): sum of `delta.usdc` over every retrieved funding payment, positive when more was received than paid. Funding is read from the first retrieved fill onward, at most 10,000 payments, the earliest first; the report records the count, the dates and whether the budget ran out. With no fill, funding is not read and the figure is `null`, not zero. It is already inside the PnL **[Measured]** and is never added to the profit or the return.

## 3.7 Reconciliation **[Plan: engine step 2 and day-1 check]**

Check that the change in cumulative PnL roughly equals closed PnL minus fees plus funding over the same window. If it does not, find out why before building on it. **[Plan]**

- Window: from the first retrieved fill to the last reading.
- `expected = Σ closedPnl − Σ fees + Σ funding` over that window.
- `observed = PnL(end) − PnL(window start)`, with PnL at the window start linearly interpolated between readings. **[Proposed]**
- Result on the report: `ok`, `mismatch` or `not_checked` (for example when the funding page budget ran out).

The tolerance separating `ok` from `mismatch` is **not set yet**. The day-1 answer is in: `portfolio` PnL is net of fees and includes funding and unrealised PnL **[Measured]**, so this formula only matches when unrealised PnL is added, the fills are complete and there are no spot holdings ([evidence](02-data-sources.md#day-1-measurements-measured)). Every v1 report records the two numbers when fills and funding were paged to the end, and reports `not_checked`. **[Decided]** ([ADR 0017](../adr/0017-reconciliation-not-checked-in-v1.md))

## 3.8 Short record **[Plan]**

A record is short when its length is under 30 days **or** it has fewer than 20 closing fills. A short record shows its figures with a "short record" badge and gets no leaderboard rank.

## 3.9 Rounding **[Plan]**

Derived figures are rounded to 6 decimals in the JSON so the report hash is reproducible. Ratios are stored as fractions (0.12, not 12). The exact rounding and serialisation rules are in [report and hashing](04-report-and-hash.md).

## 3.10 Acceptance **[Plan]**

- Day 1: reading spacing measured (done, see [data sources](02-data-sources.md)); PnL reconciles with fills, fees and funding on 3 accounts.
- Day 2: figures match a hand calculation in a spreadsheet for 2 accounts.
- Day 3: the same inputs give a byte-identical report on two runs.

## 3.11 Event timeline **[Plan: named; rules Proposed]** ([ADR 0023](../adr/0023-event-timeline.md))

Not a figure. It lists what the ledger holds besides funding, to explain the account-value chart. The return index reads the same ledger to date money movements (3.2).

- Source: `userNonFundingLedgerUpdates`, paged forward from the oldest, at most 10,000 events for every caller. An address with more is read once more over its last 7 days, at most 4,000 events, and the report names the stretch not read ([ADR 0035](../adr/0035-timeline-latest-events.md)).
- Each event has a time, one of ten kinds, Hyperliquid's own type and a dollar amount or `null`. The kinds and the field each amount is read from are in ADR 0023.
- Totals by kind cover every event read. A total is `null` when no event of that kind carries an amount.
- The report lists the latest 50 events read. **[Decided]** by the handover for milestone 7.
- A missing or malformed amount is `null`; an unknown type is `other`. Neither is an error.
- No figure and no flag depends on the timeline itself. The ledger it is built from also dates the money movements of 3.2. ([ADR 0026](../adr/0026-flow-adjusted-return.md))
