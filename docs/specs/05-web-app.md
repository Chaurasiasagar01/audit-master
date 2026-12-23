# 5. Web app

Tags are explained in the [docs index](../README.md).

Next.js on Vercel, with the audit logic in TypeScript in the same app. The Hyperliquid API needs no key, so there is no server-side secret. **[Plan]**

## 5.1 Routes

| Route | Rendering | Data |
| --- | --- | --- |
| `/` | Static, regenerated in the background every 5 minutes | Search box plus the top of the live leaderboard **[Plan; live per the handover of 2026-12-20, [ADR 0025](../adr/0025-live-leaderboard.md)]** |
| `/a/<address>` | Server-rendered, cached 10 minutes | Live report from the engine **[Plan]** |
| `/leaderboard` | Static, regenerated in the background every 5 minutes | The live leaderboard: each address re-audited about every 3 hours **[Handover; [ADR 0025](../adr/0025-live-leaderboard.md)]** |
| `/method` | Static | Definitions, limits, constants, flag meanings, changelog **[Plan]** |
| `/api/audit?address=` | Route handler, cached 10 minutes | The canonical report JSON **[Plan: route and cache from the diagram]** |
| `POST /api/client-error` | Route handler, never cached | Takes a fault reported by a visitor's browser and writes it to the server log **[Proposed]** ([ADR 0029](../adr/0029-analytics-and-error-monitoring.md)) |
| `/robots.txt`, `/sitemap.xml` | Static | What search engines may index **[Proposed]** ([ADR 0031](../adr/0031-search-indexing.md)) |
| `/a/<address>/opengraph-image` | Generated image, cached 10 minutes | Share image, 1200 by 630 PNG **[Plan: "share image for each report"; route Proposed]** |

Every page carries the line "not financial advice, past data only". **[Plan]**

## 5.2 Home **[Plan]**

- One search box labelled "Paste a Hyperliquid address or vault".
- The top of the leaderboard. Top 10 rows, with a link to the full list. **[Proposed: 10]** The rows are the first 10 of the live leaderboard, so unranked rows appear when fewer than 10 are ranked. **[Proposed]** The section says when the board was updated.
- Submitting a valid address goes to `/a/<address>`. An invalid one shows an inline message and does not navigate. **[Proposed]** Without JavaScript the form goes to `/search?address=`, which redirects to `/a/<input>`; an invalid input then shows the audit page's "not an address" state. **[Proposed]**

## 5.3 Audit page **[Plan]**

Order on the page:

1. Verdict sentence.
2. Badges: "short record" when it applies **[Plan]**; data-quality flags from the report **[Decided]**.
3. The figures from [metrics](03-metrics.md), each with an ⓘ showing its plain-English text. **[Decided]** Since Priyansh's feedback of 2026-12-23 **[Decided; wording stand-in]**: every figure says what it covers for this account. Return, profit and "vs holding BTC" carry a line under the figure (the dates, the account value at the start, BTC's return), and each ⓘ adds a paragraph with the same in full. Days underwater is a whole number of days. The reading spacing is behind the ⓘ of worst drop and days underwater, no longer under the figure. The verdict uses the full width of its card.
4. Account-value chart with drawdowns shaded. **[Plan]**
5. BTC comparison. **[Plan]**
6. Share button, JSON download, and the report's SHA-256 hash. **[Plan]**

For a vault: name, leader, follower count and description above the figures. **[Plan: fields from `vaultDetails`]** The follower count is the listed holders with a share, without the leader; when Hyperliquid's list is full it is shown with a plus sign and a note that there may be more. **[Proposed]** ([ADR 0032](../adr/0032-vault-follower-count.md))

For an address on the list with a sourced claim: the label "Describes itself as AI-driven", linking to the source. **[Plan: "we link the source of every claim"; wording from the handover of 2026-12-20]** The site reports the claim and does not assert it.

For an address on the leaderboard whose live fetch fails with `rate_limited` or `upstream_error`: the report frozen in the snapshot, under a notice that says so, gives the snapshot date and links to a retry. The hash shown is the row's `reportSha256`. **[Proposed]** ([ADR 0024](../adr/0024-frozen-report-fallback.md))

For an address on the leaderboard whose live report is not in the cache: the same saved report at once, under a notice that says the live audit is running and gives the copy's date. The audit runs after the response; the page asks again 3, 15, 30, 50 and 75 seconds later and shows the live report when it is ready, and a link does the same by hand. Any other address waits for its audit, about half a minute. **[Decided 2026-12-23]** ([ADR 0040](../adr/0040-saved-copy-first.md))

Chart details **[Proposed]**:

- The plan asks for an account-value chart, but account value includes deposits and withdrawals, so the drawdown shading is taken from the return index. Both are drawn: account value as the line, with the periods when the index sits below its running peak shaded. (open question 7)
- Points are the actual readings, not interpolated, so a coarse record looks coarse.

Share **[Plan; behaviour Proposed]**: the button copies the page URL and offers a prefilled X post. The share image shows the brand, the shortened address, the verdict sentence and the "past data only" line. It is first in the cut order.

Rules added while building the share image **[Proposed]** ([ADR 0021](../adr/0021-snapshot-layout-and-share-image.md)):

- The image shows those four things and nothing else: no figures, no rank, no chart, no logo. It is drawn in the site's theme. **[Decided]** ([ADR 0022](../adr/0022-visual-theme.md))
- Every state is an image, answered `200`: for an error state the sentence is the error sentence of 5.6 and there is no verdict; for a malformed address there is no address.
- The page's metadata carries `og:image` and `twitter:image` (both the image route, as absolute URLs), a large-image card, a title and a description. The title is the agent's name for a listed address and the shortened address for any other ([ADR 0036](../adr/0036-agent-name-in-title.md)). The description is the verdict sentence, or the error sentence. The page stays `noindex`.
- Absolute URLs are built from the site URL setting (7.6).
- The image reads the page's cached report and adds no upstream request.

Event timeline **[Plan; content Proposed]** ([ADR 0023](../adr/0023-event-timeline.md)): deposits, withdrawals, transfers and liquidations from ledger updates. It follows the account-value chart: a line saying what the ledger holds and whether the budget ran out, a total per kind that occurred, and the listed events, latest first, each with its date, kind and dollar amount ("n/a" when Hyperliquid states none). As first written: third in the cut order, and its content is not defined further in the plan. (open question 10)

## 5.4 Leaderboard **[Plan]**

- 25+ known AI agents and vaults.
- Columns **[Proposed set]**: rank, name, kind (account or vault), "AI agent" claim source (link), return, worst drop, risk-adjusted return, vs BTC, record length. Under the name: the shortened address, and "Data up to <time>", the row's last reading, to set beside its audit page's (feedback of 2026-12-23). With nine columns the table fits a 1280-pixel window; narrower, it scrolls sideways inside its panel and the page does not.
- Where the site audits the list itself (`AUDIT_LEADERBOARD=live`), the page counts down, in hours, minutes and seconds, to the next address that falls due. There is no single update of the whole board: each address has its own 3-hour slot ([ADR 0025](../adr/0025-live-leaderboard.md)), so with 26 addresses one falls due about every 7 minutes. When the time has passed the page says so and asks for a newer board once a minute. **[Decided, feedback of 2026-12-23; the per-address form Proposed]**
- Sorted by risk-adjusted return. Ranking rules are in [leaderboard snapshot](06-leaderboard-snapshot.md).
- Short-record, zero-drop and not-computable entries are listed below the ranked ones without a rank, with the reason shown. **[Plan; Decided]**
- A figure that is `null` shows "n/a", never a blank. **[Proposed]**
- The AI claim column shows "Describes itself as AI-driven" as a link to the source, or says there is no sourced claim. The page says how many listed addresses have one. **[Plan: "the page says how many were found"]**
- The leaderboard is live ([ADR 0025](../adr/0025-live-leaderboard.md)). Each address is re-audited about every 3 hours, one at a time, by the same engine and page budgets as its audit page. **[Handover; rules Proposed]**
- The page says when the board was updated ("Updated X minutes ago" **[Handover]**; the time itself without JavaScript) and the time of its oldest figures. **[Proposed]**
- A listed address with no figures at this update is named under the table with the reason, never dropped in silence. **[Proposed]**
- A row's audit page is computed on its own and can differ, and the page says so. When its live fetch fails, the audit page shows the address's report from the latest daily copy instead. **[Proposed]** ([ADR 0024](../adr/0024-frozen-report-fallback.md))
- The page links to the daily copies on the method page. **[Handover]**
- When the build may not audit and has no daily copy, the page says the leaderboard has not been computed. **[Proposed]**
- Every row links to `/a/<address>`. **[Plan]**
- The dated copies and their hashes are on the method page. **[Handover]** The live board shows no hash: it cannot be checked against a file.
- No wording that reads as a recommendation. **[Plan]**

## 5.5 Method page **[Plan]**

Written by Priyansh; never cut. It must contain, generated from the same constants the engine uses so the two cannot drift **[Proposed]**:

- every figure's definition and its known limits;
- the stitching rule and what "reading spacing" means;
- the constants (36-hour daily-resolution gap, 30 days, 20 closing fills, 10,000 fills, 20% BTC fall, 6 decimals);
- every flag code in plain English;
- how to verify a report hash and the snapshot hash;
- the one-line ranking rule, the reasons a row is unranked, and that the ratio is only informative for profitable accounts ([ADR 0006](../adr/0006-leaderboard-ranking.md));
- the changelog.

## 5.6 API route

`GET /api/audit?address=<address>` **[Plan]**

Success: `200`, body is the canonical report bytes, with headers `Content-Type: application/json`, `X-Report-SHA256`, and `Cache-Control: public, s-maxage=600`. **[Proposed]**

Errors: body `{ "error": { "code", "message", ...details } }`. **[Proposed]**

| Case | Status | `code` | What the visitor sees |
| --- | --- | --- | --- |
| Not `0x` + 40 hex | 400 | `invalid_address` | "That doesn't look like a Hyperliquid address." |
| Agent wallet **[Plan]** | 422 | `agent_wallet` | A clear message that agent wallets hold no history, asking for the master or sub-account address; a link to the master's audit if the API reveals it |
| Never used / empty **[Plan]** | 404 | `no_history` | "No trading history found for this address." |
| Hyperliquid rate limit after retries **[Plan]** | 503 | `rate_limited` | "Hyperliquid is busy. Try again in a minute." with `Retry-After` |
| Hyperliquid error, timeout or unexpected shape | 502 | `upstream_error` | "Couldn't reach Hyperliquid." |
| The visitor has started too many new audits **[Proposed]** ([ADR 0028](../adr/0028-per-visitor-limit.md)) | 429 | `too_many_audits` | A sentence asking them to try again in a minute, with `Retry-After` |

Short record is not an error: it is a `200` with the badge. **[Plan]** So is a record that is not computable. **[Decided]** ([ADR 0018](../adr/0018-floored-records-not-computable.md))

Rules added while building the route **[Proposed]** ([ADR 0019](../adr/0019-live-cache-and-audit-page-rendering.md)):

- The error body carries `code`, `message` (the visitor sentence) and, for `agent_wallet`, `master`. Internal details (`reason`, upstream status) go to the log, not the response.
- `Retry-After` is 60 seconds. A `rate_limited` or `upstream_error` result is held for 60 seconds (`TRANSIENT_ERROR_LIFE`); every other result for 10 minutes.
- One live audit spends at most 45 seconds on Hyperliquid (`AUDIT_DEADLINE_MS`), then answers `upstream_error`. The routes that run an audit set `maxDuration` to 60 seconds.
- Error responses are `Cache-Control: no-store`.
- A failure that is none of the cases above is a `500` with code `internal_error`.
- The page `/a/<address>` answers `200` for every state, including errors; the statuses above are the API route's.

The per-visitor limit **[Proposed]** ([ADR 0028](../adr/0028-per-visitor-limit.md)): a visitor, counted by IP address, may start 5 new audits at once and one more each minute, across the audit page, the share image and this route. Only an audit that has to be computed counts; a cached report is free. With none left the answer is `too_many_audits`: `Retry-After` is the seconds until the next one (at most 60), the response is `no-store`, and it is never kept for the address. The share image for it is `no-store` too. No frozen report stands in for it.

The frozen-report fallback **[Proposed]** ([ADR 0024](../adr/0024-frozen-report-fallback.md)): for an address in the published snapshot, a `rate_limited` or `upstream_error` result is replaced by a `200` with the snapshot's report bytes for that address. Every success carries `X-Report-Source`, `live` or `snapshot`; a snapshot answer also carries `X-Snapshot-Date` and `Cache-Control: public, s-maxage=60`. The other error cases, and addresses not in the snapshot, are unchanged.

The visitor-facing sentences above are placeholders for Priyansh's wording.

All error states are tested, and no page breaks on a bad address. **[Plan, day-6 check]**

## 5.7 Non-functional **[Proposed]**

- Works without client-side JavaScript for reading a report (server-rendered); the chart, ⓘ popovers and share are progressive. The audit page therefore renders in one piece, with no streamed loading state. **[Proposed]** ([ADR 0019](../adr/0019-live-cache-and-audit-page-rendering.md))
- The download button saves the bytes the page was rendered from, so the file always matches the hash shown beside it. **[Proposed]**
- Responsive from 360 px wide.
- One dark theme in the Hyperliquid palette. **[Decided]** ([ADR 0022](../adr/0022-visual-theme.md))
- The home page's search button shows that an audit is running, since the audit page itself has no loading state.
- Accessibility: keyboard-reachable ⓘ popovers, a text table of the chart's data, colour not the only carrier of meaning.
- Search indexing **[Proposed]** ([ADR 0031](../adr/0031-search-indexing.md)): the home page, the leaderboard, the method page and the audit pages of listed addresses that show a report are indexable, each with its canonical address. Every other audit page is `noindex`. `/robots.txt` disallows `/api/` and `/search`; `/sitemap.xml` lists exactly the indexable pages. A preview deployment is not indexed at all.
- No cookies, no accounts, no personal data stored. Analytics choice is open. (open question 12)
