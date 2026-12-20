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
| `userNonFundingLedgerUpdates` | Deposits, withdrawals, transfers, liquidations: reconciliation and the event timeline | 500 items per response **[Plan]** |
| `candleSnapshot` (BTC, `1d`) | The BTC comparison | Most recent 5,000 candles **[Plan]** |
| `userRole` | Classifying an address before auditing | One call per address **[Proposed]**, see [ADR 0012](../adr/0012-address-resolution.md) |

## Response shapes **[Measured]**

Observed on 2026-12-20. The fetch layer validates every response against a schema and fails loudly on a mismatch, because these shapes are observations, not a contract.

### `portfolio`

Request: `{"type":"portfolio","user":"<address>"}`.

Response: an array of `[windowName, window]` pairs for `day`, `week`, `month`, `allTime`, `perpDay`, `perpWeek`, `perpMonth`, `perpAllTime`.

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

- `followers` held 100 rows for HLP, one of them with `user: "Leader"` rather than an address. The list is therefore not a reliable follower count.

### `userFillsByTime`

Request: `{"type":"userFillsByTime","user":"<address>","startTime":<ms>}`.

Fill fields seen: `closedPnl`, `coin`, `crossed`, `dir`, `fee`, `feeToken`, `hash`, `oid`, `px`, `side`, `startPosition`, `sz`, `tid`, `time`, `twapId`. Results were in ascending time order.

- `dir` values seen: `Open Long`, `Open Short`, `Close Long`, `Close Short`, `Buy`, `Sell`, `Settlement`, `Spot Dust Conversion`, `Merge Outcome`.
- `builderFee` was absent from all 838 fills sampled; the plan sums `fee (+ builderFee)`, so treat it as optional.
- `feeToken` exists, so a fee is not always in USDC. See [metrics](03-metrics.md#fees-paid).

### `userFunding`

Item: `{ time, hash, delta: { type: "funding", coin, usdc, szi, fundingRate, nSamples } }`. 500 items came back for `startTime: 0`.

### `userNonFundingLedgerUpdates`

Item: `{ time, hash, delta: { type, ... } }`. Types seen on one account: `deposit`, `withdraw`, `send`, `accountClassTransfer`, `cStakingTransfer`, `spotGenesis`, `spotTransfer`, `vaultDeposit`, `vaultWithdraw`. Liquidation entries were not present on that account, so their shape is unverified.

### `candleSnapshot`

Request: `{"type":"candleSnapshot","req":{"coin":"BTC","interval":"1d","startTime":0,"endTime":<ms>}}`.

Returned 2,315 daily candles, the first dated 2020-08-19. Fields: `t` (open time), `T` (close time), `o`, `h`, `l`, `c`, `v`, `n`, `i`, `s`.

### `userRole`

Request: `{"type":"userRole","user":"<address>"}`. Returned `{"role":"vault"}` for the HLP vault and `{"role":"missing"}` for a never-used address. The response for an agent wallet has not been observed.

## Not yet verified

Carried into [open questions](08-open-questions.md):

- Whether cumulative PnL in `portfolio` includes funding and fees. **[Plan, day-1 check]**
- Whether the `allTime` series starts at the account's first trade. **[Plan, day-1 check]**
- The 10,000-fill cap and the 2,000-per-response page size (taken from the plan, not hit in measurement).
- Rate limits: none are published for the info endpoint. **[Plan]**
- The `userRole` response for an agent wallet and for a sub-account.

## Fetch layer rules

1. **Paging.** Time-range endpoints page forwards: the last returned timestamp is the next `startTime`. **[Plan]**
   - Because that boundary is inclusive, drop repeats by identity: `tid` for fills; `(time, coin)` for funding; `(time, hash, delta.type)` for ledger updates. **[Proposed]**
   - If a page returns nothing new, advance `startTime` by 1 ms; stop on an empty page or a page shorter than the page size. **[Proposed]**
2. **Fill cap.** Keep at most the 10,000 most recent fills and record when the cap was hit. **[Plan]**
3. **Caching.** Cache every response: 10 minutes for live audits, permanently for the frozen snapshot. **[Plan]** See [ADR 0008](../adr/0008-caching-and-rate-limits.md).
4. **Back off on 429.** **[Plan]** Retry with exponential backoff and jitter, at most 4 attempts, then surface a rate-limit error. **[Proposed]**
5. **Timeouts.** 10 seconds per request. **[Proposed]**
6. **Validation.** Every response is parsed against a schema; a mismatch is an upstream error, never a silently wrong figure. **[Proposed]**
7. **Addresses** are validated as `0x` plus 40 hex characters and lower-cased before use. **[Proposed]**
8. **Coin names** vary: spot coins appear as `@<index>` and some perps carry a dex prefix (`xyz:XYZ100`). v1 audits the account as a whole and uses coin names only for the trade list. **[Plan]**

## Request budget per live audit **[Proposed]**

| Call | Count |
| --- | --- |
| `userRole` | 1 |
| `portfolio` or `vaultDetails` | 1 |
| `userFillsByTime` | up to 5 pages (10,000 fills) |
| `candleSnapshot` | 1, shared across all audits through the cache |
| `userFunding` | up to 20 pages, over the fills window only, for the reconciliation step |
| `userNonFundingLedgerUpdates` | only if the event timeline ships (third in the cut order) |

Funding is bounded on purpose: an account holding several positions accrues funding hourly per coin, so its full funding history can run to tens of thousands of items.
