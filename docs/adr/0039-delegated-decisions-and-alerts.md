# ADR 0039: The choices left open on 2026-12-22 are settled by the developer, and faults alert through Sentry when its key is set

- Status: Accepted. On 2026-12-22 Priyansh, through Sagar, left every remaining decision to the developer: take them, by the usual practice, and finish the build. This record lists what was decided under that, so each can be found and changed.
- Date: 2026-12-22
- Source: the open details of [ADR 0037](0037-pnl-outside-return.md) and [ADR 0038](0038-non-json-retry-and-carry-over.md), open questions 12, 22, 45 and 48, and the wording owed.

## Decisions

**Settled as built**

1. **The 20% rule** (ADR 0037): a gain outside the return counts like a loss; the two amounts are tested apart; a skipped step is measured against the first reading's value; exactly 20% is not flagged; the dollar line is part of the verdict.
2. **The carry-over** (ADR 0038): it applies to `rate_limited` and every `upstream_error`; no copy is written when no address could be audited afresh; a carried row is not marked on the site, because the site's leaderboard audits live and the copy is an archive that records it in `carried.json`.
3. **Open positions** (question 22): the sentence is under the verdict, not in it. A caveat that applies to every report belongs beside the headline, not in each one, and the report hashes stay as they are.
4. **The Alpha Arena source** (question 45): the Manifold page stays. Nof1's site shows no address, and the rule is that the source is where the claim can be read.
5. **The second banned list**: will, expect, expected, scam, fraud, rug stay banned beside Priyansh's twelve.

**Changed**

6. **A report is carried for at most 7 days** (`MAX_CARRIED_DAYS`). Past that the daily job stops at the address and names it. Unbounded stale data shown as current is the failure a limit prevents; a week covers an outage and a holiday.

**Wording**

7. **The site launches with the stand-in wording.** The 373 strings stay marked `placeholder: true`, which changes nothing a visitor sees: the mark is how `pnpm placeholders` finds them when Priyansh or anyone rewrites them. Each was written to the rules of spec 04.5 and passes the banned-wording test. A change to a verdict sentence still needs a `METHOD_VERSION` bump.

**Alerts**

8. **Sentry, switched on by `SENTRY_DSN`.** Priyansh chose Sentry's free plan. Every fault is still one line in the server log ([ADR 0029](0029-analytics-and-error-monitoring.md)); with the key set, the same line is also posted to Sentry (`src/lib/alerts.ts`), which groups faults and sends the email.
9. **From the server only, without Sentry's SDK.** The browser's faults already arrive at `/api/client-error`, so one sender covers both. The content security policy stays "this origin only", the pages carry no third-party script, and there is no token for source maps to keep.
10. **Faults group by event, route and message**, not by stack: stacks point into built files and change with every build.
11. **Nothing about the visitor is sent**: the line has no IP address and no cookie.
12. **Reporting never fails a request.** It waits at most 2 seconds, and a refusal or a network failure is one more log line, `alert_not_sent`.
13. **Without the key nothing is sent.** Local runs, CI and the tests are unchanged.

## Alternatives considered

- **Sentry's SDK for Next.js.** The usual choice, with source-mapped stacks, breadcrumbs and performance traces. It adds a script to every page, a second origin to the content security policy or a tunnel route, a build plugin and an upload token. For a site with four routes and its own fault lines already, the envelope endpoint gives grouping and alerts for none of that. The SDK can replace `reportFault` later without touching its callers.
- **The host's log alerts on Pro.** Possible once the project is on Pro; it keeps no history beyond the log's and does not group. It can run beside this.

## Consequences

- **Not verified against Sentry.** There is no account yet. The envelope and its headers are tested against the documented format; the first real fault after the key is set is the proof. To check by hand: set `SENTRY_DSN`, open `/api/audit?address=` with a forced fault, and look for the event.
- Stacks in Sentry are text in the event's extra data, not frames.
- `SENTRY_DSN` is the site's first environment secret. A DSN only allows sending events; it is still kept out of the repository.
- A fault now costs its request up to 2 seconds when Sentry is slow.
- Sentry's free plan takes 5,000 events a month. The browser reports are already limited to 60 a minute per server process; server faults are not limited.
- Still owed by people, and not decisions: the hand calculation in a spreadsheet for two accounts, and the read-back by an outsider.
