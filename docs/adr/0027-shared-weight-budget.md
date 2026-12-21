# ADR 0027: One allowance of rate-limit weight for everything a server process sends

- Status: Proposed (built on Sagar's instruction of 2026-12-20, "build the in-app global budget"; the rules are the developer's and await a yes)
- Confirmed in part by Priyansh's handover for milestone 7 (2026-12-20): a rate limit across server instances is not for launch, so one allowance per server process stands for launch.
- Date: 2026-12-20
- Source: open question 5. Adds to [ADR 0008](0008-caching-and-rate-limits.md) and [ADR 0025](0025-live-leaderboard.md).

## Context

Hyperliquid documents 1,200 weight a minute for one IP address. A live audit of a busy address can weigh more than that on its own, the leaderboard audits an address about every 10 minutes at up to 500 a minute, and nothing made the two aware of each other. Several cold audits at once simply sent everything, were answered 429, backed off and retried, each on its own.

Per-visitor rate limiting (question 5) is a separate decision that is still Priyansh's: the host's firewall, or a store. This change needs neither.

## Decision

1. **One budget per server process** (`siteBudget`, `src/app/_lib/budget.ts`): 1,200 weight, which can be spent at once and comes back evenly over a minute. The figure is Hyperliquid's documented limit.
2. **Every request to Hyperliquid from the site draws on it**: a visitor's audit and a leaderboard audit alike. A request takes its base weight before it is sent (60 for `userRole`, 20 otherwise) and the rest once the answer shows how many items came back.
3. **A request the budget cannot cover waits**, in the order requests were made.
4. **A request that would wait past its audit's deadline fails at once** with `rate_limited` and Hyperliquid is not called. The deadlines are the existing ones: 45 seconds for a visitor's audit, 220 for a leaderboard audit. No new time limit is introduced.
5. **To the visitor it is the existing state**: "Hyperliquid is busy. Try again in a minute.", HTTP 503 with `Retry-After`, held for 60 seconds, and the report from the latest daily copy for a listed address (ADR 0024). The log line carries `reason: "budget"`, so a request the site held back can be told from a 429.
6. **A 429 from Hyperliquid empties the budget**, so every audit in the process slows down, not only the one that was answered.
7. **Answers read from the cache cost nothing**, as before.
8. Scripts (`pnpm snapshot`, the fixture recorder) do not use it: they run alone and pace themselves.

## Alternatives considered

- **A strict 60-second window** (never more than 1,200 in any minute). One busy audit weighs up to about 2,300, so it could not finish inside its 45 seconds. Whether Hyperliquid itself counts that way is not known.
- **Keeping part of the budget back for visitors.** It needs a figure nobody has chosen. The leaderboard already paces itself at 500 a minute and waits longer than a visitor does.
- **A shared store**, so that all instances draw on one budget. That is the store question 5 is waiting on.

## Consequences

- **Corrected on 2026-12-21 by [ADR 0028](0028-per-visitor-limit.md):** as first built, the budget was module state, and Next gives pages and route handlers separate copies of a module. The audit page and the API route each had a full budget. It is now held once per process.
- **It is per process, not per site.** Two function instances each have a full budget, and a new instance starts with one. If instances share an outgoing IP address, together they can still pass Hyperliquid's limit. It softens the problem; it does not close question 5.
- **It does not limit visitors.** (Since 2026-12-21 [ADR 0028](0028-per-visitor-limit.md) does, per process.) A script requesting new addresses still makes the site spend its whole allowance. What changes is that the site queues and then answers "busy" itself, and stops sending requests Hyperliquid would refuse.
- A lone audit is as fast as before until the process has spent 1,200 in a burst. After that it proceeds at 20 weight a second, so a very busy address audited right after another can now end in "busy" where it would have been sent and possibly refused.
- A leaderboard audit that is held back is retried at the next regeneration, and its row shows the previous figures meanwhile (ADR 0025).
- **Not verified against Hyperliquid**: that a burst of 1,200 followed by 1,200 a minute is accepted. The extra weight per returned item is an estimate (ADR 0025).
- Not covered by Playwright: fixture mode never reaches the client. Unit tests cover the budget and the client with it.
