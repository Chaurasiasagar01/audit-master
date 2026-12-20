import Link from "next/link";
import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { AUDIT_UI } from "@/content/audit";
import { FIGURE_TEXTS, type FigureKey } from "@/content/figures";
import { FLAG_TEXTS, NOT_AVAILABLE_FALLBACK, SHORT_RECORD_TEXTS } from "@/content/flags";
import {
  BTC_FALL_THRESHOLD,
  SHORT_RECORD_MIN_CLOSING_FILLS,
  SHORT_RECORD_MIN_DAYS,
} from "@/engine/constants";
import { LEADERBOARD_UI } from "@/content/leaderboard";
import type { AiClaim } from "@/engine/leaderboard";
import type { FlagCode, Report } from "@/engine/report";
import {
  fill,
  formatDate,
  formatDateTime,
  formatGap,
  formatNumber,
  formatPercent,
  formatSignedPercent,
  formatSignedPoints,
  formatUsd,
} from "@/lib/format";
import {
  belowHigh,
  BTC_RETURN_REASONS,
  figureReason,
  indexUnusable,
  reasonFor,
  underwaterPeriods,
} from "@/lib/present";
import { AccountValueChart } from "./AccountValueChart";
import { InfoPopover } from "./InfoPopover";
import { ClaimLink } from "./LeaderboardTable";
import { ShareBar } from "./ShareBar";

const btcFall = formatPercent(BTC_FALL_THRESHOLD).replace(".0%", "%");

/** "n/a" with the reason taken from the report's flags (spec 05.3: never a blank). */
function NotAvailable({ reason }: { reason: FlagCode | null }) {
  return (
    <>
      <span className="text-2xl font-semibold text-muted-foreground">
        {AUDIT_UI.notAvailable.text}
      </span>
      <span className="mt-1 block text-sm text-muted-foreground">
        {reason === null ? NOT_AVAILABLE_FALLBACK.text : FLAG_TEXTS[reason].reason.text}
      </span>
    </>
  );
}

function Figure({
  figure,
  value,
  reason,
  children,
}: {
  figure: FigureKey;
  /** The formatted value, or null for "n/a". */
  value: string | null;
  reason: FlagCode | null;
  children?: ReactNode;
}) {
  const text = FIGURE_TEXTS[figure];
  return (
    <div className="rounded-lg border border-border p-4" data-figure={figure}>
      <dt className="flex items-center gap-1 text-sm font-medium text-muted-foreground">
        {text.label.text}
        <InfoPopover
          label={fill(AUDIT_UI.infoButton.text, { figure: text.label.text })}
          text={text.info.text}
        />
      </dt>
      <dd className="mt-1">
        {value === null ? (
          <NotAvailable reason={reason} />
        ) : (
          <span className="text-2xl font-semibold tabular-nums">{value}</span>
        )}
        {children ? <div className="mt-1 text-sm text-muted-foreground">{children}</div> : null}
      </dd>
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-10">
      <h2 className="text-lg font-semibold">{title}</h2>
      <div className="mt-3">{children}</div>
    </section>
  );
}

/** The audit page for one report (spec 05.3), in the spec's order. Every figure can be null. */
export function AuditReport({
  report,
  json,
  sha256,
  aiClaim = null,
}: {
  report: Report;
  json: string;
  sha256: string;
  /** From the leaderboard list, for a listed address. Not part of the report. */
  aiClaim?: AiClaim | null;
}) {
  const { subject, record, figures, trades, flags, series } = report;
  const unusable = indexUnusable(report);
  const reason = (figure: FigureKey) => figureReason(report, figure);

  const spacing =
    record.medianGapHours === null ||
    record.maxGapHours === null ||
    record.dailyResolutionFrom === null
      ? null
      : fill(AUDIT_UI.spacing.text, {
          median: formatGap(record.medianGapHours),
          max: formatGap(record.maxGapHours),
          dailyFrom: formatDate(record.dailyResolutionFrom),
        });

  const dated = (value: { from: number; to: number }) =>
    fill(AUDIT_UI.datedRange.text, { from: formatDate(value.from), to: formatDate(value.to) });

  // Spec 03.3: worst period is shown where the record is not at daily resolution throughout.
  const showWorstPeriod =
    record.start === null ||
    record.dailyResolutionFrom === null ||
    record.dailyResolutionFrom > record.start;

  const points = series.readings.map(([t, accountValue, , index]) => ({
    t,
    value: Number(accountValue),
    index,
  }));
  // ADR 0018: no drawdown shading from an index that is not computable.
  const periods = unusable ? [] : underwaterPeriods(series.readings);
  const below = belowHigh(series.readings);

  return (
    <article>
      <p className="text-sm text-muted-foreground">
        {subject.kind === "vault" ? AUDIT_UI.kindVault.text : AUDIT_UI.kindAccount.text}
        {" · "}
        {fill(AUDIT_UI.asOf.text, { date: formatDateTime(report.asOf) })}
      </p>
      <p className="mt-1 font-mono text-sm break-all" data-testid="subject-address">
        {subject.address}
      </p>

      {/* An "AI agent" claim is shown only with its source (spec 05.3; no source, no label). */}
      {aiClaim ? (
        <p className="mt-1 text-sm text-muted-foreground" data-testid="ai-claim">
          {fill(LEADERBOARD_UI.auditClaim.text, { claimedBy: aiClaim.claimedBy })}{" "}
          <ClaimLink claim={aiClaim} text={LEADERBOARD_UI.auditClaimSource.text} />
        </p>
      ) : null}

      {/* 1. Verdict */}
      <h1 className="mt-4 text-2xl leading-snug font-semibold sm:text-3xl" data-testid="verdict">
        {report.verdict.text}
      </h1>

      {/* 2. Badges: short record, then every flag */}
      {record.shortRecord || flags.length > 0 ? (
        <div className="mt-5" data-testid="badges">
          <ul className="flex flex-wrap gap-2">
            {record.shortRecord ? (
              <li>
                <Badge variant="default" data-badge="short_record">
                  {SHORT_RECORD_TEXTS.badge.text}
                </Badge>
              </li>
            ) : null}
            {flags.map((flag) => (
              <li key={`${flag.code}:${flag.window ?? ""}`}>
                <Badge variant="outline" data-badge={flag.code}>
                  {FLAG_TEXTS[flag.code].label.text}
                </Badge>
              </li>
            ))}
          </ul>
          <h2 className="mt-4 text-sm font-semibold">{AUDIT_UI.notesHeading.text}</h2>
          <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-muted-foreground">
            {record.shortRecord ? (
              <li>
                <strong className="text-foreground">{SHORT_RECORD_TEXTS.badge.text}</strong>
                {" ("}
                {record.shortRecordReasons
                  .map((code) =>
                    fill(SHORT_RECORD_TEXTS.reasons[code].text, {
                      days: SHORT_RECORD_MIN_DAYS,
                      fills: SHORT_RECORD_MIN_CLOSING_FILLS,
                    }),
                  )
                  .join(", ")}
                {"). "}
                {SHORT_RECORD_TEXTS.text.text}
              </li>
            ) : null}
            {flags.map((flag) => (
              <li key={`${flag.code}:${flag.window ?? ""}`}>
                <strong className="text-foreground">{FLAG_TEXTS[flag.code].label.text}.</strong>{" "}
                {fill(FLAG_TEXTS[flag.code].text.text, {
                  count: flag.count ?? "",
                  window: flag.window ?? "",
                })}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {/* Vault: name, leader and description above the figures */}
      {subject.vault ? (
        <section className="mt-8 rounded-lg bg-muted p-4" data-testid="vault">
          <h2 className="text-sm font-medium text-muted-foreground">
            {AUDIT_UI.vaultHeading.text}
          </h2>
          <p className="mt-1 text-xl font-semibold">{subject.vault.name}</p>
          <p className="mt-1 text-sm">
            {AUDIT_UI.vaultLeader.text}:{" "}
            <Link
              href={`/a/${subject.vault.leader}`}
              prefetch={false}
              className="font-mono break-all underline underline-offset-2"
            >
              {subject.vault.leader}
            </Link>
          </p>
          {subject.vault.description ? (
            <p className="mt-2 text-sm whitespace-pre-line text-muted-foreground">
              {subject.vault.description}
            </p>
          ) : null}
        </section>
      ) : null}

      {/* 3. Figures */}
      <Section title={AUDIT_UI.figuresHeading.text}>
        <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Figure
            figure="return"
            value={figures.return === null ? null : formatSignedPercent(figures.return)}
            reason={reason("return")}
          />
          <Figure figure="profitUsd" value={formatUsd(figures.profitUsd)} reason={null} />
          <Figure
            figure="vsBtc"
            value={
              figures.vsBtc === null
                ? null
                : fill(AUDIT_UI.points.text, { value: formatSignedPoints(figures.vsBtc) })
            }
            reason={reason("vsBtc")}
          />
          <Figure
            figure="worstDrop"
            value={figures.worstDrop === null ? null : formatPercent(figures.worstDrop)}
            reason={reason("worstDrop")}
          >
            {spacing}
          </Figure>
          <Figure
            figure="daysUnderwater"
            value={
              figures.daysUnderwater === null
                ? null
                : fill(AUDIT_UI.days.text, { days: formatNumber(figures.daysUnderwater, 1) })
            }
            reason={reason("daysUnderwater")}
          >
            {spacing}
          </Figure>
          <Figure
            figure="worstWeek"
            value={figures.worstWeek === null ? null : formatSignedPercent(figures.worstWeek.value)}
            reason={reason("worstWeek")}
          >
            {figures.worstWeek ? dated(figures.worstWeek) : null}
            {figures.worstWeek && record.dailyResolutionFrom !== null
              ? ` (${fill(AUDIT_UI.worstWeekSince.text, {
                  date: formatDate(record.dailyResolutionFrom),
                })})`
              : null}
          </Figure>
          {showWorstPeriod ? (
            <Figure
              figure="worstPeriod"
              value={
                figures.worstPeriod === null ? null : formatSignedPercent(figures.worstPeriod.value)
              }
              reason={reason("worstPeriod")}
            >
              {figures.worstPeriod ? dated(figures.worstPeriod) : null}
            </Figure>
          ) : null}
          <Figure
            figure="riskAdjustedReturn"
            value={
              figures.riskAdjustedReturn === null
                ? null
                : formatNumber(figures.riskAdjustedReturn, 2)
            }
            reason={reason("riskAdjustedReturn")}
          />
          <Figure
            figure="recordLength"
            value={
              record.days === null
                ? null
                : fill(AUDIT_UI.days.text, { days: formatNumber(record.days) })
            }
            reason={reason("recordLength")}
          >
            {record.start !== null && record.end !== null
              ? fill(AUDIT_UI.recordRange.text, {
                  from: formatDate(record.start),
                  to: formatDate(record.end),
                })
              : null}
            {record.includesBtcFall20 === null ? null : (
              <span className="block">
                {fill(
                  record.includesBtcFall20 ? AUDIT_UI.badMarketYes.text : AUDIT_UI.badMarketNo.text,
                  { btcFall },
                )}
              </span>
            )}
          </Figure>
        </dl>
      </Section>

      {/* Trade-level figures, with the fills they cover (ADR 0014) */}
      <Section title={AUDIT_UI.tradesHeading.text}>
        <p className="text-sm text-muted-foreground" data-testid="fills-coverage">
          {trades.fillsFrom === null || trades.fillsTo === null
            ? AUDIT_UI.fillsNone.text
            : fill(AUDIT_UI.fillsCoverage.text, {
                count: formatNumber(trades.fillsCount),
                from: formatDate(trades.fillsFrom),
                to: formatDate(trades.fillsTo),
              })}
          {trades.fillsCapped
            ? ` ${fill(AUDIT_UI.fillsCappedNote.text, { count: formatNumber(trades.fillsCount) })}`
            : null}
        </p>
        <dl className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Figure
            figure="luckCheck"
            value={trades.luckCheck === null ? null : formatPercent(trades.luckCheck)}
            reason={reason("luckCheck")}
          />
          <Figure
            figure="winRate"
            value={trades.winRate === null ? null : formatPercent(trades.winRate)}
            reason={reason("winRate")}
          >
            {fill(AUDIT_UI.tradesCount.text, { count: formatNumber(trades.closingFills) })}
          </Figure>
          <Figure figure="feesUsd" value={formatUsd(trades.feesUsd)} reason={null}>
            {trades.feesNonUsdcFillCount > 0
              ? fill(AUDIT_UI.feesNonUsdc.text, {
                  count: formatNumber(trades.feesNonUsdcFillCount),
                })
              : null}
          </Figure>
        </dl>
      </Section>

      {/* 4. Account-value chart, drawdowns shaded */}
      <Section title={AUDIT_UI.chartHeading.text}>
        {points.length === 0 ? (
          <p className="text-sm text-muted-foreground">{AUDIT_UI.chartEmpty.text}</p>
        ) : (
          <figure>
            <AccountValueChart points={points} periods={periods} showIndex={!unusable} />
            <figcaption className="mt-2 text-sm text-muted-foreground">
              {AUDIT_UI.chartCaption.text}{" "}
              <span data-testid="chart-shading-note">
                {unusable ? (
                  AUDIT_UI.chartNoShading.text
                ) : (
                  <>
                    <span
                      aria-hidden="true"
                      className="mr-1 inline-block size-3 rounded-sm border border-border bg-foreground/10 align-middle"
                    />
                    {AUDIT_UI.chartShading.text}
                  </>
                )}
              </span>
            </figcaption>
            <details className="mt-3">
              <summary className="cursor-pointer text-sm font-medium underline underline-offset-2">
                {fill(AUDIT_UI.tableSummary.text, { count: formatNumber(points.length) })}
              </summary>
              <div className="mt-2 max-h-96 overflow-auto rounded-lg border border-border">
                <table className="w-full text-right text-sm tabular-nums" data-testid="chart-table">
                  <thead className="sticky top-0 bg-muted text-muted-foreground">
                    <tr>
                      <th scope="col" className="px-3 py-2 text-left font-medium">
                        {AUDIT_UI.tableDate.text}
                      </th>
                      <th scope="col" className="px-3 py-2 font-medium">
                        {AUDIT_UI.tableValue.text}
                      </th>
                      <th scope="col" className="px-3 py-2 font-medium">
                        {AUDIT_UI.tablePnl.text}
                      </th>
                      <th scope="col" className="px-3 py-2 font-medium">
                        {AUDIT_UI.tableIndex.text}
                      </th>
                      {unusable ? null : (
                        <th scope="col" className="px-3 py-2 font-medium">
                          {AUDIT_UI.tableBelow.text}
                        </th>
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {series.readings.map(([t, accountValue, pnl, index], i) => (
                      <tr key={t} className="border-t border-border">
                        <th scope="row" className="px-3 py-1.5 text-left font-normal">
                          {formatDateTime(t)}
                        </th>
                        <td className="px-3 py-1.5">{formatUsd(Number(accountValue))}</td>
                        <td className="px-3 py-1.5">{formatUsd(pnl)}</td>
                        <td className="px-3 py-1.5">{formatNumber(index, 6)}</td>
                        {unusable ? null : (
                          <td className="px-3 py-1.5">
                            {below[i] ? AUDIT_UI.yes.text : AUDIT_UI.no.text}
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          </figure>
        )}
      </Section>

      {/* 5. BTC comparison */}
      <Section title={AUDIT_UI.btcHeading.text}>
        <dl className="grid gap-3 sm:grid-cols-3" data-testid="btc-comparison">
          {(
            [
              [
                AUDIT_UI.btcThis.text,
                figures.return === null ? null : formatSignedPercent(figures.return),
                reason("return"),
              ],
              [
                AUDIT_UI.btcBtc.text,
                figures.btcReturn === null ? null : formatSignedPercent(figures.btcReturn),
                reasonFor(report, BTC_RETURN_REASONS),
              ],
              [
                AUDIT_UI.btcDifference.text,
                figures.vsBtc === null
                  ? null
                  : fill(AUDIT_UI.points.text, { value: formatSignedPoints(figures.vsBtc) }),
                reason("vsBtc"),
              ],
            ] as const
          ).map(([label, value, why]) => (
            <div key={label} className="rounded-lg border border-border p-4">
              <dt className="text-sm font-medium text-muted-foreground">{label}</dt>
              <dd className="mt-1">
                {value === null ? (
                  <NotAvailable reason={why} />
                ) : (
                  <span className="text-2xl font-semibold tabular-nums">{value}</span>
                )}
              </dd>
            </div>
          ))}
        </dl>
        {record.start !== null && record.end !== null ? (
          <p className="mt-2 text-sm text-muted-foreground">
            {fill(AUDIT_UI.btcDates.text, {
              from: formatDate(record.start),
              to: formatDate(record.end),
            })}
            {record.includesBtcFall20 === null
              ? null
              : ` ${fill(
                  record.includesBtcFall20 ? AUDIT_UI.badMarketYes.text : AUDIT_UI.badMarketNo.text,
                  { btcFall },
                )}`}
          </p>
        ) : null}
      </Section>

      {/* 6. Share, download, hash */}
      <Section title={AUDIT_UI.reportHeading.text}>
        <ShareBar address={subject.address} json={json} shareText={report.verdict.text} />
        <p className="mt-4 text-sm text-muted-foreground">{AUDIT_UI.hashLabel.text}</p>
        <code className="mt-1 block font-mono text-sm break-all" data-testid="report-sha256">
          {sha256}
        </code>
        <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm">
          <Link href="/method#verify" className="underline underline-offset-2">
            {AUDIT_UI.hashHelp.text}
          </Link>
          <Link href="/method" className="underline underline-offset-2">
            {AUDIT_UI.methodLink.text}
          </Link>
        </p>
      </Section>
    </article>
  );
}
