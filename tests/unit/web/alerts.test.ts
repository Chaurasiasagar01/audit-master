import { describe, expect, it } from "vitest";
import { createFaultReporter, parseSentryDsn, sentryEnvelope } from "@/lib/alerts";

const DSN = "https://abc123@o42.ingest.sentry.io/4507";
const NOW = new Date("2026-12-22T10:00:00.000Z");
const LINE = {
  event: "request_error",
  message: "boom",
  digest: "d1",
  stack: "Error: boom\n    at x",
  method: "GET",
  path: "/a/0xabc",
  routePath: "/a/[address]",
  routeType: "render",
  renderSource: null,
  revalidateReason: null,
};

describe("the Sentry DSN (ADR 0039)", () => {
  it("gives the envelope address and the key", () => {
    expect(parseSentryDsn(DSN)).toEqual({
      url: "https://o42.ingest.sentry.io/api/4507/envelope/",
      key: "abc123",
      dsn: DSN,
    });
  });

  it("is nothing when unset, empty or not a DSN", () => {
    for (const value of [
      undefined,
      "",
      "  ",
      "not a url",
      "http://abc@o42.ingest.sentry.io/4507",
      "https://o42.ingest.sentry.io/4507",
      "https://abc@o42.ingest.sentry.io/project",
    ]) {
      expect(parseSentryDsn(value)).toBeNull();
    }
  });
});

describe("a fault as a Sentry envelope", () => {
  const target = parseSentryDsn(DSN)!;
  const envelope = sentryEnvelope(target, LINE, {
    eventId: "e".repeat(32),
    now: NOW,
    environment: "production",
    release: "abc",
  });
  const [header, item, payload] = envelope.split("\n").map((line) => JSON.parse(line));

  it("is three JSON lines: the header, the item and the event", () => {
    expect(envelope.split("\n")).toHaveLength(3);
    expect(header).toEqual({ event_id: "e".repeat(32), sent_at: NOW.toISOString(), dsn: DSN });
    expect(item).toEqual({ type: "event" });
  });

  it("groups by where it happened and what it said, not by the stack", () => {
    expect(payload.fingerprint).toEqual(["request_error", "/a/[address]", "boom"]);
    expect(payload.exception).toEqual({ values: [{ type: "request_error", value: "boom" }] });
    expect(payload.transaction).toBe("/a/[address]");
    expect(payload.level).toBe("error");
    expect(payload.environment).toBe("production");
    expect(payload.release).toBe("abc");
    expect(payload.timestamp).toBe(NOW.getTime() / 1000);
  });

  it("carries the line, and nothing about the visitor", () => {
    expect(payload.tags).toEqual({
      event: "request_error",
      routePath: "/a/[address]",
      routeType: "render",
      method: "GET",
      digest: "d1",
    });
    expect(payload.extra.stack).toBe(LINE.stack);
    expect(payload.extra.path).toBe("/a/0xabc");
    expect(payload).not.toHaveProperty("user");
    expect(payload).not.toHaveProperty("request");
  });

  it("files a browser's fault under the page it was on", () => {
    const browser = JSON.parse(
      sentryEnvelope(
        target,
        { event: "client_error", source: "boundary", message: "x", stack: null, path: "/method" },
        { eventId: "f".repeat(32), now: NOW, environment: "preview", release: null },
      ).split("\n")[2]!,
    );
    expect(browser.platform).toBe("javascript");
    expect(browser.fingerprint).toEqual(["client_error", "/method", "x"]);
    expect(browser.tags.source).toBe("boundary");
    expect(browser).not.toHaveProperty("release");
  });
});

describe("reporting a fault", () => {
  const calls: Array<{ url: string; init: RequestInit }> = [];
  const fetchOk = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return new Response(null, { status: 200 });
  }) as unknown as typeof fetch;

  it("without a DSN writes the log line and sends nothing", async () => {
    const logged: string[] = [];
    let sent = 0;
    const report = createFaultReporter({
      log: (line) => logged.push(line),
      fetchImpl: (async () => {
        sent += 1;
        return new Response(null);
      }) as unknown as typeof fetch,
    });
    await report(LINE);
    expect(logged).toEqual([JSON.stringify(LINE)]);
    expect(sent).toBe(0);
  });

  it("with a DSN writes the same line and posts the envelope with the key", async () => {
    const logged: string[] = [];
    const report = createFaultReporter({
      dsn: DSN,
      log: (line) => logged.push(line),
      fetchImpl: fetchOk,
      now: () => NOW,
      eventId: () => "a".repeat(32),
      environment: "production",
    });
    await report(LINE);
    expect(logged).toEqual([JSON.stringify(LINE)]);
    expect(calls).toHaveLength(1);
    expect(calls[0]!.url).toBe("https://o42.ingest.sentry.io/api/4507/envelope/");
    expect(calls[0]!.init.method).toBe("POST");
    const headers = calls[0]!.init.headers as Record<string, string>;
    expect(headers["Content-Type"]).toBe("application/x-sentry-envelope");
    expect(headers["X-Sentry-Auth"]).toContain("sentry_key=abc123");
    expect(String(calls[0]!.init.body).split("\n")).toHaveLength(3);
  });

  it("never rejects: a refusal or a network failure is one more log line", async () => {
    const logged: string[] = [];
    const refused = createFaultReporter({
      dsn: DSN,
      log: (line) => logged.push(line),
      fetchImpl: (async () => new Response(null, { status: 429 })) as unknown as typeof fetch,
    });
    await expect(refused(LINE)).resolves.toBeUndefined();
    const failing = createFaultReporter({
      dsn: DSN,
      log: (line) => logged.push(line),
      fetchImpl: (async () => {
        throw new TypeError("fetch failed");
      }) as unknown as typeof fetch,
    });
    await expect(failing(LINE)).resolves.toBeUndefined();
    expect(logged.filter((line) => line.includes("alert_not_sent"))).toEqual([
      JSON.stringify({ event: "alert_not_sent", status: 429 }),
      JSON.stringify({ event: "alert_not_sent", reason: "TypeError" }),
    ]);
  });
});
