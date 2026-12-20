import Link from "next/link";
import { AUDIT_UI } from "@/content/audit";
import { FIGURE_TEXTS } from "@/content/figures";
import { LEADERBOARD_UI, UNRANKED_REASON_TEXTS } from "@/content/leaderboard";
import type { AiClaim, LeaderboardRow } from "@/engine/leaderboard";
import {
  fill,
  formatNumber,
  formatPercent,
  formatSignedPercent,
  formatSignedPoints,
  shortAddress,
} from "@/lib/format";

const t = LEADERBOARD_UI;
const TH = "border-b border-border px-3 py-2 align-bottom font-medium whitespace-nowrap";
const TD = "border-b border-border px-3 py-2 align-top";
const LINK = "underline underline-offset-2";
const COLUMNS = 10;

/** A null figure is "n/a", never a blank (spec 05.4). */
function Figure({ value }: { value: string | null }) {
  return value === null ? (
    <span className="text-muted-foreground">{t.notAvailable.text}</span>
  ) : (
    <>{value}</>
  );
}

/**
 * An "AI agent" claim is only ever shown as a link to its source (spec 01,
 * guardrail 2: no source, no label).
 */
export function ClaimLink({ claim, text }: { claim: AiClaim; text: string }) {
  return (
    <a
      href={claim.source}
      className={LINK}
      target="_blank"
      rel="noopener noreferrer nofollow"
      data-testid="ai-claim-source"
    >
      {text}
    </a>
  );
}

function Row({ row }: { row: LeaderboardRow }) {
  return (
    <tr
      data-testid="leaderboard-row"
      data-address={row.address}
      data-rank={row.rank ?? ""}
      data-unranked-reason={row.unrankedReason ?? ""}
    >
      <td className={`${TD} tabular-nums`} data-column="rank">
        {row.rank !== null ? (
          row.rank
        ) : (
          <span className="text-muted-foreground">
            {t.unranked.text}
            {row.unrankedReason === null ? null : (
              <span className="block text-xs">
                {UNRANKED_REASON_TEXTS[row.unrankedReason].text}
              </span>
            )}
          </span>
        )}
      </td>
      <th scope="row" className={`${TD} text-left font-medium`} data-column="name">
        {/* No prefetch: opening an audit page runs a live audit. */}
        <Link href={`/a/${row.address}`} prefetch={false} className={LINK}>
          {row.name}
        </Link>
      </th>
      <td className={`${TD} font-mono text-xs whitespace-nowrap`} data-column="address">
        {shortAddress(row.address)}
      </td>
      <td className={TD} data-column="kind">
        {row.kind === "vault" ? t.kindVault.text : t.kindAccount.text}
      </td>
      <td className={TD} data-column="claim">
        {row.aiClaim === null ? (
          <span className="text-muted-foreground">{t.noClaim.text}</span>
        ) : (
          <ClaimLink
            claim={row.aiClaim}
            text={fill(t.claimedBy.text, { claimedBy: row.aiClaim.claimedBy })}
          />
        )}
      </td>
      <td className={`${TD} text-right tabular-nums`} data-column="return">
        <Figure value={row.return === null ? null : formatSignedPercent(row.return)} />
      </td>
      <td className={`${TD} text-right tabular-nums`} data-column="worstDrop">
        <Figure value={row.worstDrop === null ? null : formatPercent(row.worstDrop)} />
      </td>
      <td className={`${TD} text-right tabular-nums`} data-column="riskAdjustedReturn">
        <Figure
          value={row.riskAdjustedReturn === null ? null : formatNumber(row.riskAdjustedReturn, 2)}
        />
      </td>
      <td className={`${TD} text-right tabular-nums`} data-column="vsBtc">
        <Figure
          value={
            row.vsBtc === null
              ? null
              : fill(AUDIT_UI.points.text, { value: formatSignedPoints(row.vsBtc) })
          }
        />
      </td>
      <td className={`${TD} text-right whitespace-nowrap tabular-nums`} data-column="recordDays">
        <Figure
          value={
            row.recordDays === null
              ? null
              : fill(t.days.text, { days: formatNumber(row.recordDays) })
          }
        />
      </td>
    </tr>
  );
}

/**
 * The leaderboard (spec 05.4): ranked rows, then unranked rows with the
 * reason shown, in the order of the frozen file. Every row links to its
 * audit page.
 */
export function LeaderboardTable({
  rows,
  snapshotDate,
}: {
  rows: readonly LeaderboardRow[];
  snapshotDate: string;
}) {
  const ranked = rows.filter((row) => row.rank !== null);
  const unranked = rows.filter((row) => row.rank === null);
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-left text-sm" data-testid="leaderboard-table">
        <caption className="sr-only">{fill(t.caption.text, { date: snapshotDate })}</caption>
        <thead>
          <tr>
            <th scope="col" className={TH}>
              {t.rank.text}
            </th>
            <th scope="col" className={TH}>
              {t.name.text}
            </th>
            <th scope="col" className={TH}>
              {t.address.text}
            </th>
            <th scope="col" className={TH}>
              {t.kind.text}
            </th>
            <th scope="col" className={TH}>
              {t.claim.text}
            </th>
            <th scope="col" className={`${TH} text-right`}>
              {FIGURE_TEXTS.return.label.text}
            </th>
            <th scope="col" className={`${TH} text-right`}>
              {FIGURE_TEXTS.worstDrop.label.text}
            </th>
            <th scope="col" className={`${TH} text-right`}>
              {FIGURE_TEXTS.riskAdjustedReturn.label.text}
            </th>
            <th scope="col" className={`${TH} text-right`}>
              {FIGURE_TEXTS.vsBtc.label.text}
            </th>
            <th scope="col" className={`${TH} text-right`}>
              {FIGURE_TEXTS.recordLength.label.text}
            </th>
          </tr>
        </thead>
        {ranked.length > 0 ? (
          <tbody data-testid="ranked-rows">
            {ranked.map((row) => (
              <Row key={row.address} row={row} />
            ))}
          </tbody>
        ) : null}
        {unranked.length > 0 ? (
          <tbody data-testid="unranked-rows">
            <tr>
              <th
                scope="rowgroup"
                colSpan={COLUMNS}
                className="border-b border-border bg-muted px-3 py-2 text-left text-xs font-medium text-muted-foreground"
              >
                {t.unrankedGroup.text}
              </th>
            </tr>
            {unranked.map((row) => (
              <Row key={row.address} row={row} />
            ))}
          </tbody>
        ) : null}
      </table>
    </div>
  );
}
