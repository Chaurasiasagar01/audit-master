# ADR 0031: Search engines may index the three static pages and the listed addresses' audits

- Status: Proposed (built on Sagar's instruction of 2026-12-21, "build the search indexing"; the rule is the one proposed in open question 11, the details are the developer's and await a yes)
- Date: 2026-12-21
- Source: open question 11 ("only leaderboard addresses' audit pages are indexable") and spec 05.7.

## Context

Every audit page was `noindex`, and the site had no `robots.txt` and no sitemap. An audit page exists for any address anyone types, so indexing all of them would put pages about accounts we never chose to publish into search results, and would let a crawler start live audits without end.

## Decision

1. **Indexable:** `/`, `/leaderboard`, `/method`, and `/a/<address>` for each address in `data/agents.json`.
2. **A listed address's audit page is indexable only when it shows a report**, live or from the daily copy. An error state is `noindex`.
3. **Every other audit page is `noindex, nofollow`:** an address that is not listed, and a malformed one.
4. **Each indexable page names its canonical address.** An audit page's is the address in lower case, however it was typed.
5. **`/robots.txt`** allows the site, disallows `/api/` and `/search`, and names the sitemap.
6. **`/sitemap.xml`** lists exactly the indexable pages, with no dates.
7. **A deployment that is not the public site is not indexed at all:** when `VERCEL_ENV` is `preview` or `development`, `robots.txt` disallows everything, the sitemap is empty and every page is `noindex`.
8. Absolute addresses come from `NEXT_PUBLIC_SITE_URL`, like the link previews.
9. Page titles and descriptions are unchanged. (Changed by [ADR 0036](0036-agent-name-in-title.md) on 2026-12-21: a listed address's page is titled by the agent's name.)

The rules are in `src/lib/indexing.ts`.

## Alternatives considered

- **Index every audit page.** See the context.
- **Index nothing but the three static pages.** The listed agents' audits are the pages a search for an agent's name should find.
- **Keep a listed address's error state indexable.** It would put "Hyperliquid is busy" in an index. The cost of the choice made is below.
- **Disallow `/a/` for unlisted addresses in `robots.txt`.** A crawler must be able to fetch a page to read its `noindex`, and `robots.txt` cannot tell listed from unlisted.

## Consequences

- **A crawler that visits a listed address while its audit is failing sees `noindex`** and may drop the page until it next visits. The daily copy stands in for a failed fetch ([ADR 0024](0024-frozen-report-fallback.md)), so this needs both to fail.
- A crawler is a visitor: its new audits count against the per-visitor limit ([ADR 0028](0028-per-visitor-limit.md)), and a refused one is `noindex` like any error.
- The sitemap is built with the site, so a new listed address appears in it at the next deployment, which is also when it appears on the leaderboard.
- An audit page's title was still the shortened address, until [ADR 0036](0036-agent-name-in-title.md).
- While the site is on a `.vercel.app` address ([open question 15](../specs/08-open-questions.md)), that is the address that gets indexed. Moving to another domain later needs redirects.
- **Verified** with Playwright against the fixture build. **Not verified:** the preview rule on a real preview deployment, and anything a search engine does with it.
