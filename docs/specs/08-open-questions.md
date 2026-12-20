# 8. Open questions

Nothing below is settled. Each item says who can settle it and what it blocks. Tags are explained in the [docs index](../README.md).

## Settled on 2026-12-20 (for the record)

| Question | Answer | Recorded in |
| --- | --- | --- |
| Reuse Quartermaster / Launch Lab code? | No. Write fresh from the plan. | [ADR 0013](../adr/0013-fresh-implementation.md) |
| Where is the snapshot hash published? | Site and repo only. Nothing onchain in v1. | [ADR 0007](../adr/0007-report-hashing.md) |
| Vault: audit the vault's account or the leader's? | The vault's own account. | [ADR 0010](../adr/0010-vault-subject.md) |
| Name? | "Quartermaster \| Agent Audit". | [ADR 0011](../adr/0011-brand.md) |
| `allTime` readings are up to 14 days apart. What then? | Stitch the finer windows in and state the resolution. | [ADR 0004](../adr/0004-stitched-history-resolution.md) |
| What is a closing fill? | A fill with non-zero `closedPnl`. | [ADR 0005](../adr/0005-closing-fill-definition.md) |
| Zero account value, or a step loss beyond 100%? | Skip the zero-value step; floor at −100%; flag both. | [ADR 0003](../adr/0003-return-index.md) |
| Ranking with negative return or zero worst drop? | Plain ratio; zero-drop listed unranked. | [ADR 0006](../adr/0006-leaderboard-ranking.md) |
| How are `portfolio` readings spaced? (plan's day-1 question) | Measured: see [data sources](02-data-sources.md). | [ADR 0004](../adr/0004-stitched-history-resolution.md) |

## Needs a measurement (developer, day 1 work still owed)

1. **Does `portfolio` cumulative PnL include funding, fees and unrealised PnL?** The plan's reconciliation check answers this. Blocks: the reconciliation tolerance ([metrics 3.7](03-metrics.md)), and whether verdicts may say "after fees".
2. **Does the `allTime` series start at the account's first trade?** From the plan. Blocks: the wording of "record length".
3. **Re-confirm the stitching identity on 3 accounts.** It held exactly on the one account checked. Blocks: trusting stitched figures.
4. **What does `userRole` return for an agent wallet and for a sub-account?** Only `vault` and `missing` were observed. Blocks: [ADR 0012](../adr/0012-address-resolution.md) moving from Proposed to Accepted, and whether the agent-wallet message can link to the master account. If `userRole` does not identify agent wallets, the fallback is the plan's behaviour: an address with no history gets one message covering both cases.

## Needs a product decision (Priyansh)

5. **Should the live route be rate-limited per visitor?** The plan covers caching and backing off on 429s, not abuse. Without a limit, a script can make the site spend Hyperliquid's goodwill. A limit needs either the host's firewall rules or a small key-value store, which would be the first piece of state in the stack.
6. **Fees not paid in USDC.** Fills carry a `feeToken`. Proposed: sum only USDC fees as dollars and report the count of fills with other fee tokens. Alternative: convert at the fill price where the fee token is the traded coin.
7. **Chart.** The plan says "account-value chart with drawdowns shaded", but drawdowns are defined on the return index. Proposed: draw account value and shade the periods the index is below its peak. Alternative: chart the return index itself.
8. **Audit pages for leaderboard addresses: live or frozen?** As specified, `/a/<address>` is always live, so its figures can differ from the leaderboard row by up to the time since the snapshot. Proposed: keep live, show "leaderboard figures as of <date>" on the row, and fall back to the frozen report if the live fetch fails.
9. **`perpAllTime`.** The plan fetches it but defines no figure on it. Show a perps-only return, or drop the fetch?
10. **Event timeline.** Third in the cut order and otherwise undefined. Which event types appear, and where on the page?
11. **Search indexing.** Proposed: only leaderboard addresses' audit pages are indexable.
12. **Analytics and error monitoring.** Neither is in the plan. "Watch what people ask for" after launch suggests at least page analytics.
13. **Where the snapshot's raw inputs live.** Committing them makes the snapshot fully reproducible from the repo but adds up to a few megabytes per address with many fills. Alternative: commit reports and hashes only, and attach the inputs to a release.
14. **Snapshot cadence after launch.** The plan says submitted agents go into "the next snapshot" without saying when that is.
15. **Domain, Vercel team, and where the repo is hosted.**
16. **Funding as its own figure.** The summary promises what the account "made after fees and funding", and funding is fetched, but the metrics table has no funding row. Add one, or leave funding inside the PnL?
17. **Vault follower count.** The plan lists "followers" among the vault details, but the API's follower list stopped at 100 rows. Show "100+", or leave it out?

## Proposed rules awaiting a yes

These were needed to make the specs buildable. Each is marked **[Proposed]** where it appears.

| Rule | Where |
| --- | --- |
| Daily-resolution span: gaps of at most 36 hours | [Metrics 3.1](03-metrics.md) |
| Record starts at the first reading with positive account value | [Metrics 3.2](03-metrics.md) |
| Days underwater measured from reading timestamps rather than daily closes | [Metrics 3.3](03-metrics.md) |
| BTC price at a time = close of the last completed daily candle | [Metrics 3.4](03-metrics.md) |
| BTC "fall of 20% or more" = peak-to-trough in daily closes inside the window | [Metrics 3.4](03-metrics.md) |
| Luck check is `null` when total closed PnL is not positive | [Metrics 3.6](03-metrics.md) |
| Report embeds its readings and BTC closes; fills are hashed, not embedded | [Report 4.3](04-report-and-hash.md) |
| Report has no wall-clock time; `asOf` is the last reading | [Report 4.1](04-report-and-hash.md) |
| Error codes and HTTP statuses for the API route | [Web app 5.6](05-web-app.md) |
| Leaderboard columns; top 10 on the home page | [Web app 5.2, 5.4](05-web-app.md) |
| Ties and unranked order break by address | [Leaderboard 6.4](06-leaderboard-snapshot.md) |
| A failing address stops the snapshot build | [Leaderboard 6.2](06-leaderboard-snapshot.md) |

## Wording owed by Priyansh **[Plan]**

- ⓘ text for "worst period between readings" (new figure; the other ⓘ texts are in the plan).
- Verdict templates for each case in [report 4.5](04-report-and-hash.md).
- Plain-English text for each flag code.
- Error-state messages.
- The method page and the list of banned recommendation words.
