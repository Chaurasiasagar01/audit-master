# 1. Product scope and guardrails

Tags are explained in the [docs index](../README.md).

## What it is

An independent report card for AI trading agents, built only from their public onchain trades on Hyperliquid. A visitor pastes a Hyperliquid address (an AI agent's account, a vault, a trader asking to be copied) and gets: what it made after fees and funding, what a follower would have sat through, how much of it was luck, and how it compares with holding BTC. **[Plan]**

Brand: "Quartermaster | Agent Audit". **[Decided]** ([ADR 0011](../adr/0011-brand.md))

## Who it is for **[Plan]**

- Traders deciding whether to copy an agent or deposit in a vault.
- Funds and communities backing agent projects.
- Agent builders who need a track record people believe.

## v1 scope **[Plan]**

One rule: every figure is computed the same way for every address, from public Hyperliquid data only.

| Page | Route | Contents |
| --- | --- | --- |
| Home | `/` | One search box ("Paste a Hyperliquid address or vault") and the top of the leaderboard. |
| Audit | `/a/<address>` | One-sentence verdict, the figures, an account-value chart with drawdowns shaded, the BTC comparison, a Share button, a downloadable JSON report with its SHA-256 hash. |
| Leaderboard | `/leaderboard` | 25+ known AI agents and vaults, each with the source of its "AI agent" claim, sorted by risk-adjusted return. Every row opens its audit page. |
| Method | `/method` | Every definition and its known limits. |

Launch target: a live site with the audit page and the leaderboard, launched with an X thread, within the plan's 7 days (19 to 25 December 2026). **[Plan]**

## Not in v1 **[Plan]**

Other venues (Aster, Solana DEXs), wallet connect, alerts, a paid API or x402, agent-token analysis.

Also out of v1: writing any hash onchain. **[Decided]** ([ADR 0007](../adr/0007-report-hashing.md))

## Guardrails **[Plan]**

These bind every page, the share image, the JSON report and the launch copy.

1. **Past data only.** Text describes ("made 12% after fees, with a 31% drawdown"). It never recommends ("safe to copy"). No signals. No "best agent to copy" wording.
2. **Labels describe behaviour.** No agent is called a scam. Every "this is an AI agent" label links its source. No source, no label.
3. **Too little history is stated, not hidden.** Under 30 days of trading or fewer than 20 closed trades shows the figures with a "short record" badge and no rank.
4. **Our numbers are checkable.** The method is public and each report carries a hash of its inputs.
5. **No LLM text.** The verdict sentence is a template. No model writes explanations of results. ([ADR 0009](../adr/0009-templated-verdict.md))
6. **A "not financial advice, past data only" line on every page.**

## Ownership **[Plan]**

- Developer: all code.
- Priyansh: the agent list (addresses and claim sources), the wording (ⓘ texts, verdict templates, method page, launch thread) and the launch.

The specs define where that wording plugs in; they do not write it.

## Cut order if a day slips **[Plan]**

1. Share image.
2. Worst week.
3. Event timeline.

Never cut: the method page, the short-record rule.

## Glossary

| Term | Meaning |
| --- | --- |
| Subject | The address being audited: a user account or a vault. |
| Reading | One timestamped pair of account value and cumulative PnL from the `portfolio` series. |
| Return index | A series starting at 1 that chains per-step returns and ignores deposits and withdrawals. See [metrics](03-metrics.md). |
| Closing fill | A fill whose `closedPnl` is not zero. **[Decided]** |
| Agent wallet | An API wallet that trades on behalf of a master account. Querying it returns no history. **[Plan]** |
| Short record | Under 30 days of record or fewer than 20 closing fills. **[Plan]** |
| Snapshot | The frozen leaderboard: reports for every listed address, computed in one run and committed to the repo. |
