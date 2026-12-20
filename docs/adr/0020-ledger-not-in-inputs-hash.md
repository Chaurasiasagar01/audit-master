# ADR 0020: `inputsHash` does not cover the ledger

- Status: Superseded by [ADR 0023](0023-event-timeline.md) on 2026-12-20: the event timeline was built, so the ledger is fetched by every caller and is back in the hash, as the third point of the decision below provides.
- Date: 2026-12-20
- Source: Sagar's answer on 2026-12-20 to open question 27. Amends [ADR 0007](0007-report-hashing.md).

## Context

`inputsHash` was the SHA-256 of the whole inputs object, which has a `ledger` field. Only some callers fetch the ledger: the reconcile script and the fixture recordings did, the live route does not. So the same account had two `inputsHash` values and two report hashes, depending on who built the report. The committed golden hashes were built with the ledger, and fixture mode had to read the ledger recordings only to reproduce them.

The leaderboard needs the opposite: a row's `reportSha256` must be the hash a live audit of the same inputs shows, or the claim "a live audit and a leaderboard row agree" cannot be checked.

No figure is built from the ledger in v1. The event timeline, which would use it, is third in the cut order and not built.

## Decision

- `hashInputs` leaves the `ledger` field out. `inputsHash` covers the role, the history (`portfolio` or `vaultDetails`), the fills and their completeness, the funding and its completeness, and the BTC candles.
- The snapshot script, the live route and fixture mode do not fetch the ledger. A caller that does fetch it (the reconcile script) gets the same hashes.
- When a figure or the event timeline is built from the ledger, the ledger joins the hash, with a `methodVersion` bump and a changelog entry.
- `methodVersion` stays `1.0.0`: nothing had been published. The change is in the changelog.

## Alternatives considered

- **Keep the ledger in the hash and have no caller fetch it.** No engine change, but the hash would change again the first time anything fetched the ledger, for data no figure reads.
- **Fetch the ledger everywhere.** Up to five more requests per live audit against a 1,200-weight-per-minute limit, for data no figure reads.

## Consequences

- A leaderboard row and a live audit built from the same responses have the same report hash. The end-to-end tests check this for every fixture row.
- The golden hashes in `tests/golden/report-hashes.json` were re-exported. No figure changed.
- `inputsHash` no longer vouches for deposits and withdrawals. The method page says so.
