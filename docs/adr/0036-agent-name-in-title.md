# ADR 0036: A listed address's audit page is titled by the agent's name

- Status: Accepted (Priyansh's handover for milestone 7 of 2026-12-20: "Yes, e.g. 'Akka Hyper AI · Agent Audit'"). Accepted for the site's full name after it (Priyansh, 2026-12-22: "Yes to everything else as built: title with the full brand"). Proposed for the name in the link-preview title.
- Date: 2026-12-21
- Source: open question 11. Changes point 9 of [ADR 0031](0031-search-indexing.md).

## Context

Every audit page was titled by its shortened address, "Audit 0x0e00…7398 · Quartermaster | Agent Audit". The listed addresses' pages are the indexable ones (ADR 0031), and a search for an agent's name could find one only through the vault name on the page.

## Decision

1. **A listed address's audit page is titled by its `name` in `data/agents.json`**: "Akka Hyper AI · Quartermaster | Agent Audit". The name is the list's, whatever Hyperliquid calls the vault.
2. **The site's name follows it through the layout's title template**, as on every page. The handover's example ends "· Agent Audit"; the brand is "Quartermaster | Agent Audit" ([ADR 0011](0011-brand.md)) and the template is not changed for one page.
3. **The link-preview title (`og:title`, `twitter:title`) is the name alone**, as it was the shortened address alone.
4. **It is the title whatever the page shows**, a report or an error state. Indexing still depends on the page showing a report (ADR 0031).
5. **Every other address keeps its title**: the shortened address, and "Audit" for a malformed one.
6. The share image and its alt text are unchanged: they name the address.

The wording is `pageTitleListed` in `src/content/audit.ts`.

## Consequences

- Renaming an agent in the list changes its page title at the next deployment.
- Two listed agents with the same name would share a title. The list has none.
- A name is shown as written in the list, and the list is reviewed like code.
