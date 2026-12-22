# 4. Report JSON, verdict and hashing

Tags are explained in the [docs index](../README.md).

The engine's one output is a report. The snapshot script and the live route produce the same report JSON, so a live audit and a leaderboard row for the same address and dates agree to the decimal. **[Plan]**

## 4.1 Determinism rules

"Same inputs give a byte-identical report on two runs" is the day-3 check. **[Plan]** To make it hold:

1. The report is a pure function of the fetched inputs. It contains **no wall-clock time**: its `asOf` is the timestamp of the last reading. **[Proposed]**
2. Arithmetic uses IEEE-754 doubles with `+ − × ÷` only (no `pow`, `exp`, `log`), in a fixed order of operations. **[Proposed]**
3. Derived figures are rounded to 6 decimals **[Plan]** with `Number(x.toFixed(6))`; negative zero becomes `0`. **[Proposed]**
4. Raw API values that are copied into the report stay as the decimal strings the API returned. **[Proposed]**
5. Canonical form: UTF-8, object keys sorted by code point, no insignificant whitespace, arrays in defined order, numbers as `JSON.stringify` prints them. **[Proposed]**

See [ADR 0007](../adr/0007-report-hashing.md).

## 4.2 Hashes

| Hash | Over what | Where it appears |
| --- | --- | --- |
| `inputsHash` | SHA-256 of the canonical JSON of the raw inputs (every API response a figure is built from, after paging and de-duplication). Since method 1.1.0 this includes the ledger, which the return index (since 2.0.0) and the event timeline are built from. Since 2.2.0 it includes a vault's follower list ([ADR 0032](../adr/0032-vault-follower-count.md)). Since 2.4.0 it leaves out the perps-only windows of the portfolio ([ADR 0034](../adr/0034-perp-windows-dropped.md)). **[Proposed]** ([ADR 0023](../adr/0023-event-timeline.md)) | Inside the report **[Plan: "each report carries a hash of its inputs"]** |
| Report hash | SHA-256 of the canonical report bytes, which are exactly the downloadable file | On the audit page next to the download, and in the `X-Report-SHA256` response header **[Plan: "downloadable JSON report with its SHA-256 hash"]** |
| Snapshot hash | SHA-256 of the canonical leaderboard snapshot file | On `/leaderboard`, on `/method`, and in the repo **[Plan; "site and repo only" Decided]** |

A report hash cannot sit inside the file it hashes, which is why it travels beside the file.

## 4.3 What the report embeds **[Proposed]**

The plan says the report JSON lets anyone recompute the figures. Re-fetching later does not reproduce the inputs, because `allTime` readings are resampled as an account ages **[Measured]**. So the report embeds the inputs the return-index figures were built from:

- the stitched readings;
- the BTC daily closes for the window.

Fills are not embedded (up to 10,000 of them). They are covered by `inputsHash`, and the report gives their count, time range and whether the cap was hit.

## 4.4 Shape

Field names are final for `schemaVersion: 8` once this spec is accepted. Version 8 added `record.pnlBeforeStartUsd`, `record.pnlSkippedUsd`, `verdict.dollarLineId` and the flags `pnl_before_record` and `pnl_in_skipped_steps` ([ADR 0037](../adr/0037-pnl-outside-return.md)). Version 2 added `timeline`. Version 3 added the flag `flows_estimated` and renamed `steps_skipped_zero_value` to `steps_skipped_low_capital` ([ADR 0026](../adr/0026-flow-adjusted-return.md)). Version 4 added `funding` ([ADR 0030](../adr/0030-funding-figure.md)). Version 5 added `followers` and `followersCapped` to `subject.vault` ([ADR 0032](../adr/0032-vault-follower-count.md)). Version 6 replaced `feesNonUsdcFillCount` with `feesOtherTokensUsd`, `feesOtherTokensFillCount` and `feesUnconvertedFillCount` ([ADR 0033](../adr/0033-fees-in-other-tokens.md)). Version 7 added `timeline.eventsGap` ([ADR 0035](../adr/0035-timeline-latest-events.md)). Ratios are fractions. Times are integer milliseconds UTC. `null` means "not computable", with a matching entry in `flags`.

```jsonc
{
  "schemaVersion": 7,
  "methodVersion": "2.5.0",
  "asOf": 1797742831028,
  "inputsHash": "<sha256 hex>",

  "subject": {
    "address": "0x…",                // lower case
    "kind": "account",               // "account" | "vault"
    "vault": null                    // for a vault: { "name", "leader", "description",
                                     //   "followers": 10,          listed holders with a share; null if no list came
                                     //   "followersCapped": false } true when the list was full (100 rows)
  },

  "record": {
    "start": 1719439920068,          // first reading with positive account value
    "end": 1797742831028,
    "days": 906.284851,
    "readings": 142,
    "medianGapHours": 336.0,
    "maxGapHours": 338.03,
    "dailyResolutionFrom": 1795132021942,
    "includesBtcFall20": true,
    "shortRecord": false,
    "shortRecordReasons": [],        // "under_30_days" | "under_20_closing_fills"
    "pnlBeforeStartUsd": -6773.1,    // PnL from before the first reading: in profitUsd, not in the return (ADR 0037); or null
    "pnlSkippedUsd": 0               // PnL in the skipped steps, likewise; or null
  },

  "figures": {
    "return": 0.12,
    "profitUsd": 14321.4,
    "btcReturn": 0.3,
    "vsBtc": -0.18,
    "worstDrop": 0.31,
    "daysUnderwater": 88.5,
    "worstWeek": { "value": -0.09, "from": 0, "to": 0 },        // or null
    "worstPeriod": { "value": -0.21, "from": 0, "to": 0 },
    "riskAdjustedReturn": 0.387097                               // or null
  },

  "trades": {
    "fillsCount": 838,
    "fillsCapped": false,
    "fillsFrom": 0,
    "fillsTo": 0,
    "closingFills": 412,
    "winRate": 0.56068,
    "luckCheck": 0.41,               // or null
    "feesUsd": 1203.5,               // every fee that could be valued in dollars (ADR 0033)
    "feesOtherTokensUsd": 0.73,      // the part of feesUsd not paid in USDC
    "feesOtherTokensFillCount": 12,
    "feesUnconvertedFillCount": 0    // fills whose fee could not be valued; not in feesUsd
  },

  "funding": {                       // ADR 0030; already inside the PnL
    "netUsd": -11645.53904,          // received minus paid; null when there is no fill to read it from
    "count": 288,
    "from": 1787011200000,           // or null
    "to": 1797627600041,             // or null
    "capped": false                  // true when the funding budget ran out
  },

  "reconciliation": {
    "status": "not_checked",         // "ok" | "mismatch" | "not_checked"
    "expectedUsd": null,
    "observedUsd": null
  },

  "timeline": {                      // ADR 0023; no figure is built from it
    "eventsCount": 31,               // ledger events read
    "eventsFrom": 0,                 // null when there are none
    "eventsTo": 0,
    "eventsCapped": false,           // true: the budget ran out, these are not all of them
    "eventsGap": null,               // [from, to] when the earliest and the latest were read and nothing between (ADR 0035)
    "totals": {                      // all ten kinds, always present
      "deposit": { "count": 10, "usd": 227997.89 },
      "other": { "count": 1, "usd": null }                       // null: no event of the kind carries an amount
      // withdrawal, transfer_in, transfer_out, vault_deposit, vault_withdrawal,
      // follower_deposit, follower_withdrawal, liquidation
    },
    "events": [[1786955362858, "deposit", "deposit", 9999.794318]]  // t, kind, Hyperliquid's type, usd or null; the latest 50, oldest first
  },

  "flags": [
    // { "code": "steps_skipped_low_capital", "count": 1 }
    // { "code": "flows_estimated", "count": 3 }
    // { "code": "step_floored", "count": 1 }
    // { "code": "fills_capped" }
    // { "code": "stitch_window_skipped", "window": "week" }
    // { "code": "no_positive_closed_pnl" }
    // { "code": "fills_start_mid_position", "count": 1 }
    // { "code": "no_closing_fills" }
    // { "code": "zero_worst_drop" }
    // { "code": "worst_week_not_available" }
    // { "code": "btc_not_available" }
    // { "code": "not_computable" }
  ],

  "verdict": { "templateId": "gain_behind_btc", "dollarLineId": null, "text": "…" },   // dollarLineId: "dollar_loss" | "dollar_profit" | null

  "series": {
    "readings": [[1719439920068, "14321.395991", 14319.80268, 1.0]],    // t, accountValue (raw string), pnl (allTime basis, number), index
    "btcDailyCloses": [[1719446400000, "61000.0"]]                        // candle close time, close
  }
}
```

The numbers above illustrate the shape only.

Flags are sorted by `code`, then by `window`. Every flag code has a plain-English line on the method page.

Rules added while building the engine **[Proposed]**:

- `series.readings` holds the record only (from the first positive reading). `pnl` is a number, not a raw string, because spliced windows are rebased onto the `allTime` basis; it is rounded to 6 decimals, and the return index is computed from these rounded values, so a reader recomputes the same index from the file.
- `series.btcDailyCloses` runs from the candle that prices the record start to the candle that prices its end.
- Figures are computed from unrounded intermediate values and rounded once, on output.
- When no reading has a positive account value, or fewer than two readings remain, the return-index figures and the `record` dates are `null`, the flag is `not_computable`, and the record counts as short.
- When any step is floored, the return-index figures are `null` and the flags are `step_floored` and `not_computable`; the record dates, profit, BTC return, trade figures and the embedded readings are kept. **[Decided]** ([ADR 0018](../adr/0018-floored-records-not-computable.md))
- Every `null` figure has a flag: `zero_worst_drop` (risk-adjusted return), `worst_week_not_available`, `btc_not_available`, `no_closing_fills` (win rate), `no_positive_closed_pnl` (luck check).
- `trades.fillsFrom` and `trades.fillsTo` are `null` when there are no fills.

## 4.5 Verdict **[Plan]** ([ADR 0009](../adr/0009-templated-verdict.md))

One sentence at the top of the audit page, produced from a template, never LLM text. The plan's example:

> "Made 12% after fees since March, against 30% for holding BTC, and fell 31% from its high along the way."

Rules:

- Templates live in one file of data (id, condition, sentence with named slots). Wording is Priyansh's (day 2). **[Plan]**
- Template choice is a pure function of the figures, so it is covered by the report hash.
- A template only describes the past. A lint test rejects any template containing recommendation wording. The banned list is Priyansh's, of 2026-12-22: safe, guaranteed, risk-free, recommended, best, top pick, should, buy, sell, invest, copy this, can't lose. **[Decided]** Each is matched as a whole word or phrase, in any case. A second test applies the list to every other string in `src/content`, where "best trades" (the luck check, the plan's text) and "spot buy" (a kind of fill) are allowed as descriptions. **[Proposed]** A few words that predict or accuse (will, expect, expected, scam, fraud, rug) are rejected in verdicts too; that list is the developer's. **[Proposed]**
- Cases that need a template **[Proposed list; wording pending]**: gain ahead of BTC; gain behind BTC; loss; index floored to zero; short record; figures not computable.
- A second sentence follows the template's when the return and the dollar profit disagree in sign: the sentence says "Made" and the profit is a loss, or says "Lost" and it is a gain. It gives the dollar figure in whole dollars and says why the two differ. `dollarLineId` names it. Compared in whole dollars; no line without a return. **[Decided by Priyansh, 2026-12-22; details Proposed; wording pending]** ([ADR 0037](../adr/0037-pnl-outside-return.md))
- The phrase "after fees" may be used: the day-1 check confirmed that `portfolio` PnL is net of fees and funding **[Measured]**. It also includes unrealised PnL. The audit page says so in a line under the verdict, outside the report's bytes **[Decided by Priyansh, 2026-12-22, that it is said; where is Proposed]** (open question 22).

## 4.6 Versioning **[Proposed]**

- `schemaVersion` changes when the shape changes.
- `methodVersion` changes when any definition or constant changes. Every change is listed in a public changelog on the method page, which is also where corrections after a dispute go. **[Plan: "Corrections go in a public changelog"]**
