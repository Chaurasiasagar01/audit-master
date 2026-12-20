"use client";

import { useEffect, useState } from "react";
import { LEADERBOARD_UI } from "@/content/leaderboard";
import { fill, formatDateTime } from "@/lib/format";

const t = LEADERBOARD_UI;

/** "Updated 12 minutes ago", from the age of the board in whole minutes. */
export function updatedAgoText(ageMs: number): string {
  const minutes = Math.max(0, Math.floor(ageMs / 60_000));
  if (minutes < 1) return t.updatedNow.text;
  if (minutes === 1) return t.updatedMinute.text;
  if (minutes < 60) return fill(t.updatedMinutes.text, { n: String(minutes) });
  const hours = Math.floor(minutes / 60);
  if (hours === 1) return t.updatedHour.text;
  if (hours < 48) return fill(t.updatedHours.text, { n: String(hours) });
  return fill(t.updatedDays.text, { n: String(Math.floor(hours / 24)) });
}

/**
 * When the leaderboard was last computed (ADR 0025). The page is static, so
 * the HTML carries the time itself; once the page is interactive it reads
 * "Updated X minutes ago" and keeps counting. Without JavaScript the time
 * stays, which is still true.
 */
export function UpdatedAgo({ updatedAt }: { updatedAt: number }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const timer = setInterval(tick, 60_000);
    return () => clearInterval(timer);
  }, []);
  const absolute = formatDateTime(updatedAt);
  return (
    <time
      dateTime={new Date(updatedAt).toISOString()}
      title={absolute}
      data-testid="board-updated"
      data-updated-at={updatedAt}
    >
      {now === null ? fill(t.updatedAt.text, { time: absolute }) : updatedAgoText(now - updatedAt)}
    </time>
  );
}
