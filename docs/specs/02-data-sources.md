# 2. Data sources

Tags are explained in the [docs index](../README.md).

All data comes from one public endpoint, `POST https://api.hyperliquid.xyz/info`, JSON body, no API key. **[Plan]**

## Request types

| Type | Used for | Limits |
| --- | --- | --- |
| `portfolio` | Account value and cumulative PnL history: the return index | One call per address **[Plan]** |
| `vaultDetails` | Vault name, leader, description, followers, the same portfolio series | One call per vault **[Plan]** |
| `userFillsByTime` | Trades: luck check, win rate, fees | 2,000 fills per response; only the 10,000 most recent fills exist **[Plan]** |
| `userFunding` | Funding paid and received | 500 items per response **[Plan]**, confirmed **[Measured]** |
| `userNonFundingLedgerUpdates` | Deposits, withdrawals, transfers, liquidations: reconciliation and the event timeline | 500 items per response **[Plan]**; pages of 2,000 were returned **[Measured]** |
| `candleSnapshot` (BTC, `1d`) | The BTC comparison | Most recent 5,000 candles **[Plan]** |
| `userRole` | Classifying an address before auditing | One call per address, see [ADR 0012](../adr/0012-address-resolution.md) |

## Response shapes **[Measured]**

Observed on 2026-12-20. The fetch layer validates every response against a schema and fails loudly on a mismatch, because these shapes are observations, not a contract.

### `portfolio`

Request: `{"type":"portfolio","user":"<address>"}`.

Response: an array of `[windowName, window]` pairs for `day`, `week`, `month`, `allTime`, `perpDay`, `perpWeek`, `perpMonth`, `perpAllTime`. The audit keeps the first four and drops the `perp` ones ([ADR 0034](../adr/0034-perp-windows-dropped.md)).

Each window: `{ accountValueHistory: [[tsMs, "decimal"], ...], pnlHistory: [[tsMs, "decimal"], ...], vlm: "decimal" }`.

- Values are decimal strings; timestamps are integer milliseconds.
- `accountValueHistory` and `pnlHistory` had identical timestamps in every window checked (4 accounts).
- `pnlHistory` starts at `0.0` in every window: it is PnL since the window's start, not since the account's start.
- All four non-perp windows ended at the same timestamp, and where a coarser and a finer window shared a timestamp, their PnL change to the end of the window agreed to the cent (1 account checked: the HLP vault).

Reading spacing, by window:

| Window | Account age | Readings | Typical gap | Largest gap |
| --- | --- | --- | --- | --- |
| `allTime` | 31 days | 46 | 22 hours | 26 hours |
| `allTime` | 479 days | 73 | 7 days | 7.1 days |
| `allTime` | 1,109 days | 84 | 14 days | 14.1 days |
| `allTime` | 1,320 days (HLP) | 105 | 14 days | 14.1 days |
| `month` | any | 44 to 49 | 10 to 22 hours | 26 hours |
| `week` | HLP | 65 | 2.9 hours | 5.6 hours |
| `day` | HLP | 33 | 33 minutes | 2.1 hours |

So `allTime` is not daily: its spacing grows with account age. This drives [ADR 0004](../adr/0004-stitched-history-resolution.md).

Other observations:

- The first `allTime` reading can have account value `0.0`.
- One account showed a single-step PnL fall about 16 times its previous account value. See [ADR 0003](../adr/0003-return-index.md).
- A never-used address does not return an empty array: it returns the eight windows filled with `0.0` readings.
- A malformed address returns HTTP 422.

### `vaultDetails`

Request: `{"type":"vaultDetails","vaultAddress":"<address>"}`.

Fields seen: `name`, `vaultAddress`, `leader`, `description`, `portfolio` (same eight windows as above), `apr`, `followerState`, `leaderFraction`, `leaderCommission`, `followers`, `maxDistributable`, `maxWithdrawable`, `isClosed`, `relationship`, `allowDeposits`, `alwaysCloseOnWithdraw`.

- `followers` held 100 rows for HLP, one of them with `user: "Leader"` rather than an address. Measured again on 2026-12-21 on the 17 listed vaults: every list has exactly one "Leader" row, none has more than 100 rows (six have exactly 100), and lists that are not full keep followers who have withdrawn everything, with an equity of zero. The list is therefore an exact count below 100 rows and a lower bound at 100. ([ADR 0032](../adr/0032-vault-follower-count.md))

### `userFillsByTime`

Request: `{"type":"userFillsByTime","user":"<address>","startTime":<ms>}`.

Fill fields seen: `closedPnl`, `coin`, `crossed`, `dir`, `fee`, `feeToken`, `hash`, `oid`, `px`, `side`, `startPosition`, `sz`, `tid`, `time`, `twapId`. Results were in ascending time order.

- `dir` values seen: `Open Long`, `Open Short`, `Close Long`, `Close Short`, `Buy`, `Sell`, `Settlement`, `Spot Dust Conversion`, `Merge Outcome`.
- `builderFee` is optional: absent from most fills, present on 46 of 1,231 fills across two accounts in the second pass. Where present, `fee` already includes it. See [day-1 measurements](#day-1-measurements-measured).
- Other fields seen in the second pass: `cloid` (optional), `liquidation` (optional object: `liquidatedUser`, `markPx`, `method`). `fee` can be negative (a rebate). `dir` also takes `Auto-Deleveraging`. Fee tokens seen besides `USDC`: `HYPE`, `PURR`, `UBTC`, `UETH`, `USOL`, `USDE`, `USDH`.
- `feeToken` exists, so a fee is not always in USDC. See [metrics](03-metrics.md#fees-paid).

### `userFunding`

Item: `{ time, hash, delta: { type: "funding", coin, usdc, szi, fundingRate, nSamples } }`. 500 items came back for `startTime: 0`.

### `userNonFundingLedgerUpdates`

Item: `{ time, hash, delta: { type, ... } }`. Types seen on one account: `deposit`, `withdraw`, `send`, `accountClassTransfer`, `cStakingTransfer`, `spotGenesis`, `spotTransfer`, `vaultDeposit`, `vaultWithdraw`. Second pass, further types: `internalTransfer`, `subAccountTransfer`, `vaultCreate`, and `liquidation` (`liquidatedNtlPos`, `accountValue`, `leverageType`, `liquidatedPositions: [{coin, szi}]`). A page held 2,000 items, not 500.

### `candleSnapshot`

Request: `{"type":"candleSnapshot","req":{"coin":"BTC","interval":"1d","startTime":0,"endTime":<ms>}}`.

Returned 2,315 daily candles, the first dated 2020-08-19. Fields: `t` (open time), `T` (close time), `o`, `h`, `l`, `c`, `v`, `n`, `i`, `s`.

### `userRole`

Request: `{"type":"userRole","user":"<address>"}`. All five roles observed:

| Address kind | Response |
| --- | --- |
| Account | `{"role":"user"}` |
| Vault (including HLP's child vaults) | `{"role":"vault"}` |
| Never used | `{"role":"missing"}` |
| Agent (API) wallet | `{"role":"agent","data":{"user":"<master address>"}}` |
| Sub-account | `{"role":"subAccount","data":{"master":"<master address>"}}` |

An agent wallet's `portfolio` is all zeros and it has no fills. A sub-account has its own `portfolio` series and is audited as an account. These match Hyperliquid's published documentation.

## Day-1 measurements **[Measured]**

Taken on 2026-12-20 with `pnpm reconcile` (`scripts/reconcile.ts`) on three accounts and one vault whose fills could be paged to the end. They answer open questions 1 to 4.

| | Account A `0xc410…7fa9` | Account B `0xb865…8980` | Account C `0xc965…c698` | Vault `0x8b82…47b8` |
| --- | --- | --- | --- | --- |
| Markets | perps only | perps, a few spot buys | spot and perps | perps only |
| Window (first fill to last reading) | 284 days | 125 days | 726 days | 178 days |
| Fills / funding items | 3,698 / 313 | 728 / 288 | 503 / 470 | 654 / 905 |
| Σ closed PnL | −19,862.12 | 57,867.92 | 43,367.41 | −93,228.41 |
| Σ fees (USDC) | 3,667.23 | 606.90 | 280.02 | 725.55 |
| Σ funding | 2,724.52 | −11,645.54 | 3,518.50 | −4,798.33 |
| Expected = closed − fees + funding | −20,804.83 | 45,615.48 | 46,605.89 | −98,752.29 |
| Observed change in `allTime` PnL | 30,797.51 | 42,322.85 | 13,466.38 | −101,853.67 |
| Residual = observed − expected | 51,602.34 | −3,292.63 | −33,139.51 | −3,101.38 |
| Unrealised PnL on open positions at the time | 51,589.87 | 0 | −8,740.00 (perps only) | −3,037.79 |
| Left unexplained | 12.47 | −3,292.63 | see below | −63.59 |

### 1. What cumulative PnL contains

`portfolio` PnL is **net of fees, includes funding, and includes unrealised PnL** on open positions (marked to market).

- Account A and the vault reconcile to within 0.05% of their PnL once unrealised PnL is added: 12.47 on 30,797.51 and 63.59 on 101,853.67. Leaving out fees would open a gap of 3,667 and 726; leaving out funding, 2,725 and 4,798. The small remainder is the few seconds between the last reading and the positions request.
- Without unrealised PnL the formula `closed − fees + funding` is off by the whole open-position PnL (51,602 for account A, more than its realised result). The check in spec 03.7 therefore cannot pass for any account holding a position unless open positions are fetched too.
- **Account B does not reconcile, and the cause is known:** its first BTC fill is a `Close Long` with `startPosition` 1.0. The 1 BTC long entered the account without any fill, so its closed PnL is measured from an entry price the PnL series never saw. `scripts/reconcile.ts` now reports every coin whose first retrievable fill starts from a non-zero position.
- **Account C does not reconcile, and the causes are known:** (a) it holds spot tokens, most of which arrived by transfer (238 `spotTransfer` entries), and their change in value is in `allTime` PnL but in no fill; (b) its `perpAllTime` PnL moved in January and February 2025 (account value 48,207.96 after a deposit, then 43,542.97, then 46,933.30) while its first retrievable perp fill is dated 2025-11-17, so older perp fills are missing from `userFillsByTime` although older spot fills are returned. Restricted to perps and to the period after the first perp fill, the remainder is 394 on 35,356 (1.1%).
- Positions on builder-deployed dexes (coins such as `xyz:CL`, `hyna:BTC`) are part of `portfolio` PnL and their funding is part of `userFunding`.

Consequences: fills returned by the API are **not guaranteed to be the account's full trade history**, even far below 10,000 fills. Trade-level figures describe the retrievable fills.

### 2. Where the `allTime` series starts

It does not start at the first trade. In all four cases the first `allTime` reading is a zero anchor (account value `0.0`, PnL `0.0`) and the next reading follows exactly one hour later.

| | First ledger event | First fill | First reading (zero anchor) | Fills before the anchor |
| --- | --- | --- | --- | --- |
| Account A | 2026-03-11 07:24 | 2026-03-11 07:27 | 2026-03-11 22:02 | 18 |
| Account B | 2026-08-17 08:29 | 2026-08-17 08:36 | 2026-08-19 21:02 | 1 |
| Account C | 2024-11-30 10:13 | 2024-12-24 10:30 | 2024-12-04 21:26 | 0 |
| Vault | 2026-06-25 14:56 | 2026-06-25 14:57 | 2026-07-01 21:10 | 566 of 654 |

The anchor sits 0.6 to 6.3 days after the account's first activity. PnL made before the anchor is not lost: account A and the vault only reconcile when fills from before the anchor are counted, so that PnL is inside the PnL of the second reading. It has no account value to divide by, so it cannot enter the return index.

### 3. Stitching identity

Holds exactly on all four. Every window ended at the same timestamp. At every timestamp shared by two windows (allTime/month 3 to 19 shared, allTime/week 2 to 7, allTime/day 1 to 2, month/week 20 to 21, month/day 4, week/day 13) the PnL change to the end agreed to 0.000000 and the account values were identical strings.

### 4. `userRole`

See the [`userRole`](#userrole) table above: agent wallets are identified and the response names the master account; sub-accounts are identified and are auditable.

### Fill paging **[Measured]**

- `userFillsByTime` with `startTime: 0` returns the **oldest** retrievable fills first, 2,000 per page.
- Paging forward does not stop at 10,000: 28,372 fills were paged for one account (`0x85ec…2052`, 15 pages).
- Adding `endTime` still returns the earliest 2,000 fills in the range. Measured on 2026-12-21: the same holds for `userNonFundingLedgerUpdates`, where `endTime` is an inclusive bound and `startTime` is required ([ADR 0035](../adr/0035-timeline-latest-events.md)). `userFills` returns the most recent 2,000 with no paging.
- Hyperliquid's documentation says "only the 10000 most recent fills are available"; that was not what forward paging showed.

So a 5-page budget starting from 0 holds the *oldest* 10,000 retrievable fills of a busy account, not the most recent 10,000 the plan asks for. What is kept is decided in [ADR 0014](../adr/0014-fill-coverage.md).

### Fees **[Measured]**

On all 46 fills carrying a `builderFee`, `fee ≥ builderFee`, and the median fee rate was 0.0586% of notional against a builder rate of 0.0500% (fills without a builder fee: 0.003% to 0.015%). So `fee` already includes `builderFee`, and summing both would count the builder fee twice. See [ADR 0015](../adr/0015-fees-are-the-fee-field.md).

### Rate limits

Hyperliquid documents an aggregated limit of 1,200 weight per minute per IP. `userRole` weighs 60, most other info requests 20, with extra weight per 20 items returned for `userFillsByTime` and `userFunding` and per 60 items for `candleSnapshot` (the exact extra weight is not published). HTTP 429 was hit in measurement at roughly two requests a second on fill pages. The scripts therefore space requests 1.5 seconds apart. A live audit that uses its full page budget (5 fill pages, 20 funding pages) is likely to exceed one minute's allowance on its own. Open question 5.

## Not yet verified

- The exact extra rate-limit weight per returned item.
- Why older perp fills are missing for account C (retention by age is a guess, not a finding).
- Liquidation and builder-dex behaviour beyond the accounts above.

## Fetch layer rules

1. **Paging.** Time-range endpoints page forwards: the last returned timestamp is the next `startTime`. **[Plan]**
   - Because that boundary is inclusive, drop repeats by identity: `tid` for fills; `(time, coin)` for funding; `(time, hash, delta.type)` for ledger updates. **[Proposed]**
   - If a page returns nothing new, advance `startTime` by 1 ms; stop on an empty page or a page shorter than the page size. **[Proposed]**
2. **Fill budget.** Page forward from time 0 up to the caller's page budget (5 pages live, 100 for the snapshot) and record whether the end was reached. **[Decided]** ([ADR 0014](../adr/0014-fill-coverage.md)) This replaces the plan's "10,000 most recent fills", which the API cannot serve.
3. **Caching.** Cache every response: 10 minutes for live audits, permanently for the frozen snapshot. **[Plan]** See [ADR 0008](../adr/0008-caching-and-rate-limits.md).
4. **Back off on 429.** **[Plan]** Retry with exponential backoff and jitter, at most 4 attempts, then surface a rate-limit error. **[Proposed]** The site also keeps one allowance of 1,200 weight a minute for each server process: a request waits for it, and one that would wait past its audit's deadline is not sent and surfaces the same error. **[Proposed]** ([ADR 0027](../adr/0027-shared-weight-budget.md))
   A body that is not JSON is asked for again up to 3 times, with the same backoff, then surfaces an upstream error. **[Decided by Priyansh, 2026-12-22]** ([ADR 0038](../adr/0038-non-json-retry-and-carry-over.md))
5. **Timeouts.** 10 seconds per request. **[Proposed]**
6. **Validation.** Every response is parsed against a schema; a mismatch is an upstream error, never a silently wrong figure. **[Proposed]**
7. **Validation is loose on extra fields.** Objects keep fields the product does not use, so the raw inputs stay raw and a new upstream field is not an outage; a missing or malformed field that a figure depends on is an error. Each `portfolio` window must have matching, increasing timestamps in its two series. **[Proposed]**
8. **Addresses** are validated as `0x` plus 40 hex characters and lower-cased before use. **[Proposed]**
9. **BTC candles** are requested up to the end of the current UTC day, so the request is identical all day and one cached response serves every audit. **[Proposed]**
10. **Coin names** vary: spot coins appear as `@<index>` and some perps carry a dex prefix (`xyz:XYZ100`). v1 audits the account as a whole and uses coin names only for the trade list. **[Plan]**

## Request budget per live audit **[Proposed]**

| Call | Count |
| --- | --- |
| `userRole` | 1 |
| `portfolio` or `vaultDetails` | 1 |
| `userFillsByTime` | up to 5 pages (10,000 fills) |
| `candleSnapshot` | 1, shared across all audits through the cache |
| `userFunding` | up to 20 pages, over the fills window only, for the reconciliation step |
| `userNonFundingLedgerUpdates` | up to 5 pages (10,000 events), for the event timeline ([ADR 0023](../adr/0023-event-timeline.md)); past that, up to 2 more pages over the last 7 days ([ADR 0035](../adr/0035-timeline-latest-events.md)) |

Funding is bounded on purpose: an account holding several positions accrues funding hourly per coin, so its full funding history can run to tens of thousands of items.
