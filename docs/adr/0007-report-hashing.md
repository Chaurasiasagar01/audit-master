# ADR 0007: Canonical report JSON, SHA-256, published on site and repo only

- Status: Accepted
- Date: 2026-12-20
- Source: plan (hash of inputs on each report; downloadable JSON with its SHA-256; 6-decimal rounding; byte-identical reruns; published snapshot hash); Sagar's answer on 2026-12-20 that nothing is written onchain in v1.

## Context

The product's claim to independence rests on anyone being able to check its numbers. The plan's summary mentions "a hash onchain" as a Launch Lab habit, while the v1 sections only say the hash is published.

Re-fetching from Hyperliquid later does not return the same inputs, because the `allTime` series is resampled as an account ages.

## Decision

- Reports are serialised in a canonical form: UTF-8, sorted keys, no insignificant whitespace, derived figures rounded to 6 decimals, raw API values kept as the strings the API returned, no wall-clock time.
- Three hashes, all SHA-256:
  - `inputsHash`, inside the report, over the canonical raw inputs, without the ledger ([ADR 0020](0020-ledger-not-in-inputs-hash.md));
  - the report hash, over the canonical report bytes, shown beside the download and sent as a response header;
  - the snapshot hash, over the leaderboard file.
- The report embeds the readings and BTC closes its return-index figures were built from. Fills are covered by `inputsHash` and summarised, not embedded.
- The snapshot hash is published on the site and committed to the repo. No onchain transaction in v1.

## Alternatives considered

- **Write the snapshot hash onchain.** Stronger timestamp evidence, but needs a chain, a funded signing key and a secret in an app that otherwise has none. Deferred, not rejected.
- **A decimal library for all arithmetic.** Guards against float surprises, but IEEE-754 basic operations are already deterministic across runs, and rounding to 6 decimals is fixed by the plan.

## Consequences

- A git commit is the only timestamp evidence for a snapshot.
- Anyone with a report file can recompute its return-index figures from the embedded readings without calling Hyperliquid.
- Trade-level figures can only be recomputed by someone holding the same fills; the snapshot keeps its raw inputs for that reason.
- Any change to rounding, key names or definitions changes hashes and needs a `schemaVersion` or `methodVersion` bump and a changelog entry.
