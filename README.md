# Quartermaster | Agent Audit

An independent report card for AI trading agents, built only from their public trades on Hyperliquid. Paste an address or a vault and get what it made after fees and funding, what a follower would have sat through, how much of it was luck, and how it compares with holding BTC.

Every figure describes the past. Nothing here is a recommendation.

## Pages

| Route                 | What it shows                                                                                            |
| --------------------- | -------------------------------------------------------------------------------------------------------- |
| `/`                   | The search box and the top of the leaderboard                                                            |
| `/a/<address>`        | The audit: verdict, figures, account-value chart, BTC comparison, share, the JSON report and its SHA-256 |
| `/leaderboard`        | The live leaderboard of listed agents and vaults, ordered by risk-adjusted return                        |
| `/method`             | Every definition, constant, flag and known limit, and how to verify a hash                               |
| `/api/audit?address=` | The canonical report JSON                                                                                |

## Run it

### 1. What you need

- Node 22 or later (`node -v`).
- pnpm 12 (`pnpm -v`). If it is missing: `corepack enable`, which installs the version `package.json` names.
- Nothing else. There is no database, no account and no `.env` file to create.

### 2. Install

```sh
git clone https://github.com/Chaurasiasagar01/audit-master.git
cd audit-master
pnpm install
```

### 3. Start it

```sh
pnpm dev
```

Open http://localhost:3000. Stop it with Ctrl+C.

This is the development server, with live Hyperliquid data: pasting an address calls Hyperliquid's public API, so it needs the internet, and a busy address can take a minute. The leaderboard shows the latest saved daily copy from `data/snapshots` and calls nothing.

To try it, paste any Hyperliquid address or vault into the search box, or open one directly: http://localhost:3000/a/0xdfc24b077bc1425ad1dea75bcb6f8158e10df303 (the HLP vault).

### 4. Other ways to run it

**As it runs in production** (a built app, live data):

```sh
pnpm build
pnpm start          # http://localhost:3000
```

Add `AUDIT_LEADERBOARD=live` in front of both commands to have the leaderboard re-audit the listed addresses itself. Without it the leaderboard is the latest daily copy.

**Offline, on recorded data** (no call to Hyperliquid, the same answers every time):

```sh
pnpm build:e2e
AUDIT_FIXTURES_DIR=tests/fixtures pnpm start
```

Only the addresses in `tests/fixtures/accounts.json` can be audited this way. Any other address fails.

### 5. Settings

All optional on your own machine. Set them in front of the command, as above.

| Variable               | What it does                                                                                     | Default                 |
| ---------------------- | ------------------------------------------------------------------------------------------------ | ----------------------- |
| `NEXT_PUBLIC_SITE_URL` | The public address, used in link previews and share links. Read when the app is built            | `http://localhost:3000` |
| `AUDIT_LEADERBOARD`    | `live` makes the leaderboard re-audit each listed address about every 3 hours                    | the latest daily copy   |
| `SENTRY_DSN`           | A Sentry project's DSN. Faults are then also sent to Sentry, which alerts on them                | not set: the log only   |
| `AUDIT_FIXTURES_DIR`   | A folder of recorded responses to replay in place of Hyperliquid. For tests and offline use only | not set: live data      |

### 6. If it does not start

- **`pnpm: command not found`**: run `corepack enable`, then open a new terminal.
- **The Node version is refused**: install Node 22 or later.
- **Port 3000 is in use**: `pnpm dev --port 3001`, or `pnpm start --port 3001`.
- **`pnpm start` says there is no build**: run `pnpm build` first.
- **An audit says Hyperliquid is busy or could not be read**: the public API limits requests. Wait a minute and try again.
- **An audit fails for every address after an offline run**: the app was built or started with `AUDIT_FIXTURES_DIR` set. Run `pnpm build` and `pnpm start` again without it.

## Check it

```sh
pnpm typecheck
pnpm lint
pnpm format:check
pnpm test           # unit, contract, golden and determinism tests; never calls the live API
pnpm e2e            # builds on the recorded data, then runs the browser tests
```

The browser tests need a browser once: `pnpm exec playwright install chromium`.

## Build the leaderboard

The list of agents is `data/agents.json` (schema in `src/snapshot/agents.ts`).

The site re-audits each listed address about every 3 hours, one at a time, when `AUDIT_LEADERBOARD=live` is set (ADR 0025). Without it, as in local builds and CI, it shows the latest daily copy and calls nothing.

A scheduled GitHub Action saves a dated copy of the leaderboard each day. By hand:

```bash
pnpm snapshot --date 2026-12-23    # calls the live API; writes data/snapshots/<date>/ and current.json
pnpm snapshot --verify             # checks the newest copy from its reports, no network
```

## Deploy

One app on Vercel, no database, and one optional secret.

- `NEXT_PUBLIC_SITE_URL` must be set to the public origin, or link previews point at localhost.
- `AUDIT_LEADERBOARD=live` must be set, or the leaderboard is the latest daily copy and never refreshes.
- `AUDIT_FIXTURES_DIR`, `AUDIT_FIXTURES_FAIL`, `AUDIT_FIXTURES_LIMIT_VISITOR` and `AUDIT_FIXTURES_SAVED_COPY_FIRST` must never be set. They are for tests.

- Switch on Web Analytics in the Vercel project, or no page view is counted (ADR 0029).

- `SENTRY_DSN`, optional: the DSN of a Sentry project. With it, every fault is also sent to Sentry, which groups them and emails an alert (ADR 0039). Set it in the host's environment, never in the repository.

Faults are lines in the server log: `request_error` from the server, `client_error` from visitors' browsers. Without `SENTRY_DSN` nothing alerts on them.

A visitor may start 5 new audits at once and one more each minute; cached reports are free (ADR 0028). The count is by IP address and is kept in each server process.

## Where things are

- `docs/` holds the specs and the decision records. Start at `docs/README.md`.
- `src/engine/` is the audit maths: pure, no I/O, the same code for the leaderboard, its daily copies and the live route.
- `src/hyperliquid/` is all network access.
- `src/content/` is every sentence a visitor reads. Stand-ins awaiting final wording are listed by `pnpm placeholders`, and written as a sheet by `pnpm placeholders --csv <file>`.
