# ADR 0013: Write the maths fresh; no code ported from Quartermaster or Launch Lab

- Status: Accepted
- Date: 2026-12-20
- Source: Sagar's answer on 2026-12-20.

## Context

The plan says v1 reuses Quartermaster's risk maths (drawdown, days underwater, worst periods) and Launch Lab's web stack and methodology habits (published definitions, a frozen snapshot, a hash). Neither codebase is in this repository.

## Decision

Implement the metrics and the app from the definitions in the plan and these specs. Quartermaster and Launch Lab are sources of approach, not code dependencies.

What is kept from them, as described in the plan:

- the set of risk figures;
- Next.js on Vercel;
- published definitions with known limits;
- a frozen snapshot committed to the repo;
- a published hash, and rounding derived figures to 6 decimals so it is reproducible.

## Consequences

- No coupling to code this repo cannot see.
- Figures here may differ in detail from Quartermaster's for the same account. If the two are ever shown side by side, the definitions need reconciling first.
- The day-2 hand calculation in a spreadsheet is the only independent check on the maths, so it should not be skipped.
