# ADR 0009: Verdicts are templates describing the past; no LLM text

- Status: Accepted
- Date: 2026-12-20
- Source: plan ("The line we hold", Guardrails, Metrics rules).

## Context

The product is trusted only if every figure describes the past and the same rules apply to every agent. A ranking or a sentence that reads as advice is a named risk in the plan, and regulators are warning about AI trading promises.

## Decision

- The verdict sentence is chosen and filled from a fixed set of templates by a pure function of the report's figures.
- No LLM is called anywhere in the product: not for verdicts, explanations, labels or the method page.
- Templates describe ("made 12% after fees, with a 31% drawdown") and never recommend ("safe to copy"). A test fails the build if a template contains wording from a banned list agreed with Priyansh.
- No agent is called a scam. "AI agent" labels appear only with a linked source.
- Every page carries "not financial advice, past data only".

## Consequences

- Verdicts are reproducible and covered by the report hash.
- Every case needs a template written in advance, including losses, floored records, short records and figures that could not be computed. Wording is owned by Priyansh.
- Unusual accounts get a plainer sentence than a model could write. That is accepted.
- No API key, no model cost and no secret.
