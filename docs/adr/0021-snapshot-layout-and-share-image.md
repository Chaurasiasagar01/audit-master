# ADR 0021: How the snapshot is stored and tested, and how the share image is made

- Status: Proposed (developer decisions made while building milestone 6 on 2026-12-20; awaiting Sagar's yes)
- Changed by [ADR 0025](0025-live-leaderboard.md) on 2026-12-20: a dated copy holds no raw inputs and is checked from its reports.
- Date: 2026-12-20
- Source: specs 05 and 06, [ADR 0006](0006-leaderboard-ranking.md), [ADR 0008](0008-caching-and-rate-limits.md), applied to the code. Not in the plan.

## Context

Spec 06 fixes the snapshot's files and ranking, and spec 05 the share image's content. Building them needed choices the specs do not make.

## Decision

### Snapshot

1. **Ranking and the leaderboard file are engine code.** `src/engine/leaderboard.ts` is pure and under the engine's lint rules. `rankRows` is the one ranking function; `UNRANKED_REASON_PRECEDENCE` is the one place the precedence lives.
2. **`inputs/<address>.json` is the engine's input object**, in canonical JSON: the responses after paging and de-duplication, which is exactly what `inputsHash` covers plus `ledger: null`. The per-request disk cache stays in `.hl-cache/`, which is not committed.
3. **The determinism check rebuilds from the snapshot alone.** `verifySnapshot` reads each row's name and claim from `leaderboard.json` and its inputs from `inputs/`, reruns the engine, and compares every file byte for byte. `pnpm snapshot --verify` runs it by hand; a unit test runs it in CI on `data/snapshots` once a snapshot is committed.
4. **A row with no claim has `aiClaim: null`**, not a missing key.
5. **A list entry whose `kind` disagrees with Hyperliquid stops the build.** The row's kind is the engine's.
6. **The site refuses a leaderboard whose bytes do not hash to the value in `current.json`.** The build fails rather than publish a wrong hash.
7. **No snapshot is a state, not an error.** Until `data/snapshots/current.json` exists, the home, leaderboard and method pages say that no snapshot has been published.
8. **The clock is read once, to bound the BTC candle request.** The snapshot date is an argument and is the only date in the file.

### Testing against fixtures

9. **A fixture list** `tests/fixtures/agents.json` holds the six recorded accounts, named "Recorded fixture …", with no AI-agent claim. It is not `data/agents.json`.
10. **`pnpm build:e2e`** builds the fixture snapshot into `tests/fixtures/snapshots` (not committed) and then builds the app with `AUDIT_FIXTURES_DIR` set, which makes the static pages read that snapshot. `pnpm e2e` runs it first. CI still runs a plain `pnpm build` before it, so the production configuration is built too.
11. **The fixture leaderboard is committed** as `tests/golden/leaderboard.fixtures.json`, and a unit test compares the engine's output with it.

### Share image

12. **One function decides what the image says.** `shareImageContent` returns the brand, the shortened address, the sentence and the disclaimer. The image is drawn from that value and adds no wording. Its alt text is the same four strings.
13. **The font `next/og` ships; no logo; nothing fetched over the network** (open question 15). First built black on white; it now uses the site's dark theme ([ADR 0022](0022-visual-theme.md)).
14. **The description of a link preview is the verdict sentence**, or the error sentence. The title is the page title. So the preview adds no new wording either.
15. **Caching.** The image reads `audit`, so it shares the page's cached report. The drawn PNG is cached by its content under `use cache: remote` with the report's lifetime, and the response is `s-maxage=600` (60 for a rate limit or upstream failure, `no-store` for a fault of ours).
16. **One audit per render.** `audit` is wrapped in React's `cache`, because the page and its metadata both ask for it.
17. **The site URL** is `NEXT_PUBLIC_SITE_URL`, read in `src/content/site.ts`, defaulting to `http://localhost:3000`. It must be set for a deployment, or link previews point at localhost.

## Alternatives considered

- **Commit the fixture snapshot.** Simpler end-to-end setup, but 4.5 MB of inputs that duplicate the recordings.
- **Store the raw per-request responses as the snapshot inputs.** Closer to "raw", but the engine cannot be rerun on them without the fetch layer's paging.
- **A separate `twitter-image` route.** The same image; the page's metadata points both tags at one route.

## Consequences

- `pnpm e2e` builds the app itself and takes longer.
- A crawler that asks for a preview of a cold address triggers a live audit, the same as a visitor would. Open question 5 (rate limiting) covers both.
- Without `NEXT_PUBLIC_SITE_URL` a deployment's link previews are broken. Nothing checks this at build time.
