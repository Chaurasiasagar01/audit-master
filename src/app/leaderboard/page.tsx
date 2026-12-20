import type { Metadata } from "next";
import Link from "next/link";
import { LeaderboardTable } from "@/components/LeaderboardTable";
import { LEADERBOARD_UI } from "@/content/leaderboard";
import { fill, formatDate, formatNumber } from "@/lib/format";
import { publishedSnapshot } from "@/snapshot/published";

const t = LEADERBOARD_UI;

export const metadata: Metadata = { title: t.title.text };

/**
 * Static: built from the frozen snapshot in the repo, so it never calls
 * Hyperliquid (spec 05.1, ADR 0008).
 */
export default function LeaderboardPage() {
  const snapshot = publishedSnapshot();
  if (snapshot === null) {
    return (
      <>
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">{t.title.text}</h1>
        <p
          className="panel mt-6 border-dashed px-5 py-10 text-center text-sm text-muted-foreground"
          data-testid="leaderboard-empty"
        >
          {t.empty.text}
        </p>
      </>
    );
  }
  const { leaderboard, leaderboardSha256, date } = snapshot;
  const claimed = leaderboard.rows.filter((row) => row.aiClaim !== null).length;
  const slots = {
    listed: formatNumber(leaderboard.listed),
    claimed: formatNumber(claimed),
    date: formatDate(Date.parse(`${date}T00:00:00Z`)),
  };
  return (
    <>
      <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">{t.title.text}</h1>
      <p className="mt-3 max-w-3xl text-muted-foreground">{fill(t.lead.text, slots)}</p>
      <p className="mt-1 max-w-3xl text-muted-foreground" data-testid="claim-count">
        {fill(t.claimCount.text, slots)}
      </p>
      <p
        className="mt-5 flex max-w-3xl gap-3 rounded-lg border border-border bg-surface px-4 py-3 text-sm text-muted-foreground"
        data-testid="snapshot-date"
        data-date={date}
      >
        <span aria-hidden="true" className="mt-1.5 size-1.5 shrink-0 rounded-full bg-primary" />
        <span>{fill(t.snapshot.text, slots)}</span>
      </p>

      <div className="mt-6">
        <LeaderboardTable rows={leaderboard.rows} snapshotDate={slots.date} />
      </div>

      <div className="panel mt-8 p-5">
        <dl className="text-sm">
          <dt className="eyebrow">{t.hashLabel.text}</dt>
          <dd
            className="mt-2 rounded-lg border border-border bg-background px-3 py-2 font-mono text-xs break-all text-mint sm:text-sm"
            data-testid="snapshot-hash"
          >
            {leaderboardSha256}
          </dd>
        </dl>
        <p className="mt-3 text-sm">
          <Link href="/method#verify-snapshot" className="link">
            {t.hashHelp.text}
          </Link>
        </p>
      </div>
    </>
  );
}
