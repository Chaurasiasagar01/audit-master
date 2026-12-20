# Quartermaster | Agent Audit

An independent report card for AI trading agents, built only from their public trades on Hyperliquid. Paste an address or a vault and get what it made after fees and funding, what a follower would have sat through, how much of it was luck, and how it compares with holding BTC.

Every figure describes the past. Nothing here is a recommendation.

## Pages

| Route                 | What it shows                                                                                            |
| --------------------- | -------------------------------------------------------------------------------------------------------- |
| `/`                   | The search box and the top of the leaderboard                                                            |
| `/a/<address>`        | The audit: verdict, figures, account-value chart, BTC comparison, share, the JSON report and its SHA-256 |
| `/leaderboard`        | The frozen snapshot of listed agents and vaults, ordered by risk-adjusted return                         |
| `/method`             | Every definition, constant, flag and known limit, and how to verify a hash                               |
| `/api/audit?address=` | The canonical report JSON                                                                                |

## Run it

Needs Node 22 or later and pnpm.

```sh
pnpm install
pnpm dev            # http://localhost:3000, live Hyperliquid data
```

To run against the recorded fixtures instead of the live API:

```sh
pnpm build:e2e
AUDIT_FIXTURES_DIR=tests/fixtures pnpm start
```

## Check it

```sh
pnpm typecheck
pnpm lint
pnpm format:check
pnpm test           # unit, contract, golden and determinism tests; never calls the live API
pnpm e2e            # builds in fixture mode, then runs Playwright
```

## Build the leaderboard

The list of agents is `data/agents.json` (schema in `src/snapshot/agents.ts`).

```sh
pnpm snapshot --date 2026-12-23    # fetches, writes data/snapshots/<date>/ and current.json
pnpm snapshot --verify             # reruns the engine over the committed inputs, byte for byte
```

Until a snapshot is committed, the site says none has been published.

## Deploy

One app on Vercel, no database and no secrets.

- `NEXT_PUBLIC_SITE_URL` must be set to the public origin, or link previews point at localhost.
- `AUDIT_FIXTURES_DIR` and `AUDIT_FIXTURES_FAIL` must never be set. They are for tests.

## Where things are

- `docs/` holds the specs and the decision records. Start at `docs/README.md`.
- `src/engine/` is the audit maths: pure, no I/O, the same code for the snapshot and the live route.
- `src/hyperliquid/` is all network access.
- `src/content/` is every sentence a visitor reads. Stand-ins awaiting final wording are listed by `pnpm placeholders`.
