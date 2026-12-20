import Link from "next/link";
import { LeaderboardTable } from "@/components/LeaderboardTable";
import { SearchBox } from "@/components/SearchBox";
import { HOME_UI } from "@/content/audit";
import { LEADERBOARD_UI } from "@/content/leaderboard";
import { BRAND_PARTS } from "@/content/site";
import { HOME_LEADERBOARD_ROWS } from "@/engine/constants";
import { fill, formatDate, formatNumber } from "@/lib/format";
import { publishedSnapshot } from "@/snapshot/published";

const t = LEADERBOARD_UI;

export default function HomePage() {
  const snapshot = publishedSnapshot();
  const top = snapshot?.leaderboard.rows.slice(0, HOME_LEADERBOARD_ROWS) ?? [];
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

      {/* The top of the frozen leaderboard (spec 05.2). Static: read from the repo at build. */}
      <section className="mt-12" data-testid="home-leaderboard">
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
          <div>
            <h2 className="text-xl font-semibold tracking-tight">{t.homeHeading.text}</h2>
            {snapshot === null ? null : (
              <p className="mt-1 text-sm text-muted-foreground">
                {fill(t.homeLead.text, {
                  shown: formatNumber(top.length),
                  listed: formatNumber(snapshot.leaderboard.listed),
                  date: formatDate(Date.parse(`${snapshot.date}T00:00:00Z`)),
                })}
              </p>
            )}
          </div>
          <Link href="/leaderboard" className="link text-sm">
            {t.homeFullList.text}
          </Link>
        </div>
        {snapshot === null ? (
          <p
            className="panel mt-4 border-dashed px-5 py-10 text-center text-sm text-muted-foreground"
            data-testid="leaderboard-empty"
          >
            {t.empty.text}
          </p>
        ) : (
          <div className="mt-4">
            <LeaderboardTable
              rows={top}
              snapshotDate={formatDate(Date.parse(`${snapshot.date}T00:00:00Z`))}
            />
          </div>
        )}
      </section>
    </>
  );
}
