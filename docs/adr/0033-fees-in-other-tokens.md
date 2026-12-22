# ADR 0033: Fees not paid in USDC are valued in dollars where the fill itself says how

- Status: Accepted for counting a fee in USDH, USDT0 or USDE as that many dollars (Priyansh, 2026-12-22: "Yes to everything else as built: … USDH/USDT0/USDE at $1"). Proposed for the rest: a spot buy's fee valued at the fill price, and leaving out what cannot be valued. Built on Sagar's instruction of 2026-12-21, "build the fees not paid in USDC".
- Date: 2026-12-21
- Source: open question 6. Changes the last sentence of [ADR 0015](0015-fees-are-the-fee-field.md).

## Context

Fees paid summed only fees whose `feeToken` was `USDC`. A fill with any other fee token was counted and left out, so the figure was too low for an account that buys spot or trades on a market margined in another token.

**Measured on 2026-12-21** on the recorded fills (about 5,800, of which 51 have another fee token) and on `spotMeta`:

- **A spot buy pays its fee in the coin bought.** All 35 such fills have `dir: "Buy"` and a fee token that is the base of the pair (HYPE on `@107`, UBTC on `@142`, PURR on `PURR/USDC`, and so on). A spot sell pays in the quote token.
- **The other 16 pay in a dollar token:** USDE on a perp of a builder market margined in USDE (`hyna:BTC`), and USDH on the sell of a pair quoted in USDH.
- **Every one of the 362 spot pairs is quoted in USDC (345), USDH (11), USDT0 (5) or USDE (1).** So the price of a spot fill is always in a dollar token.

## Decision

1. **A fee paid in USDC, USDH, USDT0 or USDE counts as that many dollars** (`DOLLAR_FEE_TOKENS`). The peg is assumed, not checked.
2. **A spot buy's fee in any other token is valued at the fill's own price:** `fee × px`. The fee token is the coin bought, and the price is in a dollar token.
3. **Any other fee is not valued.** The fill is counted and left out of the total, as before. Nothing is guessed.
4. **The report says what was converted:** `trades.feesOtherTokensUsd` and `trades.feesOtherTokensFillCount` are the part of `feesUsd` not paid in USDC; `trades.feesUnconvertedFillCount` replaces `feesNonUsdcFillCount`.
5. **No new request.** Everything comes from the fill. `spotMeta` was read once to establish the rules and is not part of an audit.
6. **The reconciliation numbers are unchanged:** they still use fees paid in USDC, as measured on day 1 ([ADR 0017](0017-reconciliation-not-checked-in-v1.md)).
7. **Report schema 6, method version 2.3.0.** Fees paid changes on every report with such fills; no other figure changes.

On the recorded accounts: `0xb865…8980` goes from $606.90 to $607.63 (12 fills, $0.73); `0xc965…c698` gains $8.86 from 39 fills; no recorded fill is left unvalued.

## Alternatives considered

- **Leave them out**, as before. The figure is then too low by an unknown amount, and badly so for an account trading mostly on a market margined in USDE or USDH.
- **Read `spotMeta` on every audit** and check that the fee token is the pair's base and the quote is a dollar token. Exact, but a seventh request type and about 100 KB more in every set of inputs, to confirm what held on every fill measured.
- **Value the token at a market price at the time of the fill** (candles for the token). A request per token per audit, for amounts that are cents.

## Consequences

- **A dollar token off its peg is still counted at one dollar.** The method page says so.
- **Rule 2 rests on two measurements, not on a guarantee:** that a spot buy's fee is in the coin bought, and that every spot pair is quoted in a dollar token. If Hyperliquid lists a pair quoted in something else, a buy on it would be valued wrongly, and `DOLLAR_FEE_TOKENS` needs the new quote token if it is a dollar token.
- A fee in a non-dollar token on a fill that is not a spot buy is still left out; none was seen.
- The amounts are small on the accounts measured, because spot buys are small there. They are not small for an account whose perps are margined in USDE.
- The daily copies saved before this change hold older report shapes and are not used as fallbacks until the next copy is saved.
