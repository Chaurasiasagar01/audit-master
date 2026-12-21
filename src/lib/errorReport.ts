/**
 * Error monitoring without a third party (ADR 0029): a fault is one
 * structured line in the server log, where the audits' own lines already are.
 *
 * This file shapes those lines. No I/O, so the rules can be tested alone.
 * Nothing here records who the visitor is: no IP address and no cookies.
 */

export const REPORT_MESSAGE_MAX = 500;
export const REPORT_STACK_MAX = 4_000;
export const REPORT_PATH_MAX = 300;
/** The largest body the browser's report may have. */
export const REPORT_BODY_MAX_BYTES = 8_000;
/** [Proposed] Browser reports written to the log each minute by one server process. The rest are dropped. */
export const CLIENT_REPORTS_PER_MINUTE = 60;

/** Where in the browser the fault was caught. */
export const CLIENT_ERROR_SOURCES = ["error", "unhandledrejection", "boundary"] as const;
export type ClientErrorSource = (typeof CLIENT_ERROR_SOURCES)[number];

export type ClientErrorReport = {
  source: ClientErrorSource;
  message: string;
  stack: string | null;
  /** The page's path, without its query string. Addresses are public data. */
  path: string;
  /** Next's digest, which ties a browser report to the server's line for the same fault. */
  digest: string | null;
};

const cut = (value: string, max: number): string =>
  value.length > max ? `${value.slice(0, max)}…` : value;

const text = (value: unknown, max: number): string | null =>
  typeof value === "string" && value !== "" ? cut(value, max) : null;

/** A browser's report, checked and cut to size, or null when it is not one. */
export function parseClientErrorReport(body: unknown): ClientErrorReport | null {
  if (typeof body !== "object" || body === null) return null;
  const { source, message, stack, path, digest } = body as Record<string, unknown>;
  if (!CLIENT_ERROR_SOURCES.includes(source as ClientErrorSource)) return null;
  const messageText = text(message, REPORT_MESSAGE_MAX);
  const pathText = text(path, REPORT_PATH_MAX);
  if (messageText === null || pathText === null || !pathText.startsWith("/")) return null;
  return {
    source: source as ClientErrorSource,
    message: messageText,
    stack: text(stack, REPORT_STACK_MAX),
    path: pathText.split(/[?#]/)[0]!,
    digest: text(digest, 100),
  };
}

/** What the browser sends for a caught value, whatever was thrown. */
export function describeError(value: unknown): {
  message: string;
  stack: string | null;
  digest: string | null;
} {
  if (value instanceof Error) {
    const digest = (value as { digest?: unknown }).digest;
    return {
      message: cut(value.message || value.name, REPORT_MESSAGE_MAX),
      stack: value.stack ? cut(value.stack, REPORT_STACK_MAX) : null,
      digest: typeof digest === "string" ? digest : null,
    };
  }
  let message: string;
  try {
    message = typeof value === "string" ? value : (JSON.stringify(value) ?? String(value));
  } catch {
    message = String(value);
  }
  return { message: cut(message || "unknown", REPORT_MESSAGE_MAX), stack: null, digest: null };
}

/** The server log line for a fault while answering a request (`onRequestError`). */
export function requestErrorLine(
  error: unknown,
  request: { path: string; method: string },
  context: {
    routePath: string;
    routeType: string;
    renderSource?: string | undefined;
    revalidateReason?: string | undefined;
  },
): Record<string, unknown> {
  const { message, stack, digest } = describeError(error);
  return {
    event: "request_error",
    message,
    digest,
    stack,
    method: request.method,
    path: cut(request.path.split(/[?#]/)[0]!, REPORT_PATH_MAX),
    routePath: context.routePath,
    routeType: context.routeType,
    renderSource: context.renderSource ?? null,
    revalidateReason: context.revalidateReason ?? null,
  };
}

/** At most `perMinute` in each minute; the rest are refused. */
export function createReportLimiter(
  options: { perMinute?: number; now?: () => number } = {},
): () => boolean {
  const perMinute = options.perMinute ?? CLIENT_REPORTS_PER_MINUTE;
  const now = options.now ?? (() => performance.now());
  let windowStart = now();
  let count = 0;
  return () => {
    const time = now();
    if (time - windowStart >= 60_000) {
      windowStart = time;
      count = 0;
    }
    count += 1;
    return count <= perMinute;
  };
}
