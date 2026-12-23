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
  VAULT_FOLLOWERS_LIST_MAX,
} from "@/engine/constants";
import { LEADERBOARD_UI } from "@/content/leaderboard";
import { TIMELINE_UI } from "@/content/timeline";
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
import { EventTimeline } from "./EventTimeline";
import { InfoPopover } from "./InfoPopover";
import { LiveAuditPending } from "./LiveAuditPending";
import { ClaimLink } from "./LeaderboardTable";
import { ShareBar } from "./ShareBar";

const btcFall = formatPercent(BTC_FALL_THRESHOLD).replace(".0%", "%");

/** "n/a" with the reason taken from the report's flags (spec 05.3: never a blank). */
function NotAvailable({ reason }: { reason: FlagCode | null }) {
  return (
    <>
      <span className="text-2xl font-semibold tracking-tight text-muted-foreground">
        {AUDIT_UI.notAvailable.text}
      </span>
      <span className="mt-1.5 block text-sm leading-relaxed text-muted-foreground">
        {reason === null ? NOT_AVAILABLE_FALLBACK.text : FLAG_TEXTS[reason].reason.text}
      </span>
    </>
  );
}

/** Green for a gain, red for a loss. The sign is printed too (spec 05.7). */
function tone(value: number | null | undefined): string {
  if (value === null || value === undefined || value === 0) return "";
  return value > 0 ? "text-positive" : "text-negative";
}

const VALUE = "text-2xl font-semibold tracking-tight tabular-nums sm:text-[1.7rem]";

function Figure({
  figure,
  value,
  reason,
  signed,
  details,
  children,
}: {
  figure: FigureKey;
  /** Behind the ⓘ, after the definition: this account's dates and base. */
  details?: ReadonlyArray<string | null>;
  /** The formatted value, or null for "n/a". */
  value: string | null;
  reason: FlagCode | null;
  /** The number behind a signed figure, to colour it as a gain or a loss. */
  signed?: number | null;
  children?: ReactNode;
}) {
  const text = FIGURE_TEXTS[figure];
  return (
    <div className="panel p-4 transition-colors hover:border-input sm:p-5" data-figure={figure}>
      <dt className="flex items-center gap-1 text-sm font-medium text-muted-foreground">
        {text.label.text}
        <InfoPopover
          label={fill(AUDIT_UI.infoButton.text, { figure: text.label.text })}
          text={text.info.text}
          details={(details ?? []).filter((detail): detail is string => detail !== null)}
        />
      </dt>
      <dd className="mt-2">
        {value === null ? (
          <NotAvailable reason={reason} />
        ) : (
          <span className={`${VALUE} ${tone(signed)}`}>{value}</span>
        )}
        {children ? (
          <div className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{children}</div>
        ) : null}
      </dd>
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-12">
      <h2 className="flex items-center gap-3 text-lg font-semibold tracking-tight">
        <span aria-hidden="true" className="h-4 w-1 rounded-full bg-primary" />
        {title}
      </h2>
      <div className="mt-4">{children}</div>
    </section>
  );
}

/** The audit page for one report (spec 05.3), in the spec's order. Every figure can be null. */
export function AuditReport({
  report,
  json,
  sha256,
  aiClaim = null,
  frozenDate = null,
  livePending = false,
}: {
  /** The frozen report is shown because the live audit is still running, not because it failed (ADR 0040). */
  livePending?: boolean;
  report: Report;
  json: string;
  sha256: string;
  /** From the leaderboard list, for a listed address. Not part of the report. */
  aiClaim?: AiClaim | null;
  /** Set when this is the snapshot's frozen report, shown because the live fetch failed (ADR 0024). */
  frozenDate?: string | null;
}) {
  const { subject, record, figures, trades, funding, flags, series } = report;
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

  // Feedback of 2026-12-23: what each figure covers, in this account's dates and dollars.
  const period =
    record.start === null || record.end === null
      ? null
      : { from: formatDate(record.start), to: formatDate(record.end) };
  const valueAt = (time: number | null): string | null => {
    const reading = series.readings.find(([t]) => t === time);
    return reading === undefined ? null : formatUsd(Number(reading[1]));
  };
  const startValue = valueAt(record.start);
  const endValue = valueAt(record.end);
  const periodDetail = period === null ? null : fill(AUDIT_UI.periodDetail.text, period);
  const returnSlots =
    period === null || startValue === null ? null : { ...period, start: startValue };
  const profitSlots =
    returnSlots === null || endValue === null ? null : { ...returnSlots, end: endValue };
  const vsBtcSlots =
    period === null || figures.btcReturn === null || figures.return === null
      ? null
      : {
          ...period,
          return: formatSignedPercent(figures.return),
          btc: formatSignedPercent(figures.btcReturn),
        };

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
      <header className="panel relative isolate overflow-hidden p-5 sm:p-8">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(55%_90%_at_100%_0%,rgba(80,210,193,0.13),transparent_70%)]"
        />
        <p className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-muted-foreground">
          <span className="chip border-primary/40 bg-primary/10 text-primary">
            {subject.kind === "vault" ? AUDIT_UI.kindVault.text : AUDIT_UI.kindAccount.text}
          </span>
          <span>{fill(AUDIT_UI.asOf.text, { date: formatDateTime(report.asOf) })}</span>
        </p>
        <p
          className="mt-3 font-mono text-sm break-all text-muted-foreground"
          data-testid="subject-address"
        >
          {subject.address}
        </p>

        {/* The live fetch failed and this is the snapshot's report: said before anything else. */}
        {frozenDate === null ? null : (
          <p
            className="mt-4 rounded-md border border-border bg-muted px-4 py-3 text-sm leading-relaxed"
            role="status"
            data-testid="frozen-notice"
            data-snapshot-date={frozenDate}
            data-live-pending={livePending ? "true" : undefined}
          >
            {fill(livePending ? AUDIT_UI.pendingNotice.text : AUDIT_UI.frozenNotice.text, {
              date: formatDate(Date.parse(`${frozenDate}T00:00:00Z`)),
            })}{" "}
            {livePending ? <LiveAuditPending /> : null}
            <Link href={`/a/${subject.address}`} prefetch={false} className="underline">
              {livePending ? AUDIT_UI.pendingRetry.text : AUDIT_UI.frozenRetry.text}
            </Link>
          </p>
        )}

        {/* An "AI agent" claim is shown only with its source (spec 05.3; no source, no label). */}
        {aiClaim ? (
          <p className="mt-2 text-sm text-muted-foreground" data-testid="ai-claim">
            <ClaimLink claim={aiClaim} text={LEADERBOARD_UI.claimLabel.text} />
          </p>
        ) : null}

        {/* 1. Verdict */}
        <h1
          className="mt-5 text-2xl leading-snug font-semibold tracking-tight text-pretty sm:text-[2rem] sm:leading-tight"
          data-testid="verdict"
        >
          {report.verdict.text}
        </h1>
        {/* Open question 22: what "after fees" counts for positions still open. */}
        <p
          className="mt-3 max-w-3xl text-sm text-muted-foreground"
          data-testid="open-positions-note"
        >
          {AUDIT_UI.openPositionsNote.text}
        </p>
      </header>

      {/* 2. Badges: short record, then every flag */}
      {record.shortRecord || flags.length > 0 ? (
        <div
          className="mt-4 rounded-xl border border-warning/25 bg-warning/[0.04] p-4 sm:p-5"
          data-testid="badges"
        >
          <ul className="flex flex-wrap gap-2">
            {record.shortRecord ? (
              <li>
                <Badge variant="warning" data-badge="short_record">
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
          <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-muted-foreground marker:text-warning/70">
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
        <section className="panel mt-4 p-4 sm:p-5" data-testid="vault">
          <h2 className="eyebrow">{AUDIT_UI.vaultHeading.text}</h2>
          <p className="mt-2 text-xl font-semibold tracking-tight">{subject.vault.name}</p>
          <p className="mt-1 text-sm">
            {AUDIT_UI.vaultLeader.text}:{" "}
            <Link
              href={`/a/${subject.vault.leader}`}
              prefetch={false}
              className="link font-mono text-xs break-all sm:text-sm"
            >
              {subject.vault.leader}
            </Link>
          </p>
          {/* How many hold a share; a full list is a lower bound (ADR 0032). */}
          <p className="mt-1 text-sm" data-testid="vault-followers">
            {AUDIT_UI.vaultFollowers.text}:{" "}
            {subject.vault.followers === null
              ? AUDIT_UI.vaultFollowersNone.text
              : subject.vault.followersCapped
                ? fill(AUDIT_UI.vaultFollowersCapped.text, {
                    count: formatNumber(subject.vault.followers),
                    max: formatNumber(VAULT_FOLLOWERS_LIST_MAX),
                  })
                : formatNumber(subject.vault.followers)}
          </p>
          {subject.vault.description ? (
            <p className="mt-3 max-w-3xl text-sm leading-relaxed whitespace-pre-line text-muted-foreground">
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
            signed={figures.return}
            details={[returnSlots && fill(AUDIT_UI.returnDetail.text, returnSlots)]}
          >
            {figures.return !== null && returnSlots
              ? fill(AUDIT_UI.returnBasis.text, returnSlots)
              : null}
          </Figure>
          <Figure
            figure="profitUsd"
            value={formatUsd(figures.profitUsd)}
            reason={null}
            signed={figures.profitUsd}
            details={[profitSlots && fill(AUDIT_UI.profitDetail.text, profitSlots)]}
          >
            {profitSlots ? fill(AUDIT_UI.profitBasis.text, profitSlots) : null}
          </Figure>
          <Figure
            figure="vsBtc"
            value={
              figures.vsBtc === null
                ? null
                : fill(AUDIT_UI.points.text, { value: formatSignedPoints(figures.vsBtc) })
            }
            reason={reason("vsBtc")}
            signed={figures.vsBtc}
            details={[vsBtcSlots && fill(AUDIT_UI.vsBtcDetail.text, vsBtcSlots)]}
          >
            {figures.vsBtc !== null && vsBtcSlots
              ? fill(AUDIT_UI.vsBtcBasis.text, vsBtcSlots)
              : null}
          </Figure>
          {/* How far apart the readings are is behind the ⓘ, not under the figure. */}
          <Figure
            figure="worstDrop"
            value={figures.worstDrop === null ? null : formatPercent(figures.worstDrop)}
            reason={reason("worstDrop")}
            details={[periodDetail, spacing]}
          />
          <Figure
            figure="daysUnderwater"
            value={
              figures.daysUnderwater === null
                ? null
                : fill(AUDIT_UI.days.text, { days: formatNumber(figures.daysUnderwater) })
            }
            reason={reason("daysUnderwater")}
            details={[periodDetail, spacing]}
          />
          <Figure
            figure="worstWeek"
            value={figures.worstWeek === null ? null : formatSignedPercent(figures.worstWeek.value)}
            reason={reason("worstWeek")}
            signed={figures.worstWeek?.value ?? null}
            details={[periodDetail]}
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
              signed={figures.worstPeriod?.value ?? null}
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
            signed={figures.riskAdjustedReturn}
            details={[periodDetail]}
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
        <p className="text-sm leading-relaxed text-muted-foreground" data-testid="fills-coverage">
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
        <dl className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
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
            {trades.feesOtherTokensFillCount > 0 ? (
              <span className="block" data-testid="fees-other-tokens">
                {fill(AUDIT_UI.feesOtherTokens.text, {
                  usd: formatUsd(trades.feesOtherTokensUsd),
                  count: formatNumber(trades.feesOtherTokensFillCount),
                })}
              </span>
            ) : null}
            {trades.feesUnconvertedFillCount > 0 ? (
              <span className="block" data-testid="fees-unconverted">
                {fill(AUDIT_UI.feesUnconverted.text, {
                  count: formatNumber(trades.feesUnconvertedFillCount),
                })}
              </span>
            ) : null}
          </Figure>
          <Figure
            figure="fundingUsd"
            value={funding.netUsd === null ? null : formatUsd(funding.netUsd)}
            reason={null}
            signed={funding.netUsd}
          >
            <span data-testid="funding-coverage">
              {funding.netUsd === null
                ? AUDIT_UI.fundingNotRead.text
                : funding.from === null || funding.to === null
                  ? AUDIT_UI.fundingNone.text
                  : fill(AUDIT_UI.fundingCoverage.text, {
                      count: formatNumber(funding.count),
                      from: formatDate(funding.from),
                      to: formatDate(funding.to),
                    })}
              {funding.capped
                ? ` ${fill(AUDIT_UI.fundingCappedNote.text, { count: formatNumber(funding.count) })}`
                : null}
            </span>
          </Figure>
        </dl>
      </Section>

      {/* 4. Account-value chart, drawdowns shaded */}
      <Section title={AUDIT_UI.chartHeading.text}>
        {points.length === 0 ? (
          <p className="text-sm text-muted-foreground">{AUDIT_UI.chartEmpty.text}</p>
        ) : (
          <figure className="panel p-3 sm:p-5">
            <AccountValueChart points={points} periods={periods} showIndex={!unusable} />
            <figcaption className="mt-3 px-1 text-sm leading-relaxed text-muted-foreground">
              {AUDIT_UI.chartCaption.text}{" "}
              <span data-testid="chart-shading-note">
                {unusable ? (
                  AUDIT_UI.chartNoShading.text
                ) : (
                  <>
                    <span
                      aria-hidden="true"
                      className="mr-1.5 inline-block size-3 rounded-sm border border-negative/50 bg-negative/20 align-middle"
                    />
                    {AUDIT_UI.chartShading.text}
                  </>
                )}
              </span>
            </figcaption>
            <details className="mt-3 px-1">
              <summary className="link inline cursor-pointer text-sm font-medium">
                {fill(AUDIT_UI.tableSummary.text, { count: formatNumber(points.length) })}
              </summary>
              <div className="mt-3 max-h-96 overflow-auto rounded-lg border border-border bg-background">
                <table className="w-full text-right text-sm tabular-nums" data-testid="chart-table">
                  <thead className="sticky top-0 bg-muted text-xs text-muted-foreground">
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
                      <tr key={t} className="border-t border-border/70 hover:bg-muted/40">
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

      {/* Event timeline: what moved account value besides trading (ADR 0023) */}
      <Section title={TIMELINE_UI.heading.text}>
        <EventTimeline timeline={report.timeline} />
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
                figures.return,
              ],
              [
                AUDIT_UI.btcBtc.text,
                figures.btcReturn === null ? null : formatSignedPercent(figures.btcReturn),
                reasonFor(report, BTC_RETURN_REASONS),
                figures.btcReturn,
              ],
              [
                AUDIT_UI.btcDifference.text,
                figures.vsBtc === null
                  ? null
                  : fill(AUDIT_UI.points.text, { value: formatSignedPoints(figures.vsBtc) }),
                reason("vsBtc"),
                figures.vsBtc,
              ],
            ] as const
          ).map(([label, value, why, amount]) => (
            <div key={label} className="panel p-4 sm:p-5">
              <dt className="text-sm font-medium text-muted-foreground">{label}</dt>
              <dd className="mt-2">
                {value === null ? (
                  <NotAvailable reason={why} />
                ) : (
                  <span className={`${VALUE} ${tone(amount)}`}>{value}</span>
                )}
              </dd>
            </div>
          ))}
        </dl>
        {record.start !== null && record.end !== null ? (
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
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
        <div className="panel p-4 sm:p-5">
          <ShareBar address={subject.address} json={json} shareText={report.verdict.text} />
          <p className="eyebrow mt-6">{AUDIT_UI.hashLabel.text}</p>
          <code
            className="mt-2 block rounded-lg border border-border bg-background px-3 py-2 font-mono text-xs break-all text-mint sm:text-sm"
            data-testid="report-sha256"
          >
            {sha256}
          </code>
          <p className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm">
            <Link href="/method#verify" className="link">
              {AUDIT_UI.hashHelp.text}
            </Link>
            <Link href="/method" className="link">
              {AUDIT_UI.methodLink.text}
            </Link>
          </p>
        </div>
      </Section>
    </article>
  );
}
