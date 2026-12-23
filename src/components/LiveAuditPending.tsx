"use client";

import { useRouter } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";
import { AUDIT_UI } from "@/content/audit";

/**
 * When the page asks for the live audit again, in seconds after it loaded.
 * The first is early: the report may already be in the cache, known to
 * another server process than the one that answered. A new audit takes
 * about half a minute, 45 seconds at most.
 */
export const PENDING_RELOAD_AT_SECONDS = [3, 15, 30, 50, 75] as const;

/**
 * Under the notice of a saved copy shown while the live audit runs
 * (ADR 0040): asks the server again a few times, so the live report
 * replaces the copy without the visitor doing anything. Each ask joins the
 * audit that is already running; it never starts another.
 *
 * Without JavaScript this renders nothing, and the link beside it does the
 * same by hand.
 */
export function LiveAuditPending() {
  const router = useRouter();
  // False on the server and until the page is running in the browser.
  const active = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  useEffect(() => {
    const timers = PENDING_RELOAD_AT_SECONDS.map((seconds) =>
      setTimeout(() => router.refresh(), seconds * 1000),
    );
    return () => timers.forEach(clearTimeout);
  }, [router]);
  return active ? <span data-testid="pending-auto">{AUDIT_UI.pendingAuto.text} </span> : null;
}
