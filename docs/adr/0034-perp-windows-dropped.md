# ADR 0034: The perps-only history is not kept in the audit inputs

- Status: Accepted for `perpAllTime` (Priyansh's handover for milestone 7 of 2026-12-20: "Drop it. The audit covers the whole account (`allTime`), which is what a follower's money experiences"). Accepted for the other three perps-only windows too (Priyansh, 2026-12-22: "Yes to everything else as built: … dropping all four perp series").
- Date: 2026-12-21
- Source: open question 9.

## Context

The plan names `perpAllTime` among the data to fetch and defines no figure on it. It was never a request of its own: `portfolio`, and a vault's `vaultDetails.portfolio`, answer with eight windows, `day`, `week`, `month`, `allTime` and the same four with a `perp` prefix. The fetch layer kept all eight in `AuditInputs.portfolio`, so all eight were inside `inputsHash`. The engine reads the first four (spec 03.1). The only reader of a perps-only window was `scripts/reconcile.ts`, for the day-1 measurement.

## Decision

1. **The audit inputs keep the four windows the engine stitches** and nothing else from the portfolio. `perpDay`, `perpWeek`, `perpMonth` and `perpAllTime` are dropped when the response is validated (`portfolioSchema` in `src/hyperliquid/schemas.ts`), in the order Hyperliquid returned the rest. Keeping three unread windows after removing the fourth would have had no reason.
2. **Nothing is fetched differently.** The request is the same and weighs the same; the response cache still holds the answer as returned.
3. **`inputsHash` no longer covers the perps-only windows.** `methodVersion` is 2.4.0. Every report hash changed; no figure did: the golden figure files are byte-identical, and the fixture leaderboard differs only in its hashes and method version.
4. **`schemaVersion` stays 6.** The report's shape is unchanged.
5. **`scripts/reconcile.ts` still prints its perps-only comparison.** It reads `perpAllTime` itself from the cached response, outside the audit inputs.

## Alternatives considered

- **Leave the windows in the inputs and only stop mentioning them.** No hash change, but the hash would go on covering data the method says it does not use.
- **Drop `perpAllTime` alone.** The literal reading of the handover. The other three are as unused.
- **Show a perps-only return.** The other half of open question 9; decided against in the handover.

## Consequences

- A saved daily copy of method 2.3.0 is not used as a fallback row ([ADR 0025](0025-live-leaderboard.md)). The copies of 2026-12-20 and 2026-12-21 stop standing in until a new copy is written.
- Committed snapshot inputs are smaller by the four windows.
- A report built by method 2.3.0 cannot be reproduced by this engine from the same responses, as with every earlier method change.
