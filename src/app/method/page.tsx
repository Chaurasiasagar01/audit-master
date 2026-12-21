import type { Metadata } from "next";
import type { ReactNode } from "react";
import { FIGURE_ORDER, FIGURE_TEXTS } from "@/content/figures";
import { FLAG_TEXTS } from "@/content/flags";
import { CHANGELOG, METHOD_TEXT, RECONCILIATION_EVIDENCE } from "@/content/method";
import {
  BASE_WINDOW,
  BTC_FALL_THRESHOLD,
  DAILY_RESOLUTION_MAX_GAP_HOURS,
  DOLLAR_FEE_TOKENS,
  FEE_TOKEN_USD,
  FILLS_PAGE_SIZE,
  FUNDING_PAGE_SIZE,
  LEDGER_MAX_PAGES,
  DAY_MS,
  LEDGER_PAGE_SIZE,
  LEDGER_TAIL_MAX_PAGES,
  LEDGER_TAIL_WINDOW_MS,
  LIVE_FILLS_MAX_PAGES,
  LIVE_FUNDING_MAX_PAGES,
  LUCK_CHECK_TOP_FILLS,
  FLOW_ESTIMATED_MIN_SHARE,
  METHOD_VERSION,
  MIN_STEP_CAPITAL_USD,
  ROUND_DECIMALS,
  SCHEMA_VERSION,
  SHORT_RECORD_MIN_CLOSING_FILLS,
  SHORT_RECORD_MIN_DAYS,
  STITCH_WINDOWS,
  TIMELINE_EVENTS_MAX,
  VAULT_FOLLOWERS_LIST_MAX,
  WORST_WEEK_DAYS,
} from "@/engine/constants";
import { TIMELINE_KINDS } from "@/engine/timeline";
import { TIMELINE_KIND_TEXTS } from "@/content/timeline";
import { FLAG_CODES } from "@/engine/report";
import { fill, formatNumber } from "@/lib/format";
import { dailyCopies } from "@/snapshot/published";

export const metadata: Metadata = {
  title: METHOD_TEXT.title.text,
  alternates: { canonical: "/method" },
};

const percent = (fraction: number) => `${formatNumber(fraction * 100)}%`;

/**
 * Everything on this page that is a number or a code is read from the
 * engine (src/engine/constants.ts, FLAG_CODES), so the page cannot drift
 * from what a report was built with (spec 05.5).
 */
const SLOTS = {
  round: ROUND_DECIMALS,
  dailyGapHours: DAILY_RESOLUTION_MAX_GAP_HOURS,
  shortDays: SHORT_RECORD_MIN_DAYS,
  minCapital: MIN_STEP_CAPITAL_USD,
  shortFills: SHORT_RECORD_MIN_CLOSING_FILLS,
  luckTop: LUCK_CHECK_TOP_FILLS,
  weekDays: WORST_WEEK_DAYS,
  btcFall: percent(BTC_FALL_THRESHOLD),
  feeToken: FEE_TOKEN_USD,
  dollarTokens: DOLLAR_FEE_TOKENS.join(", "),
  liveFills: formatNumber(LIVE_FILLS_MAX_PAGES * FILLS_PAGE_SIZE),
  followersMax: VAULT_FOLLOWERS_LIST_MAX,
  liveFunding: formatNumber(LIVE_FUNDING_MAX_PAGES * FUNDING_PAGE_SIZE),
  ledgerEvents: formatNumber(LEDGER_MAX_PAGES * LEDGER_PAGE_SIZE),
  ledgerTailDays: LEDGER_TAIL_WINDOW_MS / DAY_MS,
  timelineEvents: formatNumber(TIMELINE_EVENTS_MAX),
  windows: STITCH_WINDOWS.join(", "),
  method: METHOD_VERSION,
  schema: SCHEMA_VERSION,
} as const;

/** The constants table: name in the code, value, and what it is for. */
const t = METHOD_TEXT;
const CONSTANTS: ReadonlyArray<[name: string, value: string, use: string]> = [
  ["METHOD_VERSION", METHOD_VERSION, t.constantUses.methodVersion.text],
  ["SCHEMA_VERSION", String(SCHEMA_VERSION), t.constantUses.schemaVersion.text],
  ["ROUND_DECIMALS", String(ROUND_DECIMALS), t.constantUses.roundDecimals.text],
  [
    "DAILY_RESOLUTION_MAX_GAP_HOURS",
    `${DAILY_RESOLUTION_MAX_GAP_HOURS} hours`,
    t.constantUses.dailyGap.text,
  ],
  [
    "BASE_WINDOW, STITCH_WINDOWS",
    `${BASE_WINDOW}; ${STITCH_WINDOWS.join(", ")}`,
    t.constantUses.windows.text,
  ],
  ["MIN_STEP_CAPITAL_USD", `$${MIN_STEP_CAPITAL_USD}`, t.constantUses.minCapital.text],
  ["FLOW_ESTIMATED_MIN_SHARE", percent(FLOW_ESTIMATED_MIN_SHARE), t.constantUses.flowShare.text],
  ["SHORT_RECORD_MIN_DAYS", `${SHORT_RECORD_MIN_DAYS} days`, t.constantUses.shortDays.text],
  [
    "SHORT_RECORD_MIN_CLOSING_FILLS",
    `${SHORT_RECORD_MIN_CLOSING_FILLS} closing fills`,
    t.constantUses.shortFills.text,
  ],
  ["LUCK_CHECK_TOP_FILLS", String(LUCK_CHECK_TOP_FILLS), t.constantUses.luckTop.text],
  ["WORST_WEEK_DAYS", `${WORST_WEEK_DAYS} days`, t.constantUses.weekDays.text],
  ["BTC_FALL_THRESHOLD", percent(BTC_FALL_THRESHOLD), t.constantUses.btcFall.text],
  ["FEE_TOKEN_USD", FEE_TOKEN_USD, t.constantUses.feeToken.text],
  ["DOLLAR_FEE_TOKENS", DOLLAR_FEE_TOKENS.join(", "), t.constantUses.dollarTokens.text],
  [
    "VAULT_FOLLOWERS_LIST_MAX",
    `${VAULT_FOLLOWERS_LIST_MAX} holders`,
    t.constantUses.followersMax.text,
  ],
  [
    "LIVE_FILLS_MAX_PAGES × FILLS_PAGE_SIZE",
    `${LIVE_FILLS_MAX_PAGES} × ${formatNumber(FILLS_PAGE_SIZE)} = ${formatNumber(
      LIVE_FILLS_MAX_PAGES * FILLS_PAGE_SIZE,
    )} fills`,
    t.constantUses.liveFills.text,
  ],
  [
    "LIVE_FUNDING_MAX_PAGES × FUNDING_PAGE_SIZE",
    `${LIVE_FUNDING_MAX_PAGES} × ${formatNumber(FUNDING_PAGE_SIZE)} = ${formatNumber(
      LIVE_FUNDING_MAX_PAGES * FUNDING_PAGE_SIZE,
    )} funding payments`,
    t.constantUses.liveFunding.text,
  ],
  [
    "LEDGER_MAX_PAGES × LEDGER_PAGE_SIZE",
    `${LEDGER_MAX_PAGES} × ${formatNumber(LEDGER_PAGE_SIZE)} = ${formatNumber(
      LEDGER_MAX_PAGES * LEDGER_PAGE_SIZE,
    )} ledger events`,
    t.constantUses.ledger.text,
  ],
  [
    "LEDGER_TAIL_WINDOW_MS",
    `${LEDGER_TAIL_WINDOW_MS / DAY_MS} days`,
    t.constantUses.ledgerTailWindow.text,
  ],
  [
    "LEDGER_TAIL_MAX_PAGES × LEDGER_PAGE_SIZE",
    `${LEDGER_TAIL_MAX_PAGES} × ${formatNumber(LEDGER_PAGE_SIZE)} = ${formatNumber(
      LEDGER_TAIL_MAX_PAGES * LEDGER_PAGE_SIZE,
    )} ledger events`,
    t.constantUses.ledgerTail.text,
  ],
  [
    "TIMELINE_EVENTS_MAX",
    `${formatNumber(TIMELINE_EVENTS_MAX)} events`,
    t.constantUses.timelineEvents.text,
  ],
];

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section id={id} className="mt-14 scroll-mt-20">
      <h2 className="flex items-center gap-3 text-xl font-semibold tracking-tight text-foreground">
        <span aria-hidden="true" className="h-5 w-1 rounded-full bg-primary" />
        {title}
      </h2>
      <div className="mt-4 space-y-3">{children}</div>
    </section>
  );
}

const TABLE = "w-full border-separate border-spacing-0 text-left text-sm";
const TH =
  "border-b border-border bg-muted/60 px-4 py-3 align-top text-xs font-medium tracking-wide text-muted-foreground";
const TD = "border-b border-border/70 px-4 py-3 align-top";
const PRE =
  "overflow-x-auto rounded-lg border border-border bg-background p-4 font-mono text-sm leading-relaxed text-mint";

/** The sections, in page order, for the contents list beside the text. */
const CONTENTS: ReadonlyArray<[id: string, title: string]> = [
  ["data", t.dataHeading.text],
  ["readings", t.readingsHeading.text],
  ["return-index", t.indexHeading.text],
  ["figures", t.figuresHeading.text],
  ["timeline", t.timelineHeading.text],
  ["short-record", t.shortHeading.text],
  ["ranking", t.rankingHeading.text],
  ["limits", t.limitsHeading.text],
  ["constants", t.constantsHeading.text],
  ["flags", t.flagsHeading.text],
  ["reconciliation", t.reconciliationHeading.text],
  ["verify", t.verifyHeading.text],
  ["daily-copies", t.snapshotHeading.text],
  ["changelog", t.changelogHeading.text],
];

/** How many dated copies the method page lists; the rest are in the repository. */
const DAILY_COPIES_SHOWN = 30;

export default function MethodPage() {
  const text = (copy: { text: string }) => fill(copy.text, SLOTS);
  // Static: read from the repo while the page is built.
  const copies = dailyCopies();
  const latest = copies[0];
  return (
    <div className="lg:grid lg:grid-cols-[13.5rem_minmax(0,1fr)] lg:gap-12">
      <nav
        aria-label={t.contentsLabel.text}
        className="hidden self-start lg:sticky lg:top-24 lg:block"
      >
        <p className="eyebrow">{t.contentsLabel.text}</p>
        <ol className="mt-3 space-y-0.5 border-l border-border text-sm">
          {CONTENTS.map(([id, title]) => (
            <li key={id}>
              <a
                href={`#${id}`}
                className="-ml-px block border-l border-transparent py-1.5 pl-4 text-muted-foreground transition-colors hover:border-primary hover:text-foreground focus-visible:border-primary focus-visible:text-foreground focus-visible:outline-none"
              >
                {title}
              </a>
            </li>
          ))}
        </ol>
      </nav>
      <article className="max-w-3xl leading-relaxed text-foreground/90">
        <h1 className="text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
          {t.title.text}
        </h1>
        <p className="mt-3 text-lg text-muted-foreground">{text(t.lead)}</p>
        <p className="mt-4" data-testid="method-version">
          <span className="chip h-auto py-1 font-mono whitespace-normal">{text(t.versions)}</span>
        </p>

        <Section id="data" title={t.dataHeading.text}>
          {t.data.map((copy) => (
            <p key={copy.text}>{text(copy)}</p>
          ))}
        </Section>

        <Section id="readings" title={t.readingsHeading.text}>
          {t.readings.map((copy) => (
            <p key={copy.text}>{text(copy)}</p>
          ))}
        </Section>

        <Section id="return-index" title={t.indexHeading.text}>
          {t.index.map((copy) => (
            <p key={copy.text}>{text(copy)}</p>
          ))}
        </Section>

        <Section id="figures" title={t.figuresHeading.text}>
          <dl className="space-y-4">
            {FIGURE_ORDER.map((key) => {
              const figure = FIGURE_TEXTS[key];
              return (
                <div
                  key={key}
                  id={`figure-${key}`}
                  data-figure={key}
                  className="panel scroll-mt-20 p-4 sm:p-5"
                >
                  <dt className="text-base font-semibold text-foreground">{figure.label.text}</dt>
                  <dd className="mt-1 space-y-1">
                    <p className="text-muted-foreground italic">{figure.info.text}</p>
                    <p>{text(figure.definition)}</p>
                    <p className="eyebrow pt-2">{t.figuresLimitsLabel.text}</p>
                    <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground marker:text-primary/60">
                      {figure.limits.map((limit) => (
                        <li key={limit.text}>{text(limit)}</li>
                      ))}
                    </ul>
                  </dd>
                </div>
              );
            })}
          </dl>
        </Section>

        <Section id="timeline" title={t.timelineHeading.text}>
          {t.timeline.map((copy) => (
            <p key={copy.text}>{text(copy)}</p>
          ))}
          <p className="eyebrow pt-2">{t.timelineKindsLabel.text}</p>
          <dl className="space-y-3" data-testid="timeline-kinds">
            {TIMELINE_KINDS.map((kind) => (
              <div key={kind} data-kind={kind}>
                <dt className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <code className="chip font-mono">{kind}</code>
                  <span className="font-semibold text-foreground">
                    {TIMELINE_KIND_TEXTS[kind].label.text}
                  </span>
                </dt>
                <dd className="mt-1.5 text-sm text-muted-foreground">
                  {TIMELINE_KIND_TEXTS[kind].text.text}
                </dd>
              </div>
            ))}
          </dl>
        </Section>

        <Section id="short-record" title={t.shortHeading.text}>
          <p>{text(t.short)}</p>
        </Section>

        <Section id="ranking" title={t.rankingHeading.text}>
          <p data-testid="ranking-rule">{t.rankingRule.text}</p>
          <p>{t.rankingUnranked.text}</p>
          <p data-testid="ranking-limit">{t.rankingLimit.text}</p>
          <p>{t.rankingNotAdvice.text}</p>
        </Section>

        <Section id="limits" title={t.limitsHeading.text}>
          <dl className="space-y-4">
            {t.limits.map((limit) => (
              <div key={limit.title.text}>
                <dt className="font-semibold text-foreground">{limit.title.text}</dt>
                <dd className="mt-1">{text(limit.body)}</dd>
              </div>
            ))}
          </dl>
        </Section>

        <Section id="constants" title={t.constantsHeading.text}>
          <p>{text(t.constantsLead)}</p>
          <div className="panel overflow-x-auto">
            <table className={TABLE} data-testid="constants-table">
              <thead>
                <tr>
                  <th scope="col" className={TH}>
                    {t.constantName.text}
                  </th>
                  <th scope="col" className={TH}>
                    {t.constantValue.text}
                  </th>
                </tr>
              </thead>
              <tbody>
                {CONSTANTS.map(([name, value, use]) => (
                  <tr key={name}>
                    <th scope="row" className={`${TD} font-normal`}>
                      <code className="font-mono text-xs break-all text-mint">{name}</code>
                      <span className="mt-1 block text-muted-foreground">{use}</span>
                    </th>
                    <td className={`${TD} text-foreground tabular-nums`}>{value}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Section>

        <Section id="flags" title={t.flagsHeading.text}>
          <p>{text(t.flagsLead)}</p>
          <dl className="space-y-4" data-testid="flag-list">
            {FLAG_CODES.map((code) => (
              <div key={code} id={`flag-${code}`} data-flag={code} className="scroll-mt-20">
                <dt className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <code className="chip font-mono">{code}</code>
                  <span className="font-semibold text-foreground">
                    {FLAG_TEXTS[code].label.text}
                  </span>
                </dt>
                <dd className="mt-1.5 text-sm text-muted-foreground">
                  {fill(FLAG_TEXTS[code].text.text, {
                    count: t.flagCountSlot.text,
                    window: t.flagWindowSlot.text,
                  })}
                </dd>
              </div>
            ))}
          </dl>
        </Section>

        <Section id="reconciliation" title={t.reconciliationHeading.text}>
          {t.reconciliation.map((copy) => (
            <p key={copy.text}>{text(copy)}</p>
          ))}
          <div className="panel overflow-x-auto">
            <table className={`${TABLE} tabular-nums`} data-testid="reconciliation-table">
              <caption className="px-4 py-3 text-left text-sm text-muted-foreground">
                {t.reconciliationCaption.text}
              </caption>
              <thead>
                <tr>
                  <td className={TH} />
                  {RECONCILIATION_EVIDENCE.columns.map((column) => (
                    <th key={column} scope="col" className={TH}>
                      {column}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {RECONCILIATION_EVIDENCE.rows.map(([label, ...cells]) => (
                  <tr key={label}>
                    <th scope="row" className={`${TD} font-normal`}>
                      {label}
                    </th>
                    {cells.map((cell, i) => (
                      <td key={i} className={TD}>
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Section>

        <Section id="verify" title={t.verifyHeading.text}>
          {t.verify.slice(0, 3).map((copy) => (
            <p key={copy.text}>{text(copy)}</p>
          ))}
          <pre className={PRE}>{t.verifyCommand}</pre>
          {t.verify.slice(3).map((copy) => (
            <p key={copy.text}>{text(copy)}</p>
          ))}
        </Section>

        <Section id="daily-copies" title={t.snapshotHeading.text}>
          {t.snapshot.map((copy) => (
            <p key={copy.text}>{text(copy)}</p>
          ))}
          {latest === undefined ? (
            <p
              className="rounded-lg border border-dashed border-input px-4 py-3 text-sm text-muted-foreground"
              data-testid="snapshot-none"
            >
              {t.snapshotNone.text}
            </p>
          ) : (
            <>
              <div className="panel overflow-x-auto p-4">
                <table className="w-full text-left text-sm" data-testid="daily-copies">
                  <thead>
                    <tr>
                      <th scope="col" className="eyebrow pr-6 pb-2 font-normal">
                        {t.snapshotDateLabel.text}
                      </th>
                      <th scope="col" className="eyebrow pb-2 font-normal">
                        {t.snapshotHashLabel.text}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {copies.slice(0, DAILY_COPIES_SHOWN).map((copy) => (
                      <tr key={copy.date} data-testid="daily-copy" data-date={copy.date}>
                        <td
                          className="py-1 pr-6 font-mono whitespace-nowrap text-foreground"
                          data-testid="snapshot-date"
                        >
                          {copy.date}
                        </td>
                        <td
                          className="py-1 font-mono text-xs break-all text-mint sm:text-sm"
                          data-testid="snapshot-hash"
                        >
                          {copy.leaderboardSha256}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {copies.length > DAILY_COPIES_SHOWN ? <p>{t.snapshotMore.text}</p> : null}
              <pre className={PRE}>
                {t.snapshotCommands.map((line) => fill(line, { date: latest.date })).join("\n")}
              </pre>
            </>
          )}
        </Section>

        <Section id="changelog" title={t.changelogHeading.text}>
          <p>{text(t.changelogLead)}</p>
          <dl className="space-y-3" data-testid="changelog">
            {CHANGELOG.map((entry) => (
              <div key={entry.version}>
                <dt className="font-semibold text-foreground">
                  {entry.version}{" "}
                  <span className="font-normal text-muted-foreground">({entry.date})</span>
                </dt>
                <dd>
                  <ul className="list-disc pl-5 text-sm text-muted-foreground marker:text-primary/60">
                    {entry.changes.map((change) => (
                      <li key={change.text}>{change.text}</li>
                    ))}
                  </ul>
                </dd>
              </div>
            ))}
          </dl>
        </Section>
      </article>
    </div>
  );
}
