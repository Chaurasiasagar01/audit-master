import type { Metadata } from "next";
import Link from "next/link";
import { liveBoard } from "@/app/_lib/board";
import { BoardUnavailable } from "@/components/BoardUnavailable";
import { LeaderboardTable } from "@/components/LeaderboardTable";
import { NextUpdate } from "@/components/NextUpdate";
import { UpdatedAgo } from "@/components/UpdatedAgo";
import { LEADERBOARD_UI } from "@/content/leaderboard";
import { fill, formatDate, formatDateTime, formatNumber } from "@/lib/format";

const t = LEADERBOARD_UI;

export const metadata: Metadata = {
  title: t.title.text,
  alternates: { canonical: "/leaderboard" },
};

/** A background regeneration audits the address that is due; the host must let it finish. */
// Must be a literal for Next. Keep it equal to BOARD_MAX_DURATION_SECONDS.
export const maxDuration = 300;

/**
 * Static, and regenerated in the background every few minutes (ADR 0025).
 * Each regeneration audits only the address that is due, so every address
 * is refreshed about every 3 hours and no visitor waits for Hyperliquid.
 */
export default async function LeaderboardPage() {
  const board = await liveBoard();
  if (board === null) {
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
  const { leaderboard, updatedAt, oldestAt, unavailable } = board;
  const claimed = leaderboard.rows.filter((row) => row.aiClaim !== null).length;
  const slots = {
    listed: formatNumber(leaderboard.listed),
    claimed: formatNumber(claimed),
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
        data-testid="board-freshness"
      >
        <span aria-hidden="true" className="mt-1.5 size-1.5 shrink-0 rounded-full bg-primary" />
        <span>
          <span className="font-medium text-foreground">
            <UpdatedAgo updatedAt={updatedAt} />
          </span>
          {". "}
          {/* Only where the site audits the list itself; elsewhere nothing is coming. */}
          {process.env.AUDIT_LEADERBOARD === "live" ? (
            <>
              <NextUpdate
                updatedAt={updatedAt}
                count={leaderboard.listed + unavailable.length}
              />{" "}
            </>
          ) : null}
          {t.live.text}
          {oldestAt === null ? null : (
            <>
              {" "}
              <span data-testid="board-oldest" data-oldest-at={oldestAt}>
                {fill(t.oldest.text, { time: formatDateTime(oldestAt) })}
              </span>
            </>
          )}
        </span>
      </p>

      <div className="mt-6">
        <LeaderboardTable rows={leaderboard.rows} snapshotDate={formatDate(updatedAt)} />
      </div>

      <BoardUnavailable items={unavailable} />

      <p className="mt-8 text-sm">
        <Link href="/method#daily-copies" className="link">
          {t.copiesHelp.text}
        </Link>
      </p>
    </>
  );
}
