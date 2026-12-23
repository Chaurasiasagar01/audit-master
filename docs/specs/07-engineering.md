# 7. Engineering: stack, layout, testing, deployment

Tags are explained in the [docs index](../README.md).

## 7.1 Stack ([ADR 0001](../adr/0001-tech-stack.md))

Fixed by the plan: Next.js on Vercel, audit logic in TypeScript in the same app, a script that builds the snapshot as JSON committed to the repo, no server-side secret. **[Plan]**

Chosen to complete it **[Proposed]**:

| Concern | Choice | Why |
| --- | --- | --- |
| Framework | Next.js (App Router), React | Plan; static pages, cached server rendering and route handlers in one app |
| Language | TypeScript, `strict` | Plan; the engine is maths on external data |
| Package manager | pnpm | Fast, strict lockfile |
| Styling | Tailwind CSS | Small surface, no runtime |
| UI primitives | Radix primitives (via shadcn/ui) for popover, tooltip, dialog | Accessible ⓘ popovers without writing focus handling |
| Chart | Recharts | React-native SVG charts with shaded reference areas for drawdowns |
| Validation | Zod | Parse every Hyperliquid response and the agent list at the boundary |
| Hashing | SHA-256 from the platform (`node:crypto` / Web Crypto) | No dependency |
| Share image | Next.js image response (`next/og`) | No headless browser |
| Unit tests | Vitest | Fast, TypeScript-first |
| End-to-end tests | Playwright | The day-5 and day-6 checks are browser checks |
| Lint and format | ESLint, Prettier | Standard |
| Scripts | `tsx` | Runs the snapshot and reconcile scripts from the same source |
| CI | GitHub Actions | Assumes the repo is hosted on GitHub (open question 15); see 7.5 |
| Hosting | Vercel | Plan |

Not used in v1: a database, authentication, wallet connect, an LLM, a job queue. **[Plan]**

Versions are the current stable releases when the app is scaffolded, pinned by the lockfile. No version numbers are asserted here.

## 7.2 Repository layout **[Proposed]**

```
src/
  app/                    routes: /, /a/[address] (+ opengraph-image), /leaderboard, /method, /api/audit
  components/             figures, chart, badges, search box, leaderboard table
  lib/                    display formatting and pure presentation helpers
  engine/                 pure, no I/O
    stitch.ts             window stitching and resolution
    returnIndex.ts        step returns, index, broken-step rules
    figures.ts            return, worst drop, days underwater, worst week/period, BTC
    trades.ts             closing fills, win rate, luck check, fees
    timeline.ts           the event timeline: ledger updates classified and totalled
    reconcile.ts          reconciliation numbers
    verdict.ts            template selection and fill
    report.ts             assemble, round, canonicalise, hash
    leaderboard.ts        ranking and the leaderboard file
    constants.ts          every threshold, used by the engine and the method page
  snapshot/               the agent-list schema; building, writing, reading and verifying a snapshot
  hyperliquid/            I/O
    client.ts             POST, timeout, retry on 429
    schemas.ts            Zod schemas for each response
    paging.ts             forward paging and de-duplication
    fetchInputs.ts        address -> AuditInputs
    cache.ts              cache interface; disk implementation
    platformCache.ts      live implementation (platform data cache)
    fixtureMode.ts        test-only: replay recorded responses in the running app
  content/                verdict templates, ⓘ texts, flag texts (Priyansh's wording)
scripts/
  snapshot.ts             builds the frozen leaderboard
  reconcile.ts            day-1 reconciliation check on named accounts
  record-fixtures.ts      records tests/fixtures/responses from the live API
data/
  agents.json
  snapshots/
tests/
  fixtures/               recorded API responses; agents.json, the fixture list
  golden/                 committed hashes and the fixture leaderboard
  e2e/
docs/
```

The seam that matters ([ADR 0002](../adr/0002-one-engine-two-outputs.md)):

```ts
fetchInputs(address, cache): Promise<AuditInputs>   // all I/O
buildReport(inputs: AuditInputs): Report            // pure
```

Nothing under `engine/` imports from `hyperliquid/`, `app/`, the clock or the environment. A lint rule enforces it.

## 7.3 Caching and limits ([ADR 0008](../adr/0008-caching-and-rate-limits.md))

- Live audits: the report for an address is cached for 10 minutes on the server, and the API response carries `s-maxage=600` so the CDN absorbs repeat hits. **[Plan]**
- BTC candles: one cached response shared by all audits. **[Proposed]**
- Daily-copy script: a disk cache for the run. **[Plan]** Requests are paced by rate-limit weight.
- Leaderboard and home: static, regenerated in the background every 5 minutes. A regeneration audits only the address that is due (one about every 7 minutes for 26 addresses), paced under 500 weight a minute, so visitor traffic to these pages never waits for Hyperliquid and never multiplies its load. ([ADR 0025](../adr/0025-live-leaderboard.md))
- 429 from Hyperliquid: back off and retry. **[Plan]**

Vercel functions have no durable disk, so the plan's "disk cache" applies to the script; the live route uses the platform's data cache.

- Every request the site sends to Hyperliquid, for a visitor or for the leaderboard, draws on one allowance of 1,200 weight a minute per server process. A request waits for it; one that would wait past its audit's deadline is answered `rate_limited` without calling Hyperliquid, and logged with `reason: "budget"`. **[Proposed]** ([ADR 0027](../adr/0027-shared-weight-budget.md))

- Each visitor, counted by IP address, may start 5 new audits at once and one more each minute; cached reports are free. With none left the answer is `too_many_audits`, logged as `visitor_limited` without the IP address. **[Proposed]** ([ADR 0028](../adr/0028-per-visitor-limit.md))
- State that all routes must share (the weight allowance, the visitors' allowances) is kept once per process through `src/app/_lib/processWide.ts`: Next gives pages and route handlers separate copies of module state. **[Measured]**

Both limits are per process. A limit that holds across function instances needs the host's firewall or a store, and is still to be decided. (open question 5)

## 7.4 Testing

| Layer | What | From |
| --- | --- | --- |
| Unit | Each engine function against small hand-built cases, including every broken-step rule and every `null` case | **[Proposed]** |
| Golden | 2 accounts whose figures match a hand calculation in a spreadsheet | **[Plan, day 2]** |
| Determinism | Build each fixture's report twice and compare bytes; compare against the committed hash | **[Plan, day 3]** |
| Contract | Recorded API responses parse against the schemas | **[Proposed]** |
| Verdict lint | No template contains recommendation wording (Priyansh's list of 2026-12-22) | **[Decided]** |
| Content lint | No other string in `src/content` contains it, outside two descriptive uses | **[Proposed]** |
| Leaderboard | Ranking edges, list validation, two snapshot runs with identical bytes, the fixture leaderboard against its committed copy | **[Proposed]** |
| Share image | The function that returns the image's text, for every state | **[Proposed]** |
| End-to-end | Every leaderboard row opens its audit page; every error state renders; a bad address breaks no page; the share image is a 1200 by 630 PNG in every state | **[Plan, days 5 and 6]** |
| Smoke | After deploy: home, one audit, leaderboard, method, one error state | **[Plan, day 7]** |

Tests never call the live API. Fixtures are recorded responses. **[Proposed]** Playwright runs the built app with `AUDIT_FIXTURES_DIR=tests/fixtures`, which makes the server replay the recordings with the clock fixed to the recording time; two reserved addresses force `rate_limited` and `upstream_error`. ([ADR 0019](../adr/0019-live-cache-and-audit-page-rendering.md)) The test server also sets `AUDIT_FIXTURES_FAIL`, which makes the live fetch of one listed fixture fail, so the frozen-report fallback is tested. ([ADR 0024](../adr/0024-frozen-report-fallback.md)) The per-visitor limit is off in fixture mode except for the visitor named in `AUDIT_FIXTURES_LIMIT_VISITOR`, which the test server sets. ([ADR 0028](../adr/0028-per-visitor-limit.md)) The saved copy first is off in fixture mode except for the address named in `AUDIT_FIXTURES_SAVED_COPY_FIRST`, which the test server sets. ([ADR 0040](../adr/0040-saved-copy-first.md))

The leaderboard is tested against a snapshot of the six recorded accounts. `pnpm e2e` first runs `pnpm build:e2e`, which builds that snapshot from `tests/fixtures/agents.json` into `tests/fixtures/snapshots` (not committed) and builds the app in fixture mode, so the static pages read it. The fixture list carries no AI-agent claim and is not `data/agents.json`. ([ADR 0021](../adr/0021-snapshot-layout-and-share-image.md))

One check is human: someone who is not on the team reads a report and explains it back correctly. **[Plan, day 4]**

## 7.5 CI **[Proposed]**

On every pull request: install, typecheck, lint, unit tests, determinism check, agent-list validation, build, end-to-end tests against the build.

The newest committed copy is checked too: every report in `data/snapshots/<date>/reports` must hash to its row, and ranking the reports again must reproduce `leaderboard.json` and its hash. It is a unit test (`tests/unit/snapshot/snapshot.test.ts`), as is the agent-list validation; both are skipped, by name, until `data/agents.json` and a snapshot are committed.

## 7.6 Deployment **[Plan: Vercel; details Proposed]**

- Production deploys from `main`; every pull request gets a preview deployment.
- No environment secrets. The only configuration is public: site URL and brand name.
- The site URL is `NEXT_PUBLIC_SITE_URL` (`src/content/site.ts`). It defaults to `http://localhost:3000` and **must be set for a deployment**: link previews need absolute URLs, and the domain is not decided (open question 15). **[Proposed]**
- `AUDIT_LEADERBOARD=live` **must be set for a deployment**: it lets the site audit the list. Without it the leaderboard is the latest daily copy and is never refreshed. ([ADR 0025](../adr/0025-live-leaderboard.md))
- The leaderboard pages set `maxDuration` to 300 seconds; the host plan must allow it. **Not verified.**
- `AUDIT_FIXTURES_DIR` must never be set in a deployment. Neither must `AUDIT_FIXTURES_FAIL` or `AUDIT_FIXTURES_LIMIT_VISITOR`, which are read only when the first is set.
- The per-visitor limit reads the visitor's IP address from `x-real-ip` or `x-forwarded-for`, which the host must set itself. Vercel does. ([ADR 0028](../adr/0028-per-visitor-limit.md))
- Security headers: content security policy, `X-Content-Type-Options`, `Referrer-Policy`, frame denial. Set in `next.config.ts`. The policy has no nonce, so static pages stay static; it allows the app's own inline scripts and styles. **[Proposed]**
- Rollback is Vercel's instant rollback to the previous deployment.
- Logging: structured server logs for each audit (address, duration, upstream calls, error code). Addresses are public data.
- Error monitoring: a fault while answering a request is a `request_error` line, and a fault in a visitor's browser is a `client_error` line, sent to `POST /api/client-error`. Neither carries an IP address. There are no alerts. **[Proposed]** ([ADR 0029](../adr/0029-analytics-and-error-monitoring.md))
- Analytics: Vercel Web Analytics, page views only, no cookie, rendered only on Vercel. **It must be switched on in the Vercel project.** **[Proposed]** ([ADR 0029](../adr/0029-analytics-and-error-monitoring.md))

Domain, Vercel team and repo host are not stated in the plan. Decided by the handover for milestone 7: Sagar's own Vercel account, project `agent-audit` on its `.vercel.app` address, moving under quartermasterlabs.com later. (open question 15)

## 7.7 Build plan and its checks **[Plan]**

Each day ends with a check, and nothing moves on until it passes. Dates are from the plan; today is Sunday 20 December 2026, the plan's day 2.

| Day | Developer | Check that ends the day | Status |
| --- | --- | --- | --- |
| 1 (Sat 19 Dec) | Fetch layer for the six request types, with paging and a disk cache. Pull 5 known accounts end to end | Spacing of portfolio readings measured; PnL reconciles with fills, fees and funding on 3 accounts | Spacing measured. Fetch layer built; 8 addresses recorded as fixtures. Reconciliation run on 3 accounts and 1 vault: 2 reconcile within 0.05%, 2 fail for known reasons ([evidence](02-data-sources.md#day-1-measurements-measured)). |
| 2 (Sun 20 Dec) | Return index, worst drop, days underwater, worst week, BTC comparison | Figures match a hand calculation in a spreadsheet for 2 accounts | Engine built. Readings for 2 accounts exported to `tests/golden/*.readings.csv`; an independent decimal recomputation matches to 6 decimals. The hand calculation in a spreadsheet is still owed by a person. |
| 3 (Mon 21 Dec) | Trade figures, short-record rule, report JSON and its hash | Same inputs give a byte-identical report on two runs | Passes for all 6 recorded accounts, against committed hashes (`tests/golden/report-hashes.json`). |
| 4 (Tue 22 Dec) | Audit page and the API route | Someone who isn't us reads a report and explains it back correctly | Audit page, API route, home search and method page built; Playwright covers them against the fixtures. The read-back by an outsider is still owed by a person. |
| 5 (Wed 23 Dec) | Leaderboard: run the list, freeze the snapshot, rank | Every leaderboard row opens its audit page; the snapshot hash is published | Built and merged with a frozen snapshot, then changed on 2026-12-20 by the handover: the leaderboard is live ([ADR 0025](../adr/0025-live-leaderboard.md)). `data/agents.json` holds 17 vaults, all checked against the live API; the first dated copy is committed. Playwright passes against the six recorded fixtures. |
| 6 (Thu 24 Dec) | Share image, error states, rate-limit handling | All error states tested; no page breaks on a bad address | Error states built and tested. Share image built: a 1200 by 630 PNG in every state, tested. |
| 7 (Fri 25 Dec) | Deploy, smoke test, fix | Live, and the thread is out | Not deployed. The handover for milestone 7 was built on 2026-12-21 ahead of it: the list of 26, the perps-only history dropped ([ADR 0034](../adr/0034-perp-windows-dropped.md)), the latest events in the timeline ([ADR 0035](../adr/0035-timeline-latest-events.md)), the agent's name in the title ([ADR 0036](../adr/0036-agent-name-in-title.md)). Still to do: the choice of error alerts, the deployment to Sagar's Vercel account as `agent-audit`, the smoke test with the five things never tested on a host (the shared cache, the function limit, the IP headers, page views, previews out of search), and a fresh daily copy, since no saved copy is of the current method. |

The repo held only a README and `.gitignore` when these specs were written, so the build is about a day behind the plan's dates.
