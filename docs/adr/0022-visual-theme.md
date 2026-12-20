# ADR 0022: One dark theme in the Hyperliquid palette

- Status: Accepted
- Date: 2026-12-20
- Source: Sagar's instruction on 2026-12-20 ("follow Hyperliquid theme colours"; the UI must look professional and production-grade). Not in the plan, which specifies no colours ([ADR 0011](0011-brand.md)).

## Context

The site was built in the default greyscale of the component library, and the share image was black on white ([ADR 0021](0021-snapshot-layout-and-share-image.md), item 13). Every figure on the site comes from Hyperliquid, and its visitors come from Hyperliquid's own app.

## Decision

1. **One theme, dark.** There is no light mode and no toggle. The tokens are in `src/app/globals.css`:

   | Token | Value | Use |
   | --- | --- | --- |
   | `background` | `#0a1216` | Page |
   | `card` | `#0f1a1f` | Panels, figure cards, tables |
   | `border` / `input` | `#1d2e35` / `#2a3f47` | Rules; control outlines |
   | `foreground` / `muted-foreground` | `#f6fefd` / `#94a3a1` | Text |
   | `primary` | `#50d2c1` | Accent: links, the primary button, the chart line |
   | `mint` | `#97fce4` | Hover, hashes and code |
   | `positive` / `negative` | `#2fd3a6` / `#ed7088` | A gain; a loss, and the drawdown shading |
   | `warning` | `#f2c063` | Short-record badge, notes, error states |

2. **Colour never carries a meaning alone** (spec 05.7). A signed figure prints its sign, links are underlined, and a badge has its text.
3. **Gains and losses are coloured where the figure has a sign:** return, profit, vs BTC, worst week, worst period, risk-adjusted return. Worst drop, days underwater and the trade figures are not. Rank is never styled as a prize: no medals, no highlight for first place (spec 01, guardrail 1).
4. **Fonts are Inter and JetBrains Mono**, self-hosted at build time by `next/font`, so the content security policy stays `font-src 'self'`. The build downloads them once; it needs network access.
5. **The share image uses the theme**: the page background, the brand in the accent colour, an accent rule along the top. This replaces "black on white" and "no colour" in ADR 0021. Its content is unchanged: brand, shortened address, sentence, disclaimer, and still no figure, rank, chart or logo.
6. **A mark** (a lens over a rising line, `src/components/Logo.tsx`, `src/app/icon.svg`) sits beside the brand in the header and is the favicon. It is a stand-in until a logo is decided (open question 15).
7. **The palette is the venue's, the brand is ours.** No Hyperliquid logo, name-as-brand or wording is used anywhere.

## Consequences

- Chart and share-image colours are repeated as literals (`AccountValueChart.tsx`, `src/app/_lib/shareImage.tsx`), because SVG attributes and `next/og` do not read CSS variables. A palette change touches three files.
- A visitor who prefers a light page does not get one.
- Wording added for the new chrome ("On this page", "Skip to content", the home page's eyebrow line) is marked `placeholder: true` like the rest.
