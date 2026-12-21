import type { Metadata } from "next";
import Link from "next/link";
import { liveBoard } from "@/app/_lib/board";
import { LeaderboardTable } from "@/components/LeaderboardTable";
import { UpdatedAgo } from "@/components/UpdatedAgo";
import { SearchBox } from "@/components/SearchBox";
import { HOME_UI } from "@/content/audit";
import { LEADERBOARD_UI } from "@/content/leaderboard";
import { BRAND_PARTS } from "@/content/site";
import { HOME_LEADERBOARD_ROWS } from "@/engine/constants";
import { fill, formatDate, formatNumber } from "@/lib/format";

const t = LEADERBOARD_UI;

export const metadata: Metadata = { alternates: { canonical: "/" } };

/** A background regeneration audits the address that is due; the host must let it finish. */
// Must be a literal for Next. Keep it equal to BOARD_MAX_DURATION_SECONDS.
export const maxDuration = 300;

export default async function HomePage() {
  const board = await liveBoard();
  const top = board?.leaderboard.rows.slice(0, HOME_LEADERBOARD_ROWS) ?? [];
  return (
    <>
      <section className="panel relative isolate overflow-hidden px-5 py-10 sm:px-10 sm:py-14">
        {/* Decoration only: a glow in the accent colour and a faint grid. */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(60%_80%_at_85%_0%,rgba(80,210,193,0.16),transparent_70%)]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10 [mask-image:linear-gradient(to_bottom,black,transparent_85%)] bg-[linear-gradient(to_right,rgba(151,252,228,0.05)_1px,transparent_1px),linear-gradient(to_bottom,rgba(151,252,228,0.05)_1px,transparent_1px)] bg-[size:44px_44px]"
        />
        <p className="eyebrow">{HOME_UI.eyebrow.text}</p>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-5xl">
          {BRAND_PARTS.org} <span className="font-normal text-input max-sm:hidden">|</span>{" "}
          <span className="text-primary max-sm:block">{BRAND_PARTS.product}</span>
        </h1>
        <p className="mt-4 max-w-2xl text-base text-muted-foreground sm:text-lg">
          {HOME_UI.intro.text}
        </p>
        <div className="mt-8 max-w-2xl">
          <SearchBox />
        </div>
      </section>

      {/* The top of the live leaderboard (spec 05.2, ADR 0025): static, refreshed in the background. */}
      <section className="mt-12" data-testid="home-leaderboard">
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
          <div>
            <h2 className="text-xl font-semibold tracking-tight">{t.homeHeading.text}</h2>
            {board === null ? null : (
              <p className="mt-1 text-sm text-muted-foreground">
                {fill(t.homeLead.text, {
                  shown: formatNumber(top.length),
                  listed: formatNumber(board.leaderboard.listed),
                })}{" "}
                <UpdatedAgo updatedAt={board.updatedAt} />.
              </p>
            )}
          </div>
          <Link href="/leaderboard" className="link text-sm">
            {t.homeFullList.text}
          </Link>
        </div>
        {board === null ? (
          <p
            className="panel mt-4 border-dashed px-5 py-10 text-center text-sm text-muted-foreground"
            data-testid="leaderboard-empty"
          >
            {t.empty.text}
          </p>
        ) : (
          <div className="mt-4">
            <LeaderboardTable rows={top} snapshotDate={formatDate(board.updatedAt)} />
          </div>
        )}
      </section>
    </>
  );
}
