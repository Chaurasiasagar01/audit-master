"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { LEADERBOARD_UI } from "@/content/leaderboard";
import { nextRefreshAt } from "@/snapshot/slots";

const t = LEADERBOARD_UI;

/** How often the page asks for a newer board once one is due. */
const RELOAD_EVERY_MS = 60_000;

/** "02:59:07": hours, minutes and seconds, never negative. */
export function countdownText(remainingMs: number): string {
  const seconds = Math.max(0, Math.ceil(remainingMs / 1000));
  const two = (value: number) => String(value).padStart(2, "0");
  return `${two(Math.floor(seconds / 3600))}:${two(Math.floor((seconds % 3600) / 60))}:${two(seconds % 60)}`;
}

/**
 * A countdown to the leaderboard's next update (feedback of 2026-12-23).
 *
 * The board has no single update: each address is audited again on its own
 * 3-hour slot (ADR 0025), so this counts down to the next address that
 * falls due after the board on screen was put together. When that time has
 * passed it says so and asks the server for a newer board once a minute,
 * so an open page keeps up on its own.
 *
 * Rendered only where the site audits the list itself. Without JavaScript
 * nothing is shown: the "Updated" time beside it is still true.
 */
export function NextUpdate({ updatedAt, count }: { updatedAt: number; count: number }) {
  const router = useRouter();
  const [now, setNow] = useState<number | null>(null);
  const lastReload = useRef(0);
  const due = nextRefreshAt(updatedAt, count);

  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (now === null || due === null || now < due) return;
    if (now - lastReload.current < RELOAD_EVERY_MS) return;
    lastReload.current = now;
    router.refresh();
  }, [now, due, router]);

  if (now === null || due === null) return null;
  // The clock sits where the sentence has its {time} slot.
  const [before = "", after = ""] = t.nextUpdateIn.text.split("{time}");
  return (
    <span data-testid="board-next-update" data-next-update-at={due}>
      {now >= due ? (
        t.nextUpdateDue.text
      ) : (
        <>
          {before}
          <span className="font-mono font-medium text-foreground tabular-nums" role="timer">
            {countdownText(due - now)}
          </span>
          {after}.
        </>
      )}
    </span>
  );
}
