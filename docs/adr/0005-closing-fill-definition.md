# ADR 0005: A closing fill is a fill with non-zero closedPnl

- Status: Accepted
- Date: 2026-12-20
- Source: Sagar's answer on 2026-12-20. The plan uses "closing fills" without defining them.

## Context

Luck check, win rate, trade count and the short-record rule all count closing fills. Live fills carry a `dir` field with values including `Open Long`, `Open Short`, `Close Long`, `Close Short`, `Buy`, `Sell`, `Settlement`, `Spot Dust Conversion` and `Merge Outcome`, and a `closedPnl` field on every fill.

## Decision

A closing fill is any fill whose `closedPnl` is not zero.

## Alternatives considered

- **Fills whose `dir` starts with "Close", plus position flips.** Leaves spot trading out of the trade-level figures and depends on a list of strings that Hyperliquid can extend.

## Consequences

- Perps and spot sells are treated alike, with no dependence on `dir` strings.
- A close at exactly break-even is not counted, which lowers the trade count slightly and, because it shrinks the denominator, raises win rate slightly.
- One order filled in several pieces counts as several closing fills, so "trades" means fills, not positions. The ⓘ text and the method page must say so.
