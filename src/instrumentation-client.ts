import { reportClientError } from "@/lib/reportClientError";

/**
 * Runs in the browser before the app starts (ADR 0029): faults nothing
 * caught are reported to the server's log. Faults a React error boundary
 * caught are reported by the boundary (src/app/error.tsx).
 */
window.addEventListener("error", (event) => {
  reportClientError("error", event.error ?? event.message);
});
window.addEventListener("unhandledrejection", (event) => {
  reportClientError("unhandledrejection", event.reason);
});
