import Link from "next/link";
import { LeaderboardTable } from "@/components/LeaderboardTable";
import { SearchBox } from "@/components/SearchBox";
import { HOME_UI } from "@/content/audit";
import { LEADERBOARD_UI } from "@/content/leaderboard";
import { BRAND } from "@/content/site";
import { HOME_LEADERBOARD_ROWS } from "@/engine/constants";
import { fill, formatDate, formatNumber } from "@/lib/format";
import { publishedSnapshot } from "@/snapshot/published";

const t = LEADERBOARD_UI;

export default function HomePage() {
  const snapshot = publishedSnapshot();
  const top = snapshot?.leaderboard.rows.slice(0, HOME_LEADERBOARD_ROWS) ?? [];
  return (
    <>
      <h1 className="text-2xl font-semibold sm:text-3xl">{BRAND}</h1>
      <p className="mt-2 max-w-2xl text-muted-foreground">{HOME_UI.intro.text}</p>
      <div className="mt-8 max-w-2xl">
        <SearchBox />
      </div>

      {/* The top of the frozen leaderboard (spec 05.2). Static: read from the repo at build. */}
      <section className="mt-12" data-testid="home-leaderboard">
        <h2 className="text-lg font-semibold">{t.homeHeading.text}</h2>
        {snapshot === null ? (
          <p className="mt-3 text-sm text-muted-foreground" data-testid="leaderboard-empty">
            {t.empty.text}
          </p>
        ) : (
          <>
            <p className="mt-1 text-sm text-muted-foreground">
              {fill(t.homeLead.text, {
                shown: formatNumber(top.length),
                listed: formatNumber(snapshot.leaderboard.listed),
                date: formatDate(Date.parse(`${snapshot.date}T00:00:00Z`)),
              })}
            </p>
            <div className="mt-3">
              <LeaderboardTable
                rows={top}
                snapshotDate={formatDate(Date.parse(`${snapshot.date}T00:00:00Z`))}
              />
            </div>
          </>
        )}
        <p className="mt-4 text-sm">
          <Link href="/leaderboard" className="underline underline-offset-2">
            {t.homeFullList.text}
          </Link>
        </p>
      </section>
    </>
  );
}
