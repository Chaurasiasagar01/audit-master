# ADR 0029: Page analytics from the host; errors as structured lines in the server log

- Status: Proposed (built on Sagar's instruction of 2026-12-21, "build the analytics and error monitoring"; the choices are the developer's and await a yes)
- Priyansh's handover for milestone 7 (2026-12-20) switches Web Analytics on and asks for error alerts "if cheap: Sentry's free tier or an alert on the host's logs". The log lines of this ADR stand; the alert on top of them is not chosen or built yet.
- The alert is chosen and built: [ADR 0039](0039-delegated-decisions-and-alerts.md) sends the same lines to Sentry when `SENTRY_DSN` is set. "No third-party service" in point 5 holds without that key.
- Date: 2026-12-21
- Source: open question 12. The plan has neither, and says to "watch what people ask for" after launch.

## Context

Nothing told us how many people visit, which pages they open, or that a page broke. The server already logs one structured line per audit. The stack has no database, no secret and no third party ([ADR 0008](0008-caching-and-rate-limits.md)), and the content security policy allows scripts and connections to the site's own origin only.

## Decision

### Analytics

1. **Vercel Web Analytics** (`@vercel/analytics`), rendered in the root layout. It counts page views by route, referrer, country, device and browser. It sets no cookie and keeps no identifier across days, so there is no consent banner.
2. **Only on Vercel** (`process.env.VERCEL`). Its script is served by the host from the site's own origin (`/_vercel/insights/script.js`), so the content security policy is unchanged. Anywhere else the script does not exist, and the component is not rendered.
3. **It must be switched on in the Vercel project** (Analytics, Enable). Until then the script is a 404 and nothing is counted.
4. **Page views only.** No custom events: which addresses are audited is already in the server log (`event: "audit"`), and custom events are a paid feature.

### Error monitoring

5. **A fault is one structured line in the server log**, beside the audits' lines. No third-party service.
6. **Server faults** are `event: "request_error"` (`src/instrumentation.ts`, Next's `onRequestError`): message, digest, stack, method, path without its query string, and the route. `/api/audit` and the share image catch their own faults to answer in their own shape, so they write the same line themselves.
7. **Browser faults** are `event: "client_error"`. Uncaught errors and unhandled rejections are reported from `src/instrumentation-client.ts`, and faults caught by the error boundary from `src/app/error.tsx`, to `POST /api/client-error`.
8. **The report route takes little on trust:** same-origin requests only (403), at most 8,000 bytes (413), a known shape (400), text cut to size, and at most 60 lines a minute per server process, the rest dropped. It answers 204.
9. **A page load reports at most 5 faults**, and the same one once.
10. **Neither line identifies the visitor:** no IP address, no cookie. A browser report carries the browser's name, because a fault is often one browser's.
11. **The audit error states of spec 05.6 are answers, not faults.** They are in the `audit` lines and are not reported here.

## Alternatives considered

- **Sentry, or a similar service.** Grouping, alerts and source-mapped stacks, which this does not have. It needs an account, a key in the environment, a second origin in the content security policy and a token for uploading source maps. It can replace the two log lines later: the hooks are where it would attach.
- **Plausible, or another analytics service.** A second origin and an account, for what the host already provides.
- **Speed Insights** (web vitals from the host). Not asked for; one more component if wanted.
- **No route for browser faults.** Then a page that breaks in the browser is invisible, since the server answered it correctly.

## Consequences

- **There are no alerts.** Somebody has to look at the log, or set an alert or a log drain on the host. Lines are found by `event`.
- Browser stacks point into built files, not source.
- Log retention is the host plan's.
- A page that fails while rendering logs `request_error` more than once: Next renders it in passes, and the page and its metadata each fail.
- Anyone can post a well-formed report from a script that sets `Origin`; the size and rate limits bound what that costs.
- **Verified** on 2026-12-21: Playwright posts browser faults and exercises the route's refusals; by hand, a forced server fault was logged from the page, `/api/audit` and the share image, and a build with `VERCEL=1` asked for `/_vercel/insights/script.js`. **Not verified:** that views are counted, which needs the deployment and the switch in point 3.
