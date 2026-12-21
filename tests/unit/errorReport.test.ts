import { describe, expect, it } from "vitest";
import {
  createReportLimiter,
  describeError,
  parseClientErrorReport,
  REPORT_MESSAGE_MAX,
  REPORT_STACK_MAX,
  requestErrorLine,
} from "@/lib/errorReport";

const good = { source: "error", message: "boom", stack: "Error: boom\n at x", path: "/a/0xabc" };

describe("parseClientErrorReport (ADR 0029)", () => {
  it("accepts a report and keeps only its own fields", () => {
    expect(parseClientErrorReport({ ...good, digest: "123", ip: "203.0.113.7" })).toEqual({
      ...good,
      digest: "123",
    });
    expect(parseClientErrorReport({ source: "boundary", message: "x", path: "/" })).toEqual({
      source: "boundary",
      message: "x",
      stack: null,
      path: "/",
      digest: null,
    });
  });

  it("drops the query string and the fragment from the path", () => {
    expect(parseClientErrorReport({ ...good, path: "/search?address=0x1#top" })?.path).toBe(
      "/search",
    );
  });

  it("cuts long text to size", () => {
    const report = parseClientErrorReport({
      ...good,
      message: "m".repeat(5_000),
      stack: "s".repeat(50_000),
    })!;
    expect(report.message).toHaveLength(REPORT_MESSAGE_MAX + 1);
    expect(report.stack).toHaveLength(REPORT_STACK_MAX + 1);
  });

  it.each([
    null,
    "text",
    [],
    {},
    { ...good, source: "other" },
    { ...good, message: "" },
    { ...good, message: 5 },
    { ...good, path: "https://example.com/" },
    { ...good, path: undefined },
  ])("refuses %j", (body) => {
    expect(parseClientErrorReport(body)).toBeNull();
  });
});

describe("describeError", () => {
  it("reads an Error, with Next's digest when it has one", () => {
    const error = Object.assign(new Error("boom"), { digest: "abc" });
    const described = describeError(error);
    expect(described.message).toBe("boom");
    expect(described.digest).toBe("abc");
    expect(described.stack).toContain("boom");
  });

  it("makes something readable of anything else that was thrown", () => {
    expect(describeError("plain").message).toBe("plain");
    expect(describeError({ code: 7 }).message).toBe('{"code":7}');
    expect(describeError(undefined).message).toBe("undefined");
    const loop: Record<string, unknown> = {};
    loop.self = loop;
    expect(describeError(loop).message).toBe("[object Object]");
  });
});

describe("requestErrorLine", () => {
  it("names the fault and the route, and carries no query string or header", () => {
    const line = requestErrorLine(
      Object.assign(new Error("render failed"), { digest: "d1" }),
      { path: "/a/0xabc?utm=1", method: "GET" },
      { routePath: "/a/[address]", routeType: "render", renderSource: "react-server-components" },
    );
    expect(line).toMatchObject({
      event: "request_error",
      message: "render failed",
      digest: "d1",
      method: "GET",
      path: "/a/0xabc",
      routePath: "/a/[address]",
      routeType: "render",
      renderSource: "react-server-components",
      revalidateReason: null,
    });
    expect(Object.keys(line)).not.toContain("headers");
  });
});

describe("createReportLimiter", () => {
  it("lets through so many a minute and drops the rest", () => {
    let time = 0;
    const allow = createReportLimiter({ perMinute: 3, now: () => time });
    expect([allow(), allow(), allow(), allow()]).toEqual([true, true, true, false]);
    time = 59_999;
    expect(allow()).toBe(false);
    time = 60_000;
    expect(allow()).toBe(true);
  });
});
