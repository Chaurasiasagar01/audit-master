# Quartermaster | Agent Audit: specs and decisions

Source of truth for building v1. Everything here derives from the plan
"Agent Audit: strategy and build plan" (Google Doc, read on 2026-12-20), from
answers given by Sagar on 2026-12-20, and from live measurements of the
Hyperliquid info API taken on 2026-12-20.

## How to read the tags

Every requirement carries its origin, so nothing unstated in the plan is passed off as agreed.

| Tag | Meaning |
| --- | --- |
| **[Plan]** | Stated in the plan document. |
| **[Decided]** | Answered by Sagar on 2026-12-20 when the plan was silent or open. |
| **[Measured]** | Observed against the live Hyperliquid API on 2026-12-20. |
| **[Proposed]** | Filled in by the spec author because the build needs a rule. Not yet confirmed; listed in [open questions](specs/08-open-questions.md). |

## Specs

1. [Product scope and guardrails](specs/01-product-scope.md)
2. [Data sources](specs/02-data-sources.md)
3. [Metrics](specs/03-metrics.md)
4. [Report JSON, verdict and hashing](specs/04-report-and-hash.md)
5. [Web app](specs/05-web-app.md)
6. [Leaderboard snapshot](specs/06-leaderboard-snapshot.md)
7. [Engineering: stack, layout, testing, deployment](specs/07-engineering.md)
8. [Open questions](specs/08-open-questions.md)

## Architecture decision records

| ADR | Decision | Status |
| --- | --- | --- |
| [0001](adr/0001-tech-stack.md) | Next.js, React and TypeScript on Vercel, one app | Accepted |
| [0002](adr/0002-one-engine-two-outputs.md) | One audit engine serves the snapshot script and the live route | Accepted |
| [0003](adr/0003-return-index.md) | Figures use a PnL-based return index, with rules for broken steps | Accepted, changed by 0026 (the denominator) |
| [0004](adr/0004-stitched-history-resolution.md) | Stitch history windows and state the reading spacing | Accepted |
| [0005](adr/0005-closing-fill-definition.md) | A closing fill is a fill with non-zero closedPnl | Accepted |
| [0006](adr/0006-leaderboard-ranking.md) | Rank by the plain ratio; zero-drop accounts unranked | Accepted |
| [0007](adr/0007-report-hashing.md) | Canonical report JSON, SHA-256, published on site and repo only | Accepted |
| [0008](adr/0008-caching-and-rate-limits.md) | No database; cache in the platform, freeze the leaderboard in the repo | Accepted, changed by 0025 (the leaderboard is live) |
| [0009](adr/0009-templated-verdict.md) | Verdicts are templates describing the past; no LLM text | Accepted |
| [0010](adr/0010-vault-subject.md) | A vault audit covers the vault's own account | Accepted |
| [0011](adr/0011-brand.md) | Brand is "Quartermaster \| Agent Audit" | Accepted |
| [0012](adr/0012-address-resolution.md) | Classify addresses with userRole before auditing | Accepted |
| [0013](adr/0013-fresh-implementation.md) | Write the maths fresh; no code ported from Quartermaster or Launch Lab | Accepted |
| [0014](adr/0014-fill-coverage.md) | Page fills to the end for the snapshot, keep a small budget live, and state the coverage | Accepted, changed by 0025 (one budget) |
| [0015](adr/0015-fees-are-the-fee-field.md) | Fees paid is the sum of `fee`; `builderFee` is not added | Accepted |
| [0016](adr/0016-profit-includes-early-pnl.md) | Dollar profit counts all PnL; the return index starts at the first positive reading | Accepted |
| [0017](adr/0017-reconciliation-not-checked-in-v1.md) | Reports carry reconciliation numbers but no reconciliation verdict in v1 | Accepted |
| [0018](adr/0018-floored-records-not-computable.md) | A floored record has no return-index figures | Accepted, changed by 0026 (what a floor means) |
| [0019](adr/0019-live-cache-and-audit-page-rendering.md) | Live results cached as values with `use cache: remote`; the audit page renders in one piece | Proposed |
| [0020](adr/0020-ledger-not-in-inputs-hash.md) | `inputsHash` does not cover the ledger | Superseded by 0023 |
| [0021](adr/0021-snapshot-layout-and-share-image.md) | How the snapshot is stored and tested, and how the share image is made | Proposed |
| [0022](adr/0022-visual-theme.md) | One dark theme in the Hyperliquid palette | Accepted |
| [0023](adr/0023-event-timeline.md) | The event timeline is part of the report, built from the ledger | Proposed, changed by 0026 (the ledger also dates money movements) and 0035 (the latest events) |
| [0024](adr/0024-frozen-report-fallback.md) | A listed address falls back to its frozen report when the live fetch fails | Proposed |
| [0025](adr/0025-live-leaderboard.md) | The leaderboard is live, refreshed an address at a time, with a dated copy saved each day | Proposed |
| [0026](adr/0026-flow-adjusted-return.md) | A step's return is divided by the money at work, dated from the ledger | Proposed |
| [0027](adr/0027-shared-weight-budget.md) | One allowance of rate-limit weight for everything a server process sends | Proposed |
| [0028](adr/0028-per-visitor-limit.md) | Each visitor has an allowance of new audits, kept in the server process | Accepted |
| [0029](adr/0029-analytics-and-error-monitoring.md) | Page analytics from the host; errors as structured lines in the server log | Proposed |
| [0030](adr/0030-funding-figure.md) | Funding is its own figure, beside the profit and never inside a sum | Accepted |
| [0031](adr/0031-search-indexing.md) | Search engines may index the three static pages and the listed addresses' audits | Proposed |
| [0032](adr/0032-vault-follower-count.md) | A vault's follower count is the listed holders, and a full list is a lower bound | Accepted |
| [0033](adr/0033-fees-in-other-tokens.md) | Fees not paid in USDC are valued in dollars where the fill itself says how | Accepted for the dollar tokens at one dollar; the rest Proposed |
| [0034](adr/0034-perp-windows-dropped.md) | The perps-only history is not kept in the audit inputs | Accepted |
| [0035](adr/0035-timeline-latest-events.md) | The timeline lists the latest 50 events, and a ledger past the budget is read from both ends | Accepted |
| [0036](adr/0036-agent-name-in-title.md) | A listed address's audit page is titled by the agent's name | Accepted; the link-preview title Proposed |
| [0037](adr/0037-pnl-outside-return.md) | A record whose return leaves out a large profit or loss is flagged and not ranked, and the verdict says when return and profit disagree | Accepted |
| [0038](adr/0038-non-json-retry-and-carry-over.md) | A body that is not JSON is asked for again, and a daily copy carries over the report of an address it could not read | Accepted |
| [0039](adr/0039-delegated-decisions-and-alerts.md) | The choices left open on 2026-12-22 are settled by the developer, and faults alert through Sentry when its key is set | Accepted |
| [0040](adr/0040-saved-copy-first.md) | A listed address's audit page shows its saved daily copy at once, while the live audit runs | Accepted |

## Handovers

Documents from Priyansh that the specs and decision records cite, kept as sent. They are sources, not the current state: where one disagrees with a spec or an ADR, the spec or ADR is newer.

| Date       | Document                                                    | Cited as                                    |
| ---------- | ----------------------------------------------------------- | ------------------------------------------- |
| 2026-12-20 | [Handover for milestone 7](handovers/2026-12-20-milestone-7.md) | "Priyansh's handover for milestone 7"       |

## Architecture

Redrawn from the diagram in the plan ("One audit engine serves both the frozen leaderboard and live audits").

```mermaid
flowchart LR
  HL["Hyperliquid info API<br/>portfolio, vaultDetails, userFillsByTime,<br/>userFunding, ledger updates, BTC daily candles"]
  LIST["Agent list<br/>addresses + source links<br/>built by Priyansh"]
  subgraph ENGINE["Audit engine (TypeScript)"]
    direction TB
    S1["1 Fetch, page, cache"] --> S2["2 Reconcile PnL"] --> S3["3 Build return index"] --> S4["4 Metrics + verdict"] --> S5["5 Report JSON + hash"]
  end
  SNAP["Frozen snapshot<br/>leaderboard JSON in repo, hash published"]
  LIVE["Live audit route<br/>/api/audit?address=<br/>cached 10 minutes"]
  WEB["Next.js on Vercel<br/>Home, /a/&lt;address&gt;, /leaderboard, /method"]
  TRADER["Trader<br/>pastes an address"]
  HL --> ENGINE
  LIST --> ENGINE
  ENGINE --> SNAP
  ENGINE --> LIVE
  SNAP --> WEB
  LIVE --> WEB
  TRADER --> WEB
```
