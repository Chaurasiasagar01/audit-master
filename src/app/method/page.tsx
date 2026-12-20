import type { Metadata } from "next";
import type { ReactNode } from "react";
import { FIGURE_ORDER, FIGURE_TEXTS } from "@/content/figures";
import { FLAG_TEXTS } from "@/content/flags";
import { CHANGELOG, METHOD_TEXT, RECONCILIATION_EVIDENCE } from "@/content/method";
import {
  BASE_WINDOW,
  BTC_FALL_THRESHOLD,
  DAILY_RESOLUTION_MAX_GAP_HOURS,
  FEE_TOKEN_USD,
  FILLS_PAGE_SIZE,
  FUNDING_PAGE_SIZE,
  LIVE_FILLS_MAX_PAGES,
  LIVE_FUNDING_MAX_PAGES,
  LUCK_CHECK_TOP_FILLS,
  METHOD_VERSION,
  ROUND_DECIMALS,
  SCHEMA_VERSION,
  SHORT_RECORD_MIN_CLOSING_FILLS,
  SHORT_RECORD_MIN_DAYS,
  SNAPSHOT_FILLS_MAX_PAGES,
  SNAPSHOT_FUNDING_MAX_PAGES,
  STITCH_WINDOWS,
  WORST_WEEK_DAYS,
} from "@/engine/constants";
import { FLAG_CODES } from "@/engine/report";
import { fill, formatNumber } from "@/lib/format";
import { publishedSnapshot } from "@/snapshot/published";

export const metadata: Metadata = { title: METHOD_TEXT.title.text };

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
  shortFills: SHORT_RECORD_MIN_CLOSING_FILLS,
  luckTop: LUCK_CHECK_TOP_FILLS,
  weekDays: WORST_WEEK_DAYS,
  btcFall: percent(BTC_FALL_THRESHOLD),
  feeToken: FEE_TOKEN_USD,
  liveFills: formatNumber(LIVE_FILLS_MAX_PAGES * FILLS_PAGE_SIZE),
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
  [
    "LIVE_FILLS_MAX_PAGES × FILLS_PAGE_SIZE",
    `${LIVE_FILLS_MAX_PAGES} × ${formatNumber(FILLS_PAGE_SIZE)} = ${formatNumber(
      LIVE_FILLS_MAX_PAGES * FILLS_PAGE_SIZE,
    )} fills`,
    t.constantUses.liveFills.text,
  ],
  [
    "SNAPSHOT_FILLS_MAX_PAGES × FILLS_PAGE_SIZE",
    `${SNAPSHOT_FILLS_MAX_PAGES} × ${formatNumber(FILLS_PAGE_SIZE)} = ${formatNumber(
      SNAPSHOT_FILLS_MAX_PAGES * FILLS_PAGE_SIZE,
    )} fills`,
    t.constantUses.snapshotFills.text,
  ],
  [
    "LIVE_FUNDING_MAX_PAGES × FUNDING_PAGE_SIZE",
    `${LIVE_FUNDING_MAX_PAGES} × ${formatNumber(FUNDING_PAGE_SIZE)} = ${formatNumber(
      LIVE_FUNDING_MAX_PAGES * FUNDING_PAGE_SIZE,
    )} funding payments`,
    t.constantUses.liveFunding.text,
  ],
  [
    "SNAPSHOT_FUNDING_MAX_PAGES × FUNDING_PAGE_SIZE",
    `${SNAPSHOT_FUNDING_MAX_PAGES} × ${formatNumber(FUNDING_PAGE_SIZE)} = ${formatNumber(
      SNAPSHOT_FUNDING_MAX_PAGES * FUNDING_PAGE_SIZE,
    )} funding payments`,
    t.constantUses.snapshotFunding.text,
  ],
];

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section id={id} className="mt-12 scroll-mt-4">
      <h2 className="text-xl font-semibold">{title}</h2>
      <div className="mt-3 space-y-3">{children}</div>
    </section>
  );
}

const TABLE = "w-full border-collapse text-left text-sm";
const TH = "border-b border-border px-3 py-2 align-top font-medium";
const TD = "border-b border-border px-3 py-2 align-top";

export default function MethodPage() {
  const text = (copy: { text: string }) => fill(copy.text, SLOTS);
  // Static: read from the repo while the page is built.
  const snapshot = publishedSnapshot();
  return (
    <article className="max-w-3xl">
      <h1 className="text-2xl font-semibold sm:text-3xl">{t.title.text}</h1>
      <p className="mt-2 text-muted-foreground">{text(t.lead)}</p>
      <p className="mt-2 text-sm text-muted-foreground" data-testid="method-version">
        {text(t.versions)}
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
        <dl className="space-y-6">
          {FIGURE_ORDER.map((key) => {
            const figure = FIGURE_TEXTS[key];
            return (
              <div key={key} id={`figure-${key}`} data-figure={key}>
                <dt className="font-semibold">{figure.label.text}</dt>
                <dd className="mt-1 space-y-1">
                  <p className="text-muted-foreground italic">{figure.info.text}</p>
                  <p>{text(figure.definition)}</p>
                  <p className="text-sm font-medium">{t.figuresLimitsLabel.text}</p>
                  <ul className="list-disc space-y-1 pl-5 text-sm">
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
              <dt className="font-semibold">{limit.title.text}</dt>
              <dd className="mt-1">{text(limit.body)}</dd>
            </div>
          ))}
        </dl>
      </Section>

      <Section id="constants" title={t.constantsHeading.text}>
        <p>{text(t.constantsLead)}</p>
        <div className="overflow-x-auto">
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
                    <code className="font-mono text-xs break-all">{name}</code>
                    <span className="mt-1 block text-muted-foreground">{use}</span>
                  </th>
                  <td className={`${TD} tabular-nums`}>{value}</td>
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
            <div key={code} id={`flag-${code}`} data-flag={code}>
              <dt>
                <code className="font-mono text-sm">{code}</code>
                <span className="ml-2 font-semibold">{FLAG_TEXTS[code].label.text}</span>
              </dt>
              <dd className="mt-1 text-sm">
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
        <div className="overflow-x-auto">
          <table className={`${TABLE} tabular-nums`} data-testid="reconciliation-table">
            <caption className="pb-2 text-left text-sm text-muted-foreground">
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
        <pre className="overflow-x-auto rounded-lg bg-muted p-3 font-mono text-sm">
          {t.verifyCommand}
        </pre>
        {t.verify.slice(3).map((copy) => (
          <p key={copy.text}>{text(copy)}</p>
        ))}
      </Section>

      <Section id="verify-snapshot" title={t.snapshotHeading.text}>
        {t.snapshot.map((copy) => (
          <p key={copy.text}>{text(copy)}</p>
        ))}
        {snapshot === null ? (
          <p className="text-muted-foreground" data-testid="snapshot-none">
            {t.snapshotNone.text}
          </p>
        ) : (
          <>
            <dl className="text-sm">
              <dt className="font-medium">{t.snapshotDateLabel.text}</dt>
              <dd className="font-mono" data-testid="snapshot-date">
                {snapshot.date}
              </dd>
              <dt className="mt-2 font-medium">{t.snapshotHashLabel.text}</dt>
              <dd className="font-mono break-all" data-testid="snapshot-hash">
                {snapshot.leaderboardSha256}
              </dd>
            </dl>
            <pre className="overflow-x-auto rounded-lg bg-muted p-3 font-mono text-sm">
              {t.snapshotCommands.map((line) => fill(line, { date: snapshot.date })).join("\n")}
            </pre>
          </>
        )}
      </Section>

      <Section id="changelog" title={t.changelogHeading.text}>
        <p>{text(t.changelogLead)}</p>
        <dl className="space-y-3" data-testid="changelog">
          {CHANGELOG.map((entry) => (
            <div key={entry.version}>
              <dt className="font-semibold">
                {entry.version}{" "}
                <span className="font-normal text-muted-foreground">({entry.date})</span>
              </dt>
              <dd>
                <ul className="list-disc pl-5 text-sm">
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
  );
}
