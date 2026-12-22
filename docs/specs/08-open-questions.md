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

## Measured on 2026-12-20, second pass (day-1 work)

Evidence is in [data sources, day-1 measurements](02-data-sources.md#day-1-measurements-measured).

| # | Question | Answer |
| --- | --- | --- |
| 1 | Does `portfolio` cumulative PnL include funding, fees and unrealised PnL? | Yes to all three: net of fees, including funding, including unrealised PnL on open positions. Two of four records reconcile to within 0.05% once unrealised PnL is added; the other two fail for known reasons (a position that entered without a fill; missing older fills and spot holdings). |
| 2 | Does the `allTime` series start at the account's first trade? | No. It starts with a zero anchor 0.6 to 6.3 days after the first activity, and the next reading is one hour later. PnL from before the anchor is inside the second reading's PnL. |
| 3 | Stitching identity on 3 accounts | Holds exactly on 3 accounts and 1 vault. |
| 4 | `userRole` for an agent wallet and a sub-account | `agent` with the master's address; `subAccount` with the master's address. [ADR 0012](../adr/0012-address-resolution.md) is Accepted. |

## Settled on 2026-12-20 after the measurements

| # | Question | Answer | Recorded in |
| --- | --- | --- | --- |
| 18 | Which fills to keep for a busy account? | Page to the end in the snapshot, 5 pages live, and state the coverage on the report. | [ADR 0014](../adr/0014-fill-coverage.md) |
| 19 | Fees paid: add `builderFee`? | No. Sum `fee` only; it already includes the builder fee. | [ADR 0015](../adr/0015-fees-are-the-fee-field.md) |
| 20 | PnL from before the first positive reading? | In dollar profit, not in the return index; said on the method page. | [ADR 0016](../adr/0016-profit-includes-early-pnl.md) |
| 21 | Reconciliation status on reports? | `not_checked` on every v1 report; numbers recorded; evidence on the method page. | [ADR 0017](../adr/0017-reconciliation-not-checked-in-v1.md) |
| 23 | Flag for incomplete fills? | Yes: `fills_start_mid_position`. | [ADR 0014](../adr/0014-fill-coverage.md) |

Still open from the measurements (Priyansh): **22. "After fees" wording.** It is accurate and may be used ([ADR 0017](../adr/0017-reconciliation-not-checked-in-v1.md)); whether the sentence should also say that open positions are counted at current prices is a wording choice. Settled on 2026-12-22: yes. It is said in a line under the verdict (see the table above).

## Settled on 2026-12-22 by Priyansh's reply to the status after milestone 7

His words are quoted. Where an item further down still says "still open" about one of these, this table is the later word.

Later on 2026-12-22 he left every remaining decision to the developer. What was decided under that is in [ADR 0039](../adr/0039-delegated-decisions-and-alerts.md): the details of ADRs 0037 and 0038 stand as built, a report is carried for at most 7 days, the open-positions sentence stays under the verdict, the Manifold source stays, the site launches with the stand-in wording, and alerts go to Sentry. Where a row below says "Proposed" about one of those, ADR 0039 is the later word. Two things remain that are checks by a person, not decisions: the hand calculation and the outsider's read-back (question 43).

| # | Question | Answer | State |
| --- | --- | --- | --- |
| 44 | An account whose early loss is outside its return ranks first | "Flag and unrank when PnL before the first reading is more than 20% of the first reading's value." | Built ([ADR 0037](../adr/0037-pnl-outside-return.md)) |
| 40 | A skipped step can hide a gain or loss | "Apply the same 20% rule to Q40 (withdrawal steps): flag and unrank past it." | Built (ADR 0037) |
| 41 | Return and profit disagree in sign | "Add the verdict line for return and profit disagreeing in sign, in plain English." | Built with stand-in wording (ADR 0037) |
| 11 | Title of a listed audit page | Yes to "title with the full brand". | As built ([ADR 0036](../adr/0036-agent-name-in-title.md)) |
| 9 | Which perps-only series to drop | Yes to "dropping all four perp series". | As built ([ADR 0034](../adr/0034-perp-windows-dropped.md)) |
| 10 | A ledger with more than 10,000 events | Yes to "the 10,000-event approach". | As built ([ADR 0035](../adr/0035-timeline-latest-events.md)) |
| 6 | A fee paid in a dollar token | Yes to "USDH/USDT0/USDE at $1". | As built ([ADR 0033](../adr/0033-fees-in-other-tokens.md)); a spot buy's fee at the fill price is still Proposed |
| 5 | The per-visitor limit and its figures | Yes to "the visitor limit". | As built ([ADR 0028](../adr/0028-per-visitor-limit.md)) |
| 26 | A vault that does not trade itself | Yes to "the HLP parent": a short record, unranked. | As built |
| 16 | Funding | Yes to "funding shown separately". | As built ([ADR 0030](../adr/0030-funding-figure.md)); wording his |
| 17 | A full follower list | Yes to "the '99+' follower count". | As built ([ADR 0032](../adr/0032-vault-follower-count.md)); wording his |
| 7 | The chart | Yes to "the chart": account value, with the periods below the previous peak shaded. | As built |
| 22 | "After fees" and open positions | "Yes, say open positions are valued at current prices." | Built: a line under the verdict on every audit page (`AUDIT_UI.openPositionsNote`), and a limit of the Return figure. Not in the verdict itself, so no report hash changes and the plan's example sentence stands; that choice is Proposed. The link preview and the share image show the verdict alone |
| 45 | Source link of the six Alpha Arena claims | "Switch the source to nof1.ai if their page shows the addresses." | Not changed. Read on 2026-12-22: nof1.ai's home page shows no address, and `/leaderboard` and `/models/gpt-5` answer 404. Its link to alphaarena.ai was not followed |
| 46 | A body that is not JSON | "Retry a non-JSON answer up to 3 times, then skip that address and use yesterday's copy for it, rather than stopping the whole daily job." | Built ([ADR 0038](../adr/0038-non-json-retry-and-carry-over.md)). Carrying over on a timeout or a rate limit too, and stopping when nothing could be read, are Proposed |
| 12, 48 | Error alerts | "Sentry free plan for alerts: yes." | Built ([ADR 0039](../adr/0039-delegated-decisions-and-alerts.md)): faults are sent to Sentry when `SENTRY_DSN` is set. Not verified against Sentry: there is no account yet |
| 15, 47 | The host's plan | "Let's go Pro on my account and add you as a member. Gives us both access and log alerts." | Waiting on his invitation. Questions 47 to 50 describe the Hobby plan and are to be read again on Pro |
| — | Banned recommendation words | "safe, guaranteed, risk-free, recommended, best, top pick, should, buy, sell, invest, copy this, can't lose." | Built: `BANNED_RECOMMENDATION_WORDING` in `src/content/verdicts.ts`, linted on the verdicts and on every content string |
| — | The 323 stand-in strings | "Please export the 323 strings to a sheet. I'll start with the 8 verdicts and 8 error messages." | Built: `pnpm placeholders --csv <file>` writes the sheet. The sheet of 2026-12-22 has 371, counting the timeline's, which the earlier counts left out; the two sentences for question 22 came after it and make 373 |
| 43 | The hand calculation, and the outsider's read-back | "I'll do the hand calculation and the outsider read-back once it's deployed." | His, after the deployment |

## Raised by building the engine (Sagar)

24. **The −100% floor fires on deposits, not wipeouts.** Settled on 2026-12-20: a floored record is not computable. See [ADR 0018](../adr/0018-floored-records-not-computable.md).
25. **Settled on 2026-12-20 by [ADR 0026](../adr/0026-flow-adjusted-return.md): a step is divided by the money at work, dated from the ledger.** As raised: a deposit inside a step also makes gains look larger; the recorded account `0xb865…8980` showed +148% on $42,323 of profit while depositing repeatedly. It now shows −20.6%.
26. **A vault that does not trade itself is a short record.** The HLP parent vault has no fills of its own (its child vaults trade), so it has 0 closing fills, is a short record under the plan's rule, and would be unranked on the leaderboard.

## Raised by building the web app (Sagar)

27. **Settled on 2026-12-20: `inputsHash` does not cover the ledger.** See [ADR 0020](../adr/0020-ledger-not-in-inputs-hash.md). The question as raised: **`inputsHash` covers the ledger, which the live path does not fetch.** The committed golden hashes were built from inputs recorded with the ledger, so the same account audited live (ledger `null`) has a different `inputsHash` and report hash. The end-to-end tests replay the ledger recordings to reproduce the golden hashes. Either re-export the golden hashes without the ledger, or leave the ledger out of `inputsHash` while no figure uses it. The snapshot script must make the same choice as the live route, or a leaderboard row and its live audit will never share a hash.
28. **The decisions in [ADR 0019](../adr/0019-live-cache-and-audit-page-rendering.md) are Proposed:** the 60-second hold on transient errors, the blocking audit page, the `internal_error` code, and the content security policy without a nonce.

## Raised by building the leaderboard and the share image (Sagar)

29. **Settled on 2026-12-20: which reason an unranked row shows.** Not computable, then short record, then zero worst drop. See [ADR 0006](../adr/0006-leaderboard-ranking.md).
30. **The decisions in [ADR 0021](../adr/0021-snapshot-layout-and-share-image.md) are Proposed:** what `inputs/<address>.json` holds, the fixture snapshot used by the tests, the share image's look and caching, and the `NEXT_PUBLIC_SITE_URL` setting.
31. **Settled on 2026-12-20: the agent list arrived** with Priyansh's handover, as a table in a PDF. `data/agents.json` holds its 17 vaults, 15 with a sourced claim. All 17 were checked against the live API: each is a vault with history. `claimedBy` was not in the PDF: for a vault that describes itself it is the vault's name, and for the two with their own sites it is GT Protocol and Stratwise. It is not shown on the site. Priyansh's own file should be compared with this one. **Replaced on 2026-12-21 by Priyansh's file**, sent with the handover for milestone 7: 26 entries, 20 vaults and 6 Alpha Arena accounts, 24 with a claim. The 17 addresses and names are unchanged; `claimedBy` is his wording. All 26 were checked against the live API: each has history and its `kind` matches. The six accounts are sub-accounts of one master, audited as accounts ([ADR 0012](../adr/0012-address-resolution.md)). The weight of one full refresh is in [ADR 0025](../adr/0025-live-leaderboard.md).
32. **Question 8 is built as proposed.** Audit pages are live, and the leaderboard says its figures are frozen on the snapshot date. The fallback to the frozen report when a live fetch fails was built on 2026-12-20; its rules are Proposed in [ADR 0024](../adr/0024-frozen-report-fallback.md).
33. **Question 13 is built as proposed:** the snapshot's inputs are committed with it. For the six recorded accounts they are 4.5 MB.
34. **A link preview of a cold address runs a live audit.** A crawler is a visitor like any other; question 5 covers both.

## Raised by the handover for milestone 7 and the live run (Sagar)

35. **The leaderboard is live** ([ADR 0025](../adr/0025-live-leaderboard.md), Proposed). The handover for milestone 7 repeats the decision and allows the daily copy to be written by a GitHub Action, as built. Priyansh asked for one ISR refresh every 3 hours; the measurement shows that cannot finish inside one function, so each address is refreshed in turn. Two things it relies on are not verified: the host's shared cache keeping results for hours, and a 5-minute function on the account's plan.
36. **Settled on 2026-12-20 by [ADR 0026](../adr/0026-flow-adjusted-return.md).** "Lever AI" ranked first with a return of +117,621%. The cause was not a deposit, as first written here: the vault was emptied to $0.000003 and one cent of PnL on that is a step of +302,367%. A step with under $1 at work is now skipped. Lever AI is at −69.4%, rank 13.
37. **Two of the four vaults the handover expected to be short records are not.** "Automated AI trading vault" (339 days) and "Lever AI" (717 days) are ranked. "Hybrid Agent Fund" and "AI LAB 01" are short records, as expected.
38. **Section 6 of the handover is not in the PDF.** It is said to hold the spot-check of the AI claims and the addresses still missing (Alpha Arena, Allora, Tradion). The vault descriptions Hyperliquid returned for the first 9 addresses are consistent with the list. "Axiom Digital" and "AIQuantPulse" make no AI claim in their descriptions: the first is sourced to GT Protocol's site, the second to its name alone.
39. **The daily copy needs the Action to push to `main`.** If `main` is protected, the job needs a rule or a token that lets it.

40. **Settled on 2026-12-22 by Priyansh ([ADR 0037](../adr/0037-pnl-outside-return.md)): flagged and not ranked when the skipped steps' PnL is more than 20% of the account value at the first reading.** Measuring it against the first reading is Proposed. As raised: **A skipped step can hide a real gain or loss** ([ADR 0026](../adr/0026-flow-adjusted-return.md)). When more is withdrawn inside a step than the account held at its start, the money at work is nothing or less and the step is skipped. On the recorded account `0xb865…8980` one such step holds +$13,202 of PnL, which is in the dollar profit and not in the return (−20.6%). The report flags it. Whether such a record should still be ranked is not decided.
41. **Settled on 2026-12-22 by Priyansh ([ADR 0037](../adr/0037-pnl-outside-return.md)): the verdict gets a second sentence, in plain English, when the two disagree in sign.** Built with stand-in wording (`VERDICT_DOLLAR_LINES` in `src/content/verdicts.ts`); the wording is his. As raised: **Dollar profit and percentage return now disagree in sign on two of the six recorded accounts.** It follows from a time-weighted return and is stated on the method page. The verdict sentence says "Lost 20.6%" beside a profit of +$42,323: the wording may need a line for that case (Priyansh).
42. **ADR 0026 is Proposed** beyond the three rules Sagar chose: the formula as written, the 1% tolerance for counting a step as estimated, and reading `vaultCreate` and `vaultDistribution` as money movements. Their direction on an account's own ledger is inferred, not measured.
43. **The hand calculation of day 2 is owed again.** The readings CSV now carries each step's working (PnL, money moved, the part the ledger dates, money at work), and the figures it must reproduce have changed.

## Raised by the list of 26 and its measured run (Sagar, 2026-12-21)

44. **Settled on 2026-12-22 by Priyansh ([ADR 0037](../adr/0037-pnl-outside-return.md)): "Flag and unrank when PnL before the first reading is more than 20% of the first reading's value."** Counting a gain like a loss is Proposed. From the daily copy of 2026-12-22 it unranks three of the six Alpha Arena accounts (GPT-5, Gemini, Claude); not yet seen on a fresh run. As raised: **An account that lost most of its money ranks first.** "Alpha Arena S1: GPT-5" received $10,000 on 17 Oct 2025. Hyperliquid's first reading is on 22 Oct, when the account held $3,281 and its PnL was already −$6,773. The return index starts at that reading ([ADR 0016](../adr/0016-profit-includes-early-pnl.md)), so the report shows a return of +29.3% and a worst drop of 5.1% beside a profit of −$5,698, and the measured board ranks it 1 of 24. The dollar figure is right and the page shows it; the ranking reads only the index. The other five Alpha Arena accounts start the same way and rank 11 to 23. Question 41 is the same disagreement; here it decides first place. Not changed: whether such a record is ranked, flagged or re-based is a method decision (Priyansh).
45. **The six Alpha Arena claims link to a prediction-market page**, not to a page of Nof1's. The handover's rule is that the source is where the claim is made, and the label reads "Describes itself as AI-driven". Kept as sent (Priyansh).
46. **Settled on 2026-12-22 by Priyansh and built ([ADR 0038](../adr/0038-non-json-retry-and-carry-over.md)).** A report is carried for at most 7 days ([ADR 0039](../adr/0039-delegated-decisions-and-alerts.md)). As raised: **A body that is not JSON is not tried again.** It happened once in the 289 requests of the measured run. It stops a daily copy ([ADR 0025](../adr/0025-live-leaderboard.md)) and fails a live audit with `upstream_error`. Whether to retry it like a 429 is not decided.

## Needs a product decision (Priyansh)

5. **Should the live route be rate-limited per visitor?** The plan covers caching and backing off on 429s, not abuse. Measured: Hyperliquid allows 1,200 weight per minute per IP and one audit at full page budget can use more than that, so concurrent audits of busy accounts will back off and some will fail with `rate_limited`. Without a limit, a script can make the site spend Hyperliquid's goodwill. A limit needs either the host's firewall rules or a small key-value store, which would be the first piece of state in the stack. **Partly met on 2026-12-20 by [ADR 0027](../adr/0027-shared-weight-budget.md):** each server process now keeps to one allowance of 1,200 weight a minute across visitors and the leaderboard, and answers "busy" itself when it is spent. **And on 2026-12-21 by [ADR 0028](../adr/0028-per-visitor-limit.md):** each visitor, by IP address, may start 5 new audits at once and one more a minute, with cached reports free. That too is per process. **Settled on 2026-12-20 by the handover for milestone 7: a limit that holds across server instances is not for launch.** "Caching protects Hyperliquid; revisit if traffic grows." Still open: whether 5 and one a minute are the right figures.
6. **Fees not paid in USDC.** Built on 2026-12-21 with proposed rules ([ADR 0033](../adr/0033-fees-in-other-tokens.md)): a fee in USDH, USDT0 or USDE counts as that many dollars, a spot buy's fee is valued at the fill price, anything else is counted and left out. Still open: whether counting a dollar token at one dollar is acceptable. As raised: fills carry a `feeToken`. Proposed: sum only USDC fees as dollars and report the count of fills with other fee tokens. Alternative: convert at the fill price where the fee token is the traded coin.
7. **Chart.** The plan says "account-value chart with drawdowns shaded", but drawdowns are defined on the return index. Proposed: draw account value and shade the periods the index is below its peak. Alternative: chart the return index itself.
8. **Audit pages for leaderboard addresses: live or frozen?** As specified, `/a/<address>` is always live, so its figures can differ from the leaderboard row by up to the time since the snapshot. Proposed: keep live, show "leaderboard figures as of <date>" on the row, and fall back to the frozen report if the live fetch fails. Built as proposed ([ADR 0024](../adr/0024-frozen-report-fallback.md)); still open is whether this is the behaviour wanted.
9. **Settled on 2026-12-20 by the handover for milestone 7: drop `perpAllTime`.** Built on 2026-12-21 ([ADR 0034](../adr/0034-perp-windows-dropped.md)); the other three perps-only windows go with it, which is Proposed. As raised: the plan fetches it but defines no figure on it. Show a perps-only return, or drop the fetch?
10. **Settled on 2026-12-20 by the handover for milestone 7: the latest events first, about 50, with a note that older ones are not shown.** Built on 2026-12-21 ([ADR 0035](../adr/0035-timeline-latest-events.md)); how a ledger past the budget is read from both ends is Proposed. As raised: **Event timeline.** Built on 2026-12-20 with proposed rules: ten kinds of event, after the chart, inside the report and its hash. See [ADR 0023](../adr/0023-event-timeline.md). Still open: whether those kinds and that placement are the ones wanted, and whether a vault past the budget should show its latest events instead of its earliest.
11. **Search indexing.** Built on 2026-12-21 as proposed ([ADR 0031](../adr/0031-search-indexing.md)): the three static pages and the listed addresses' audit pages are indexable, with a `robots.txt` and a sitemap; everything else is `noindex`. **Settled on 2026-12-20 by the handover for milestone 7: a listed audit page's title carries the agent's name.** Built on 2026-12-21 ([ADR 0036](../adr/0036-agent-name-in-title.md)). As raised: only leaderboard addresses' audit pages are indexable.
12. **Analytics and error monitoring.** Built on 2026-12-21 with proposed choices ([ADR 0029](../adr/0029-analytics-and-error-monitoring.md)): the host's cookie-less page analytics, and faults as structured lines in the server log. **Settled on 2026-12-20 by the handover for milestone 7: alerts are wanted, "if cheap: Sentry's free tier or an alert on the host's logs".** Which of the two is Sagar's choice and is not built yet. Analytics must be switched on in the Vercel project. As raised: neither is in the plan; "watch what people ask for" after launch suggests at least page analytics.
13. **Settled on 2026-12-20 by ADR 0025: a daily copy holds no raw inputs.** The question as raised: **Where the snapshot's raw inputs live.** Committing them makes the snapshot fully reproducible from the repo but adds up to a few megabytes per address with many fills. Alternative: commit reports and hashes only, and attach the inputs to a release.
14. **Settled on 2026-12-20: cadence.** The leaderboard is live and a copy is saved daily ([ADR 0025](../adr/0025-live-leaderboard.md)).
15. **Settled on 2026-12-20: domain and Vercel project.** Changed by the handover for milestone 7: Sagar's own Vercel account, because the Hobby plan cannot add collaborators to Priyansh's; the project can move later with the domain. Project `agent-audit`, a `.vercel.app` address for now, moving under quartermasterlabs.com later. `NEXT_PUBLIC_SITE_URL` is set to the address; nothing else names it.
16. **Funding as its own figure.** Built on 2026-12-21 with proposed rules ([ADR 0030](../adr/0030-funding-figure.md)): the net of the funding payments an audit reads, beside the fees, already inside the profit and never added to it. Still open: whether that is the figure wanted, and its wording. As raised: the summary promises what the account "made after fees and funding", and funding is fetched, but the metrics table has no funding row. Add one, or leave funding inside the PnL?
17. **Vault follower count.** Built on 2026-12-21 with proposed rules ([ADR 0032](../adr/0032-vault-follower-count.md)): the listed holders with a share, without the leader, and "99+" with a note when the list is full. Still open: whether that is the wording wanted. As raised: the plan lists "followers" among the vault details, but the API's follower list stopped at 100 rows. Show "100+", or leave it out?

## Raised by reading the host's plan before the deployment (Sagar, 2026-12-21)

Read on 2026-12-21 in Vercel's and Sentry's own documentation, not yet seen on a deployment.

47. **The Hobby plan is for "personal or non-commercial use"** (Vercel's terms, section 4). Whether a public site under the Quartermaster name fits that is Priyansh's and Sagar's call before the address is announced. The plan also has one seat, which is why the project is on Sagar's account.
48. **On Hobby, the server log is kept for one hour and nothing can alert on it.** Log drains, alerts and webhooks need a paid plan. So of the handover's two options for error alerts only a service such as Sentry is open: its free plan takes 5,000 errors a month for one user, with email alerts and 30 days of history. Recommended to Sagar; not built. Until it is, a fault is visible for an hour ([ADR 0029](../adr/0029-analytics-and-error-monitoring.md)).
49. **A 300-second function is allowed on Hobby** (the default and the most, with Fluid compute, which new projects have). The daily copy does not depend on the host's cron, which on Hobby runs at most once a day, within the hour.
50. **The shared cache has a monthly allowance on Hobby, and the leaderboard may reach it.** The documentation gives 1,000,000 read units and 200,000 write units a month, a unit being 8 KB, and pauses the cache for up to 30 days beyond that. It also calls the cache regional and ephemeral, not for "data that must be retained for its full TTL". The board is put together once every 5 minutes for both pages, and putting it together reads all 26 cached audits, about 4 units each: every 5 minutes all month that is about 0.9 million read units, before any visitor's audit is counted. The board is only put together when someone visits, so the real figure is lower, and it is an estimate from the documentation, not a measurement. If the cache is paused or loses an entry, a row falls back to the latest daily copy ([ADR 0025](../adr/0025-live-leaderboard.md)). To be watched on the deployment; a longer interval between boards would cut it in proportion.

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
| Live cache lifetimes, transient-error hold, blocking audit page | [ADR 0019](../adr/0019-live-cache-and-audit-page-rendering.md) |
| Leaderboard columns; top 10 on the home page | [Web app 5.2, 5.4](05-web-app.md) |
| Ties and unranked order break by address | [Leaderboard 6.4](06-leaderboard-snapshot.md) |
| Snapshot files, the list schema, the kind check, the hash check at build | [Leaderboard 6.1 to 6.3](06-leaderboard-snapshot.md), [ADR 0021](../adr/0021-snapshot-layout-and-share-image.md) |
| Share image content, metadata and caching; the site URL setting | [Web app 5.3](05-web-app.md), [Engineering 7.6](07-engineering.md), [ADR 0021](../adr/0021-snapshot-layout-and-share-image.md) |
| The frozen-report fallback: when, for whom, and how it is marked | [Web app 5.3, 5.6](05-web-app.md), [ADR 0024](../adr/0024-frozen-report-fallback.md) |
| One weight allowance per server process: 1,200 a minute, spendable at once; wait, then `rate_limited` at the audit's deadline; emptied by a 429 | [ADR 0027](../adr/0027-shared-weight-budget.md) |
| Fees in other tokens: a spot buy's fee at the fill price, the rest left out; report schema 6 (the dollar tokens at one dollar: yes on 2026-12-22) | [ADR 0033](../adr/0033-fees-in-other-tokens.md), [Metrics 3.6](03-metrics.md) |
| Search indexing: what is indexable, `noindex` for an error state, canonical addresses, nothing indexed on a preview deployment | [ADR 0031](../adr/0031-search-indexing.md), [Web app 5.7](05-web-app.md) |
| Analytics from the host, page views only; faults as log lines, with a report route for the browser's (same origin, 8,000 bytes, 60 a minute) | [ADR 0029](../adr/0029-analytics-and-error-monitoring.md) |
| The step formula as written, `FLOW_ESTIMATED_MIN_SHARE` of 1%, and `vaultCreate` and `vaultDistribution` as money movements | [ADR 0026](../adr/0026-flow-adjusted-return.md), spec 03.2 |
| The live leaderboard: slots, the 5-minute regeneration, pacing, what a row falls back to, the `AUDIT_LEADERBOARD` switch, copies without inputs | [ADR 0025](../adr/0025-live-leaderboard.md) |
| A failing address stops the snapshot build, except one Hyperliquid could not be read for | [Leaderboard 6.2](06-leaderboard-snapshot.md), [ADR 0038](../adr/0038-non-json-retry-and-carry-over.md) |
| The carry-over: on `rate_limited` and on every `upstream_error`, not only a body that is not JSON; no copy when nothing could be read afresh; at most 7 days in a row. Settled by [ADR 0039](../adr/0039-delegated-decisions-and-alerts.md) | [ADR 0038](../adr/0038-non-json-retry-and-carry-over.md) |

## Wording owed by Priyansh **[Plan]**

The site launches with the stand-ins ([ADR 0039](../adr/0039-delegated-decisions-and-alerts.md)). This list is what he may still rewrite, not what blocks the launch.

- ⓘ text for "worst period between readings" and for "funding" (new figures; the other ⓘ texts are in the plan).
- Verdict templates for each case in [report 4.5](04-report-and-hash.md), and the two dollar lines that follow one when return and profit disagree in sign.
- The two flags of ADR 0037 and the leaderboard's label for a row they unrank (`PNL_OUTSIDE_RETURN_LABEL` in `src/content/flags.ts`).
- Plain-English text for each flag code.
- Error-state messages, including the one for a visitor who has started too many new audits (`too_many_audits` in `src/content/errors.ts`).
- The method page. The list of banned recommendation words arrived on 2026-12-22; the short list of prediction and accusation words beside it (`BANNED_OTHER_WORDING`) is still a stand-in.
- The notice above a frozen report (`frozenNotice` and `frozenRetry` in `src/content/audit.ts`) and the method page's sentence about it.
- The leaderboard's wording (`src/content/leaderboard.ts`) and the ranking and snapshot paragraphs of the method page.
- Every stand-in is marked `placeholder: true` in `src/content`; `pnpm placeholders` lists them.
