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
        <h1 className="text-2xl font-semibold sm:text-3xl">{t.title.text}</h1>
        <p className="mt-3 text-muted-foreground" data-testid="leaderboard-empty">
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
      <h1 className="text-2xl font-semibold sm:text-3xl">{t.title.text}</h1>
      <p className="mt-2 max-w-3xl text-muted-foreground">{fill(t.lead.text, slots)}</p>
      <p className="mt-1 max-w-3xl text-muted-foreground" data-testid="claim-count">
        {fill(t.claimCount.text, slots)}
      </p>
      <p className="mt-4 text-sm" data-testid="snapshot-date" data-date={date}>
        {fill(t.snapshot.text, slots)}
      </p>

      <div className="mt-6">
        <LeaderboardTable rows={leaderboard.rows} snapshotDate={slots.date} />
      </div>

      <dl className="mt-8 text-sm">
        <dt className="font-medium">{t.hashLabel.text}</dt>
        <dd className="mt-1 font-mono break-all" data-testid="snapshot-hash">
          {leaderboardSha256}
        </dd>
      </dl>
      <p className="mt-2 text-sm">
        <Link href="/method#verify-snapshot" className="underline underline-offset-2">
          {t.hashHelp.text}
        </Link>
      </p>
    </>
  );
}
