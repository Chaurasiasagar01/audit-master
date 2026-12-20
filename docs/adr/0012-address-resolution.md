# ADR 0012: Classify addresses with userRole before auditing

- Status: Proposed
- Date: 2026-12-20
- Source: developer proposal. Not in the plan. Becomes Accepted only after open question 4 is answered.

## Context

The plan warns that agent wallets return nothing: AI agents usually trade through an API wallet on behalf of a main account, and the search box needs a clear message for this case.

Measured on 2026-12-20: a never-used address does not return an empty result from `portfolio`; it returns windows filled with zero readings. So "empty" cannot be told apart from "agent wallet" using `portfolio` alone.

The info endpoint also accepts `{"type":"userRole","user":…}`. It returned `{"role":"vault"}` for a vault and `{"role":"missing"}` for a never-used address. Its response for an agent wallet has **not** been observed.

## Decision

Before fetching anything else, the engine calls `userRole` and branches:

| Role | Action |
| --- | --- |
| vault | Audit through `vaultDetails` ([ADR 0010](0010-vault-subject.md)) |
| agent | Stop with the `agent_wallet` error; link to the master account's audit if the response names it |
| missing | Stop with the `no_history` error |
| anything else | Audit as an account through `portfolio` |

## Fallback if `userRole` does not identify agent wallets

Skip the role call for accounts, try `vaultDetails` only when the visitor's address is a known vault, and treat an all-zero `portfolio` as one combined state whose message covers both "no history" and "this may be an agent wallet; paste the master address".

## Consequences

- One extra request per audit.
- The vault/account choice no longer depends on the visitor knowing which they pasted.
- Depends on an endpoint behaviour verified for two of the roles only.
