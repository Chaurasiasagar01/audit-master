/**
 * Alerts on faults (ADR 0039). Every fault is still one structured line in
 * the server log (ADR 0029). When SENTRY_DSN is set, the same line is also
 * sent to Sentry, which groups faults and sends the alert.
 *
 * Sent from the server only, over Sentry's envelope endpoint, with no SDK:
 * the browser's faults already arrive at /api/client-error, so the content
 * security policy stays "this origin only" and the pages carry no extra
 * script. Nothing here identifies a visitor: a line has no IP address and no
 * cookie, and neither does what is sent.
 *
 * A fault in reporting a fault is swallowed: it must never fail a request.
 */

export const SENTRY_DSN_ENV = "SENTRY_DSN";
/** The longest a request waits for Sentry to take a fault. */
export const ALERT_TIMEOUT_MS = 2_000;
const CLIENT = "agent-audit/1";

export type SentryTarget = { url: string; key: string; dsn: string };

/** Where a DSN says to send, or null when it is not one. */
export function parseSentryDsn(dsn: string | undefined): SentryTarget | null {
  if (dsn === undefined || dsn.trim() === "") return null;
  const parsed = URL.parse(dsn.trim());
  if (parsed === null || parsed.protocol !== "https:" || parsed.username === "") return null;
  const project = parsed.pathname.replace(/^\/+|\/+$/g, "");
  if (!/^\d+$/.test(project)) return null;
  return {
    url: `https://${parsed.host}/api/${project}/envelope/`,
    key: parsed.username,
    dsn: `https://${parsed.username}@${parsed.host}/${project}`,
  };
}

const string = (value: unknown): string | null =>
  typeof value === "string" && value !== "" ? value : null;

/**
 * A fault line as a Sentry envelope: a header line, an item header and the
 * event, one JSON document a line. Faults group by where they happened and
 * what they said, since a stack from built files differs with every build.
 */
export function sentryEnvelope(
  target: SentryTarget,
  line: Record<string, unknown>,
  options: { eventId: string; now: Date; environment: string; release: string | null },
): string {
  const event = string(line.event) ?? "fault";
  const message = string(line.message) ?? "unknown";
  const where = string(line.routePath) ?? string(line.path) ?? "unknown";
  const tags: Record<string, string> = { event };
  for (const key of ["routePath", "routeType", "source", "method", "digest"]) {
    const value = string(line[key]);
    if (value !== null) tags[key] = value;
  }
  const { stack, ...rest } = line;
  const payload = {
    event_id: options.eventId,
    timestamp: options.now.getTime() / 1000,
    platform: event === "client_error" ? "javascript" : "node",
    level: "error",
    logger: event,
    environment: options.environment,
    ...(options.release === null ? {} : { release: options.release }),
    transaction: where,
    fingerprint: [event, where, message],
    exception: { values: [{ type: event, value: message }] },
    tags,
    extra: { ...rest, stack: string(stack) },
  };
  return [
    JSON.stringify({
      event_id: options.eventId,
      sent_at: options.now.toISOString(),
      dsn: target.dsn,
    }),
    JSON.stringify({ type: "event" }),
    JSON.stringify(payload),
  ].join("\n");
}

export type FaultReporterOptions = {
  dsn?: string | undefined;
  fetchImpl?: typeof fetch;
  log?: (line: string) => void;
  now?: () => Date;
  eventId?: () => string;
  environment?: string;
  release?: string | null;
  timeoutMs?: number;
};

/**
 * Writes a fault to the server log and, with a DSN, sends it to Sentry.
 * Resolves when both are done, and never rejects.
 */
export function createFaultReporter(
  options: FaultReporterOptions = {},
): (line: Record<string, unknown>) => Promise<void> {
  const log = options.log ?? ((line: string) => console.error(line));
  const target = parseSentryDsn(options.dsn);
  const fetchImpl = options.fetchImpl ?? fetch;
  return async (line) => {
    log(JSON.stringify(line));
    if (target === null) return;
    try {
      const body = sentryEnvelope(target, line, {
        eventId: (options.eventId ?? (() => crypto.randomUUID().replaceAll("-", "")))(),
        now: (options.now ?? (() => new Date()))(),
        environment: options.environment ?? "development",
        release: options.release ?? null,
      });
      const response = await fetchImpl(target.url, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-sentry-envelope",
          "X-Sentry-Auth": `Sentry sentry_version=7, sentry_client=${CLIENT}, sentry_key=${target.key}`,
        },
        body,
        signal: AbortSignal.timeout(options.timeoutMs ?? ALERT_TIMEOUT_MS),
      });
      if (!response.ok) {
        log(JSON.stringify({ event: "alert_not_sent", status: response.status }));
      }
    } catch (error) {
      log(
        JSON.stringify({
          event: "alert_not_sent",
          reason: error instanceof Error ? error.name : "unknown",
        }),
      );
    }
  };
}

/** The site's reporter: the log always, Sentry when SENTRY_DSN is set. */
export const reportFault = createFaultReporter({
  dsn: process.env.SENTRY_DSN,
  environment: process.env.VERCEL_ENV ?? process.env.NODE_ENV ?? "development",
  release: process.env.VERCEL_GIT_COMMIT_SHA ?? null,
});
