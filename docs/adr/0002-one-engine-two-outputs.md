# ADR 0002: One audit engine serves the snapshot script and the live route

- Status: Accepted
- Date: 2026-12-20
- Source: plan (Architecture section and diagram).

## Context

The plan requires that a live audit and a leaderboard row for the same address and dates agree to the decimal, and that the same inputs give a byte-identical report on two runs.

## Decision

A single engine with five steps, as in the plan's diagram: fetch, page and cache; reconcile PnL; build the return index; metrics and verdict; report JSON and hash.

It is split at one seam:

- `fetchInputs(address, cache)` does all I/O and returns the raw inputs.
- `buildReport(inputs)` is pure: no network, clock, environment or randomness.

The snapshot script and the `/api/audit` route both call these two functions and nothing else. Code under `engine/` may not import I/O modules; a lint rule enforces it.

## Consequences

- Agreement between live and frozen figures follows from construction rather than from testing two code paths.
- Every figure can be unit-tested from recorded inputs without the network.
- Reports cannot contain the time they were generated; they carry the time of their last reading instead ([ADR 0007](0007-report-hashing.md)).
- The two callers differ only in the cache they pass in ([ADR 0008](0008-caching-and-rate-limits.md)).
