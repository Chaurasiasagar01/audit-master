import { describe, expect, it } from "vitest";
import {
  createVisitorLimiter,
  createWarmAddresses,
  UNKNOWN_VISITOR,
  VISITOR_AUDIT_REFILL_SECONDS,
  VISITOR_AUDITS_BURST,
  visitorKey,
} from "@/lib/visitorLimit";

function setup(options: { burst?: number; refillSeconds?: number; maxVisitors?: number } = {}) {
  let time = 1_000_000;
  const limiter = createVisitorLimiter({ ...options, now: () => time });
  return { limiter, advance: (ms: number) => (time += ms) };
}

describe("createVisitorLimiter (ADR 0028)", () => {
  it("allows 5 new audits at once and one more a minute, by default", () => {
    expect(VISITOR_AUDITS_BURST).toBe(5);
    expect(VISITOR_AUDIT_REFILL_SECONDS).toBe(60);
    const { limiter, advance } = setup();
    for (let i = 0; i < 5; i += 1) {
      expect(limiter.waitMs("a")).toBe(0);
      limiter.charge("a");
    }
    expect(limiter.waitMs("a")).toBe(60_000);
    advance(59_999);
    expect(limiter.waitMs("a")).toBe(1);
    advance(1);
    expect(limiter.waitMs("a")).toBe(0);
    limiter.charge("a");
    expect(limiter.waitMs("a")).toBe(60_000);
  });

  it("asking takes nothing", () => {
    const { limiter } = setup({ burst: 1 });
    for (let i = 0; i < 10; i += 1) expect(limiter.waitMs("a")).toBe(0);
    expect(limiter.size()).toBe(0);
  });

  it("never holds more than the burst, however long a visitor stays away", () => {
    const { limiter, advance } = setup({ burst: 2, refillSeconds: 10 });
    limiter.charge("a");
    advance(3_600_000);
    limiter.charge("a");
    limiter.charge("a");
    expect(limiter.waitMs("a")).toBe(10_000);
  });

  it("an audit that ran with none left is owed, and delays the next", () => {
    const { limiter, advance } = setup({ burst: 1, refillSeconds: 10 });
    limiter.charge("a");
    limiter.charge("a");
    expect(limiter.waitMs("a")).toBe(20_000);
    advance(20_000);
    expect(limiter.waitMs("a")).toBe(0);
  });

  it("keeps visitors apart", () => {
    const { limiter } = setup({ burst: 1 });
    limiter.charge("a");
    expect(limiter.waitMs("a")).toBeGreaterThan(0);
    expect(limiter.waitMs("b")).toBe(0);
  });

  it("forgets visitors whose allowance is full again before it forgets anyone else", () => {
    const { limiter, advance } = setup({ burst: 1, refillSeconds: 10, maxVisitors: 3 });
    limiter.charge("old");
    advance(10_000);
    limiter.charge("b");
    limiter.charge("c");
    expect(limiter.size()).toBe(3);
    limiter.charge("d");
    expect(limiter.size()).toBe(3);
    // "b" and "c" are still spent; "old" was dropped, which changes nothing for it.
    expect(limiter.waitMs("b")).toBeGreaterThan(0);
    expect(limiter.waitMs("c")).toBeGreaterThan(0);
  });

  it("stays within its size when every visitor is still spent", () => {
    const { limiter } = setup({ burst: 1, maxVisitors: 3 });
    for (let i = 0; i < 50; i += 1) limiter.charge(`v${i}`);
    expect(limiter.size()).toBeLessThanOrEqual(3);
    // The newest are the ones kept.
    expect(limiter.waitMs("v49")).toBeGreaterThan(0);
  });
});

describe("createWarmAddresses (ADR 0028)", () => {
  it("knows an address until its answer is no longer kept", () => {
    let time = 0;
    const warm = createWarmAddresses({ now: () => time });
    expect(warm.has("0xa")).toBe(false);
    warm.mark("0xa", 600);
    time = 599_999;
    expect(warm.has("0xa")).toBe(true);
    time = 600_000;
    expect(warm.has("0xa")).toBe(false);
  });

  it("a shorter mark never cuts a longer one short", () => {
    let time = 0;
    const warm = createWarmAddresses({ now: () => time });
    warm.mark("0xa", 600);
    warm.mark("0xa", 60);
    time = 300_000;
    expect(warm.has("0xa")).toBe(true);
  });

  it("stays within its size, dropping what has expired first", () => {
    let time = 0;
    const warm = createWarmAddresses({ max: 3, now: () => time });
    warm.mark("expired", 1);
    time = 2_000;
    warm.mark("b", 600);
    warm.mark("c", 600);
    warm.mark("d", 600);
    expect(warm.size()).toBe(3);
    expect(warm.has("b")).toBe(true);
    for (let i = 0; i < 20; i += 1) warm.mark(`x${i}`, 600);
    expect(warm.size()).toBeLessThanOrEqual(3);
    expect(warm.has("x19")).toBe(true);
  });
});

describe("visitorKey (ADR 0028)", () => {
  const from = (values: Record<string, string>) => (name: string) => values[name] ?? null;

  it("reads x-real-ip, then the first entry of x-forwarded-for", () => {
    expect(visitorKey(from({ "x-real-ip": "203.0.113.7" }))).toBe("203.0.113.7");
    expect(visitorKey(from({ "x-forwarded-for": "198.51.100.4, 10.0.0.1" }))).toBe("198.51.100.4");
    expect(
      visitorKey(from({ "x-real-ip": "203.0.113.7", "x-forwarded-for": "198.51.100.4" })),
    ).toBe("203.0.113.7");
  });

  it("counts an IPv6 address by its /64, however it is written", () => {
    const expected = "2001:db8:0:1::/64";
    expect(visitorKey(from({ "x-real-ip": "2001:db8:0:1::1" }))).toBe(expected);
    expect(visitorKey(from({ "x-real-ip": "2001:0DB8:0000:0001:ffff:ffff:ffff:ffff" }))).toBe(
      expected,
    );
    expect(visitorKey(from({ "x-real-ip": "2001:db8:0:2::1" }))).not.toBe(expected);
    expect(visitorKey(from({ "x-real-ip": "::1" }))).toBe("0:0:0:0::/64");
  });

  it("reads an IPv4 address carried inside an IPv6 one", () => {
    expect(visitorKey(from({ "x-real-ip": "::ffff:203.0.113.7" }))).toBe("203.0.113.7");
  });

  it("treats a missing or unreadable address as one shared visitor", () => {
    expect(visitorKey(from({}))).toBe(UNKNOWN_VISITOR);
    expect(visitorKey(from({ "x-real-ip": " " }))).toBe(UNKNOWN_VISITOR);
    expect(visitorKey(from({ "x-real-ip": "not an address" }))).toBe(UNKNOWN_VISITOR);
    expect(visitorKey(from({ "x-real-ip": "1:2:3" }))).toBe(UNKNOWN_VISITOR);
    expect(visitorKey(from({ "x-real-ip": "1::2::3" }))).toBe(UNKNOWN_VISITOR);
  });
});
