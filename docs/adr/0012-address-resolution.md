# ADR 0012: Classify addresses with userRole before auditing

- Status: Accepted
- Date: 2026-12-20
- Source: developer proposal, not in the plan. Accepted after open question 4 was answered by measurement on 2026-12-20.

## Context

The plan warns that agent wallets return nothing: AI agents usually trade through an API wallet on behalf of a main account, and the search box needs a clear message for this case.

Measured on 2026-12-20: a never-used address does not return an empty result from `portfolio`; it returns windows filled with zero readings. So "empty" cannot be told apart from "agent wallet" using `portfolio` alone.

The info endpoint also accepts `{"type":"userRole","user":…}`. It returned `{"role":"vault"}` for a vault and `{"role":"missing"}` for a never-used address. On the second pass it returned `{"role":"agent","data":{"user":"<master>"}}` for an agent wallet, `{"role":"subAccount","data":{"master":"<master>"}}` for a sub-account and `{"role":"user"}` for an ordinary account, as Hyperliquid's documentation describes.

## Decision

Before fetching anything else, the engine calls `userRole` and branches:

| Role | Action |
| --- | --- |
| vault | Audit through `vaultDetails` ([ADR 0010](0010-vault-subject.md)) |
| agent | Stop with the `agent_wallet` error; link to the audit of the master account named in `data.user` |
| missing | Stop with the `no_history` error |
| user, subAccount, or any role not seen yet | Audit as an account through `portfolio` |

## Fallback, not needed

The fallback for the case where `userRole` could not identify agent wallets (one combined "no history or agent wallet" message) is not built, because the role is identified.

## Consequences

- One extra request per audit.
- The vault/account choice no longer depends on the visitor knowing which they pasted.
- `userRole` weighs 60 of the 1,200 rate-limit weight per minute, three times an ordinary info request.
- A sub-account is audited on its own. Its report does not include the master's or sibling sub-accounts' trading.
- The rule is one function, `resolveSubject` in `src/hyperliquid/fetchInputs.ts`.
