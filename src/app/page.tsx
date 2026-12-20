import { SearchBox } from "@/components/SearchBox";
import { HOME_UI } from "@/content/audit";
import { BRAND } from "@/content/site";

export default function HomePage() {
  return (
    <>
      <h1 className="text-2xl font-semibold sm:text-3xl">{BRAND}</h1>
      <p className="mt-2 max-w-2xl text-muted-foreground">{HOME_UI.intro.text}</p>
      <div className="mt-8 max-w-2xl">
        <SearchBox />
      </div>

      {/* MILESTONE 6 SLOT: the top 10 of the frozen leaderboard (spec 05.2) goes here. */}
      <section className="mt-12" data-testid="leaderboard-slot">
        <h2 className="text-lg font-semibold">{HOME_UI.leaderboardHeading.text}</h2>
        <p className="mt-3 rounded-lg border border-dashed border-border p-6 text-sm text-muted-foreground">
          {HOME_UI.leaderboardSlot.text}
        </p>
      </section>
    </>
  );
}
