# ADR 0001: Next.js, React and TypeScript on Vercel, one app

- Status: Accepted
- Date: 2026-12-20
- Source: plan ("Stack: Next.js on Vercel, with the audit logic in TypeScript in the same app"); supporting libraries chosen by the developer.

## Context

The plan fixes the framework, the host and the language, and asks for a production-grade React and TypeScript web app. v1 has three kinds of page: static (home, leaderboard, method), server-rendered with a short cache (audit), and one JSON route. There is no secret, no login and no stored user data. The build window is 7 days.

## Decision

One Next.js (App Router) application on Vercel, in strict TypeScript, holding the pages, the API route, the audit engine and the snapshot script.

Supporting choices: pnpm; Tailwind CSS with Radix primitives (via shadcn/ui); Recharts; Zod at every data boundary; platform SHA-256; `next/og` for share images; Vitest and Playwright; ESLint and Prettier; `tsx` for scripts; GitHub Actions for CI.

No database, authentication, wallet connect, job queue or LLM in v1.

## Alternatives considered

- **Vite single-page app plus a separate API service.** Two deployables and no server rendering for shared audit links, whose previews and first paint matter for the launch.
- **A separate engine package or monorepo.** The plan wants the logic "in the same app". A folder boundary with a lint rule gives the same isolation without workspace tooling.
- **Python for the maths.** A second runtime, and the live route and the snapshot must give identical bytes, which is simplest with one implementation.

## Consequences

- One language and one deploy.
- The engine's isolation is by convention plus lint, not by package boundary ([ADR 0002](0002-one-engine-two-outputs.md)).
- Vercel functions have no durable disk and bounded run time, which shapes caching ([ADR 0008](0008-caching-and-rate-limits.md)) and the per-audit request budget.
- Library versions are whatever is stable at scaffold time, pinned by the lockfile.
