import { TIMELINE_KIND_TEXTS, TIMELINE_UI } from "@/content/timeline";
import type { Timeline, TimelineKind } from "@/engine/timeline";
import { TIMELINE_KINDS } from "@/engine/timeline";
import { fill, formatDate, formatDateTime, formatNumber, formatUsd } from "@/lib/format";

const t = TIMELINE_UI;

/** A dot per kind, so a long list can be scanned. The label beside it carries the meaning. */
const DOT: Record<TimelineKind, string> = {
  deposit: "bg-primary",
  transfer_in: "bg-primary",
  follower_deposit: "bg-primary",
  vault_withdrawal: "bg-primary",
  withdrawal: "bg-warning",
  transfer_out: "bg-warning",
  follower_withdrawal: "bg-warning",
  vault_deposit: "bg-warning",
  liquidation: "bg-negative",
  other: "bg-input",
};

/**
 * The event timeline (spec 05.3, ADR 0023): what the ledger holds, totals by
 * kind, and the listed events, latest first. Server-rendered, so it reads
 * without JavaScript like the rest of the report.
 */
export function EventTimeline({ timeline }: { timeline: Timeline }) {
  const { eventsCount, eventsFrom, eventsTo, eventsCapped, eventsGap, totals, events } = timeline;
  const count = formatNumber(eventsCount);
  const kinds = TIMELINE_KINDS.filter((kind) => totals[kind].count > 0);

  return (
    <div data-testid="timeline">
      <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground">{t.lead.text}</p>
      <p
        className="mt-2 text-sm leading-relaxed text-muted-foreground"
        data-testid="timeline-coverage"
      >
        {eventsFrom === null || eventsTo === null
          ? t.none.text
          : fill(t.coverage.text, {
              count,
              from: formatDate(eventsFrom),
              to: formatDate(eventsTo),
            })}
        {eventsGap !== null
          ? ` ${fill(t.cappedWithLatest.text, {
              from: formatDate(eventsGap[0]),
              to: formatDate(eventsGap[1]),
            })}`
          : eventsCapped
            ? ` ${fill(t.capped.text, { count })}`
            : null}
        {events.length < eventsCount
          ? ` ${fill(t.listed.text, { shown: formatNumber(events.length), count })}`
          : null}
      </p>

      {kinds.length === 0 ? null : (
        <>
          <dl
            className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
            aria-label={t.totalsCaption.text}
            data-testid="timeline-totals"
          >
            {kinds.map((kind) => (
              <div key={kind} className="panel p-4" data-kind={kind}>
                <dt className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
                  <span
                    aria-hidden="true"
                    className={`size-2 shrink-0 rounded-full ${DOT[kind]}`}
                  />
                  {TIMELINE_KIND_TEXTS[kind].label.text}
                </dt>
                <dd className="mt-2">
                  {totals[kind].usd === null ? (
                    <span className="text-xl font-semibold tracking-tight text-muted-foreground">
                      {t.notAvailable.text}
                    </span>
                  ) : (
                    <span className="text-xl font-semibold tracking-tight tabular-nums">
                      {formatUsd(totals[kind].usd)}
                    </span>
                  )}
                  <span className="mt-1 block text-sm text-muted-foreground">
                    {fill(t.events.text, { count: formatNumber(totals[kind].count) })}
                  </span>
                </dd>
              </div>
            ))}
          </dl>

          <div className="panel mt-4 max-h-[28rem] overflow-auto">
            <table
              className="w-full border-separate border-spacing-0 text-left text-sm"
              data-testid="timeline-table"
            >
              <caption className="sr-only">{t.listCaption.text}</caption>
              <thead className="sticky top-0 bg-muted text-xs text-muted-foreground">
                <tr>
                  <th scope="col" className="border-b border-border px-3 py-3 sm:px-4 font-medium">
                    {t.date.text}
                  </th>
                  <th scope="col" className="border-b border-border px-3 py-3 sm:px-4 font-medium">
                    {t.event.text}
                  </th>
                  <th
                    scope="col"
                    className="border-b border-border px-3 py-3 sm:px-4 text-right font-medium"
                  >
                    {t.amount.text}
                  </th>
                </tr>
              </thead>
              <tbody>
                {/* Latest first. The report holds them oldest first. */}
                {events
                  .map((event, i) => ({ event, i }))
                  .reverse()
                  .map(({ event: [time, kind, type, usd], i }) => (
                    <tr key={i} className="hover:bg-muted/40" data-kind={kind}>
                      <th
                        scope="row"
                        className="border-b border-border/70 px-3 py-2.5 sm:px-4 font-normal whitespace-nowrap text-muted-foreground tabular-nums"
                      >
                        {formatDateTime(time)}
                      </th>
                      <td className="border-b border-border/70 px-3 py-2.5 sm:px-4">
                        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <span
                            aria-hidden="true"
                            className={`size-2 shrink-0 rounded-full ${DOT[kind]}`}
                          />
                          <span
                            className={kind === "liquidation" ? "font-medium text-negative" : ""}
                          >
                            {TIMELINE_KIND_TEXTS[kind].label.text}
                          </span>
                          {kind === "other" ? (
                            <code className="font-mono text-xs text-muted-foreground">{type}</code>
                          ) : null}
                        </span>
                      </td>
                      <td className="border-b border-border/70 px-3 py-2.5 sm:px-4 text-right tabular-nums">
                        {usd === null ? (
                          <span className="text-muted-foreground">{t.notAvailable.text}</span>
                        ) : (
                          formatUsd(usd)
                        )}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
