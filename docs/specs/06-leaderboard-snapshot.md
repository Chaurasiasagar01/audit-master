# 6. Leaderboard and its daily copies

Tags are explained in the [docs index](../README.md).

**Changed on 2026-12-20 by Priyansh's handover for milestone 7: the leaderboard is live.** The site re-audits each listed address about every 3 hours, one at a time, and a scheduled job saves a dated copy of the leaderboard once a day. The rules are in [ADR 0025](../adr/0025-live-leaderboard.md). The plan's single frozen snapshot is replaced; the file layout, `leaderboard.json` and the ranking below are unchanged. Where this page says "snapshot" it means a dated copy.

The same engine that serves live audits computes the leaderboard. **[Plan]** The dated copies are JSON committed to the repo. **[Plan; daily per the handover]**

## 6.1 The agent list **[Plan]**

Owned by Priyansh. One file, `data/agents.json`, reviewed like code.

Entry fields **[Proposed shape]**:

```jsonc
{
  "address": "0x…",            // the master, sub-account or vault address, never an agent wallet
  "name": "…",
  "kind": "account",           // "account" | "vault"
  "aiClaim": {                 // omit when there is no source: no source, no label
    "source": "https://…",     // link to who claims it is an AI agent
    "claimedBy": "…"
  },
  "addedOn": "2026-12-21"
}
```

Rules:

- Every "AI agent" label needs its source link. No source, no label. **[Plan]**
- Keep only accounts with 30+ days of history. **[Plan]**
- Agent wallets are flagged during list building and replaced by the master address. **[Plan, day 3]**
- The list file is validated in CI: address format (lower case), no duplicates, source is an https URL, kind is `account` or `vault`, no unknown fields. **[Proposed]** The schema is `src/snapshot/agents.ts`; the script validates the list before it fetches anything.
- The file is a JSON array of entries. **[Proposed]**
- `kind` in the list is checked against Hyperliquid: an entry whose kind disagrees stops the daily copy, and is left off the live board and named under it. The kind on the leaderboard is the engine's. **[Proposed]**
- If too few AI agents publish addresses, the list widens to "strategy vaults and top accounts", labelled AI only where sourced, and the page says how many were found. **[Plan]**

## 6.2 The build script

`pnpm snapshot --date <YYYY-MM-DD>` **[Proposed name]** (`scripts/snapshot.ts`; options `--list`, `--out`, `--cache`):

1. Reads `data/agents.json`.
2. Runs the engine for each address, one at a time, with a disk cache so a rerun does not refetch. **[Plan: "disk cache", "cache permanently for the frozen snapshot"]**
3. Writes one canonical report per address and one leaderboard file.
4. Prints the snapshot hash.

It uses the live page budgets, so a copy is comparable with the site of that day ([ADR 0025](../adr/0025-live-leaderboard.md)), and paces its requests by their rate-limit weight, under 600 a minute. **[Measured 2026-12-20: 1.5 seconds a request was rate limited on a vault with 50,000+ fills]**

`pnpm snapshot --verify` checks the copy that `current.json` names. A copy in the repository holds no raw inputs (`--inputs` writes them; the tests use it), so the check is made from its reports: each must hash to its row, and ranking them again must give `leaderboard.json` and `SHA256SUMS` byte for byte. With inputs, the engine is rerun over them and every file compared. A file under `inputs/` or `reports/` that belongs to no listed address fails the check. **[Proposed]**

Output **[Proposed layout]**:

```
data/snapshots/<YYYY-MM-DD>/
  inputs/<address>.json      the inputs the report was built from: the API responses after paging and de-duplication, canonical JSON
  reports/<address>.json     canonical report, same bytes the live route would serve
  leaderboard.json           canonical leaderboard file
  SHA256SUMS                 hash of every file above, in `shasum -a 256 -c` format
data/snapshots/current.json  { "date": "<YYYY-MM-DD>", "leaderboardSha256": "…" }
```

Keeping the raw inputs lets anyone rerun the engine on them and get the same bytes. That is how the day-3 check ("same inputs give a byte-identical report on two runs") is enforced in CI. (open question 13 covers whether the inputs are committed or stored elsewhere, given their size. As built, they are committed with the snapshot.)

The site reads `current.json` and the `leaderboard.json` it names, and refuses to build when the file's SHA-256 is not the value in `current.json`. **[Proposed]** ([ADR 0021](../adr/0021-snapshot-layout-and-share-image.md))

The site also reads `reports/<address>.json` when the live audit of a listed address fails, and serves it only if it hashes to the row's `reportSha256`. **[Proposed]** ([ADR 0024](../adr/0024-frozen-report-fallback.md)) The report files are deployed with the audit routes; the `inputs` files are not.

An address that fails (for example an agent wallet left in the list) stops the build with a message naming it. A snapshot is never published with silent gaps. **[Proposed]**

One exception **[Decided by Priyansh, 2026-12-22; details Proposed]** ([ADR 0038](../adr/0038-non-json-retry-and-carry-over.md)): when Hyperliquid could not be read for an address (`upstream_error` or `rate_limited`, after the client's retries), the daily copy goes on and that address keeps the report of the copy `current.json` names, byte for byte. The copy records it in `carried.json`, which exists only then and is listed in `SHA256SUMS`:

```jsonc
{ "carried": [{ "address": "0x…", "code": "upstream_error", "fromDate": "2026-12-21" }] }   // fromDate: the copy the report was audited for
```

A report is carried for at most 7 days from the copy it was audited for; after that the build stops at the address ([ADR 0039](../adr/0039-delegated-decisions-and-alerts.md)).

The build still stops when no earlier report can be used (none, one that does not hash to its row, or one of another method or schema version), when the failure is a finding about the address, and when no address at all could be audited afresh. A copy made with `--inputs` never carries over.

## 6.3 `leaderboard.json` **[Proposed shape]**

```jsonc
{
  "schemaVersion": 1,
  "methodVersion": "1.0.0",
  "snapshotDate": "2026-12-23",
  "listed": 27,
  "rows": [
    {
      "rank": 1,                 // null when unranked
      "unrankedReason": null,    // "short_record" | "zero_worst_drop" | "not_computable"
      "address": "0x…",
      "name": "…",
      "kind": "vault",
      "aiClaim": { "source": "https://…", "claimedBy": "…" },   // null when the list has no sourced claim
      "reportSha256": "…",       // SHA-256 of reports/<address>.json
      "asOf": 0,
      "return": 0.12,
      "worstDrop": 0.31,
      "riskAdjustedReturn": 0.387097,
      "vsBtc": -0.18,
      "recordDays": 906.284851
    }
  ]
}
```

The file contains no wall-clock time other than `snapshotDate`, which is an argument to the script.

`name` and `aiClaim` come from the list. Everything else in a row comes from the report, including `kind`. `listed` is the number of rows. The leaderboard's `schemaVersion` is its own (`LEADERBOARD_SCHEMA_VERSION`). **[Proposed]**

## 6.4 Ranking **[Plan; tie and edge rules Decided]** ([ADR 0006](../adr/0006-leaderboard-ranking.md))

1. Ranked rows are sorted by `riskAdjustedReturn`, highest first. The ratio is used as defined, so accounts with a negative return sort below profitable ones by their negative ratio.
2. Unranked rows follow, with `rank: null`:
   - short record **[Plan]**;
   - worst drop of zero, where the ratio shows as "n/a" **[Decided]**;
   - return-index figures not computable **[Proposed]**;
   - profit or loss outside the return above 20% of the account value at the first reading, from before the record or in the skipped steps (`pnl_outside_return`) **[Decided by Priyansh, 2026-12-22]** ([ADR 0037](../adr/0037-pnl-outside-return.md)).
3. Ties, and the order within the unranked group, break by address ascending, so the order is reproducible. **[Proposed]**
4. A row with more than one reason shows the first that applies of `not_computable`, `short_record`, `pnl_outside_return`, `zero_worst_drop`. **[Decided; the place of `pnl_outside_return` Proposed]** (`UNRANKED_REASON_PRECEDENCE`)

The whole rule is one pure function, `rankRows` in `src/engine/leaderboard.ts`.

## 6.5 Publishing the hash **[Plan; Decided]**

The snapshot hash is the SHA-256 of `leaderboard.json`. It is shown on `/leaderboard` and `/method` and committed in `data/snapshots/current.json`. Nothing is written onchain in v1.

## 6.6 Refreshing

A scheduled GitHub Action (`.github/workflows/daily-copy.yml`) saves a copy once a day and commits it; it can also be started by hand. **[Handover: "a GitHub Action can write the daily copy"]** A change to the list takes effect on the live board at the next deployment and in the next copy. Submitted agents go into the list by pull request. **[Plan]** The live board itself needs no job: see [ADR 0025](../adr/0025-live-leaderboard.md).

## 6.7 Acceptance **[Plan, day 5]**

- Every leaderboard row opens its audit page.
- The frozen snapshot's hash is published.
