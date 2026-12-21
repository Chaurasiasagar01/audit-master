import { type ClientErrorSource, describeError } from "./errorReport";

/** Where the browser sends its reports (src/app/api/client-error/route.ts). */
export const CLIENT_ERROR_ENDPOINT = "/api/client-error";
/** One page load reports at most this many faults: a loop must not become a flood. */
const REPORTS_PER_PAGE_MAX = 5;

const sent = new Set<string>();

/**
 * Tells the server about a fault in the browser (ADR 0029). Never throws
 * and never waits: monitoring must not be what breaks the page.
 */
export function reportClientError(source: ClientErrorSource, error: unknown): void {
  try {
    const described = describeError(error);
    const key = `${source}:${described.message}`;
    if (sent.has(key) || sent.size >= REPORTS_PER_PAGE_MAX) return;
    sent.add(key);
    const body = JSON.stringify({ source, ...described, path: window.location.pathname });
    const blob = new Blob([body], { type: "application/json" });
    if (!navigator.sendBeacon?.(CLIENT_ERROR_ENDPOINT, blob)) {
      void fetch(CLIENT_ERROR_ENDPOINT, {
        method: "POST",
        body,
        headers: { "Content-Type": "application/json" },
        keepalive: true,
      }).catch(() => {});
    }
  } catch {
    // Nothing to do: there is nowhere left to report it.
  }
}
