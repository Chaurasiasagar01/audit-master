import { describe, expect, it } from "vitest";
import { backoffDelayMs, createClient, requestWeight } from "@/hyperliquid/client";
import { createWeightBudget } from "@/hyperliquid/budget";
import { AuditError } from "@/hyperliquid/errors";

function fakeFetch(responses: Array<Response | Error>) {
  const calls: Array<{ url: string; init: RequestInit }> = [];
  const impl = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    const next = responses.shift();
    if (next === undefined) throw new Error("fakeFetch ran out of responses");
    if (next instanceof Error) throw next;
    return next;
  }) as unknown as typeof fetch;
  return { impl, calls };
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

async function caught(promise: Promise<unknown>): Promise<AuditError> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof AuditError) return error;
    throw error;
  }
  throw new Error("expected the call to fail");
}

describe("client", () => {
  it("POSTs the request as JSON and returns the parsed body", async () => {
    const { impl, calls } = fakeFetch([json({ role: "user" })]);
    const client = createClient({ fetchImpl: impl });
    expect(await client.post({ type: "userRole", user: "0xabc" })).toEqual({ role: "user" });
    expect(calls[0]?.url).toBe("https://api.hyperliquid.xyz/info");
    expect(calls[0]?.init.method).toBe("POST");
    expect(calls[0]?.init.body).toBe('{"type":"userRole","user":"0xabc"}');
    expect(client.stats).toEqual({ requests: 1, retries: 0, weight: 60 });
  });

  it("retries a 429 with growing delays and then succeeds", async () => {
    const { impl } = fakeFetch([json(null, 429), json(null, 429), json([1])]);
    const sleeps: number[] = [];
    const client = createClient({
      fetchImpl: impl,
      sleep: async (ms) => void sleeps.push(ms),
      random: () => 0.5,
      backoffBaseMs: 100,
    });
    expect(await client.post({ type: "portfolio" })).toEqual([1]);
    expect(sleeps).toEqual([100, 200]);
    expect(client.stats).toEqual({ requests: 3, retries: 2, weight: 20 });
  });

  it("gives up with rate_limited after 4 attempts", async () => {
    const { impl, calls } = fakeFetch([
      json(null, 429),
      json(null, 429),
      json(null, 429),
      json(null, 429),
    ]);
    const sleeps: number[] = [];
    const client = createClient({
      fetchImpl: impl,
      sleep: async (ms) => void sleeps.push(ms),
      random: () => 0,
    });
    const error = await caught(client.post({ type: "portfolio" }));
    expect(error.code).toBe("rate_limited");
    expect(calls).toHaveLength(4);
    expect(sleeps).toHaveLength(3);
  });

  it("applies jitter between half and one and a half times the base delay", () => {
    expect(backoffDelayMs(1, 500, 0)).toBe(250);
    expect(backoffDelayMs(1, 500, 0.999)).toBe(750);
    expect(backoffDelayMs(3, 500, 0.5)).toBe(2000);
  });

  it("does not retry other HTTP errors", async () => {
    const { impl, calls } = fakeFetch([json("Failed to deserialize", 422)]);
    const error = await caught(createClient({ fetchImpl: impl }).post({ type: "portfolio" }));
    expect(error.code).toBe("upstream_error");
    expect(error.details).toMatchObject({
      status: 422,
      reason: "http_status",
      requestType: "portfolio",
    });
    expect(calls).toHaveLength(1);
  });

  it("reports a timeout as upstream_error", async () => {
    const timeout = Object.assign(new Error("timed out"), { name: "TimeoutError" });
    const { impl } = fakeFetch([timeout]);
    const error = await caught(createClient({ fetchImpl: impl }).post({ type: "portfolio" }));
    expect(error.code).toBe("upstream_error");
    expect(error.details.reason).toBe("timeout");
  });

  it("really aborts a request that outlives the timeout", async () => {
    const hanging = ((_url: string, init: RequestInit) =>
      new Promise((_resolve, reject) => {
        init.signal?.addEventListener("abort", () => reject(init.signal?.reason));
      })) as unknown as typeof fetch;
    const error = await caught(
      createClient({ fetchImpl: hanging, timeoutMs: 20 }).post({ type: "portfolio" }),
    );
    expect(error.details.reason).toBe("timeout");
  });

  it("reports a network failure as upstream_error", async () => {
    const network = await caught(
      createClient({ fetchImpl: fakeFetch([new TypeError("fetch failed")]).impl }).post({
        type: "x",
      }),
    );
    expect(network.details.reason).toContain("network");
  });

  const notJson = () => new Response("<html>", { status: 200 });

  it("asks again for a body that is not JSON, with growing delays, and then succeeds", async () => {
    const { impl, calls } = fakeFetch([notJson(), notJson(), json([1, 2])]);
    const sleeps: number[] = [];
    const client = createClient({
      fetchImpl: impl,
      sleep: async (ms) => void sleeps.push(ms),
      random: () => 0.5,
      backoffBaseMs: 100,
    });
    expect(await client.post({ type: "portfolio" })).toEqual([1, 2]);
    expect(calls).toHaveLength(3);
    expect(sleeps).toEqual([100, 200]);
    expect(client.stats).toEqual({ requests: 3, retries: 2, weight: 20 });
  });

  it("gives up on a body that is not JSON after 3 retries (ADR 0038)", async () => {
    const { impl, calls } = fakeFetch([notJson(), notJson(), notJson(), notJson(), json(1)]);
    const client = createClient({ fetchImpl: impl, sleep: async () => {} });
    const error = await caught(client.post({ type: "portfolio" }));
    expect(error.code).toBe("upstream_error");
    expect(error.details).toEqual({
      reason: "invalid_json",
      status: 200,
      requestType: "portfolio",
    });
    expect(calls).toHaveLength(4);
    expect(client.stats.retries).toBe(3);
  });

  it("counts the two kinds of retry apart", async () => {
    // Three 429s and three bodies that are not JSON: each is one short of its limit.
    const { impl, calls } = fakeFetch([
      json(null, 429),
      notJson(),
      json(null, 429),
      notJson(),
      json(null, 429),
      notJson(),
      json("ok"),
    ]);
    const client = createClient({ fetchImpl: impl, sleep: async () => {} });
    expect(await client.post({ type: "portfolio" })).toBe("ok");
    expect(calls).toHaveLength(7);
    expect(client.stats.retries).toBe(6);
  });

  it("stops asking again at the client's deadline", async () => {
    let clock = 0;
    const { impl, calls } = fakeFetch([notJson(), notJson(), notJson(), notJson()]);
    const client = createClient({
      fetchImpl: impl,
      now: () => clock,
      deadlineMs: 1_000,
      sleep: async (ms) => void (clock += ms),
      random: () => 0.5,
      backoffBaseMs: 800,
    });
    const error = await caught(client.post({ type: "portfolio" }));
    expect(error.details.reason).toBe("deadline");
    // 800 ms, then 1,600 ms: the third request would start after the deadline.
    expect(calls).toHaveLength(2);
  });

  it("spaces requests by minIntervalMs", async () => {
    const { impl } = fakeFetch([json(1), json(2)]);
    let clock = 1_000;
    const sleeps: number[] = [];
    const client = createClient({
      fetchImpl: impl,
      minIntervalMs: 300,
      now: () => clock,
      sleep: async (ms) => {
        sleeps.push(ms);
        clock += ms;
      },
    });
    await client.post({ type: "a" });
    clock += 100;
    await client.post({ type: "b" });
    expect(sleeps).toEqual([200]);
  });

  it("gives up with upstream_error once its deadline has passed, before asking again", async () => {
    const { impl, calls } = fakeFetch([json([1]), json([2])]);
    let clock = 0;
    const client = createClient({ fetchImpl: impl, now: () => clock, deadlineMs: 1_000 });
    clock = 999;
    expect(await client.post({ type: "a" })).toEqual([1]);
    clock = 1_000;
    const error = await caught(client.post({ type: "userFillsByTime" }));
    expect(error.code).toBe("upstream_error");
    expect(error.details).toEqual({ reason: "deadline", requestType: "userFillsByTime" });
    expect(calls).toHaveLength(1);
  });

  it("the deadline also ends a run of 429 retries", async () => {
    const { impl, calls } = fakeFetch([json(null, 429), json(null, 429), json([1])]);
    let clock = 0;
    const client = createClient({
      fetchImpl: impl,
      now: () => clock,
      deadlineMs: 1_000,
      sleep: async (ms) => {
        clock += ms + 1_000;
      },
    });
    const error = await caught(client.post({ type: "portfolio" }));
    expect(error.details.reason).toBe("deadline");
    expect(calls).toHaveLength(1);
  });

  it("has no deadline unless one is given", async () => {
    const { impl } = fakeFetch([json([1])]);
    let clock = 0;
    const client = createClient({ fetchImpl: impl, now: () => clock });
    clock = Number.MAX_SAFE_INTEGER;
    expect(await client.post({ type: "a" })).toEqual([1]);
  });
});

describe("pacing by rate-limit weight", () => {
  it("estimates weight as Hyperliquid documents it (spec 02)", () => {
    expect(requestWeight("userRole", 0)).toBe(60);
    expect(requestWeight("portfolio", 0)).toBe(20);
    expect(requestWeight("vaultDetails", 0)).toBe(20);
    // Paged types: extra per 20 items returned. A full page of fills is about six plain requests.
    expect(requestWeight("userFillsByTime", 2000)).toBe(120);
    expect(requestWeight("userFunding", 500)).toBe(45);
    expect(requestWeight("userNonFundingLedgerUpdates", 1)).toBe(21);
    // Candles: extra per 60 items.
    expect(requestWeight("candleSnapshot", 600)).toBe(30);
  });

  it("waits after each answer in proportion to its weight", async () => {
    const page = Array.from({ length: 2000 }, () => ({}));
    const { impl } = fakeFetch([json(page), json([]), json([])]);
    let clock = 0;
    const sleeps: number[] = [];
    const client = createClient({
      fetchImpl: impl,
      now: () => clock,
      sleep: async (ms) => {
        sleeps.push(ms);
        clock += ms;
      },
      weightPerMinute: 600,
    });
    await client.post({ type: "userFillsByTime", user: "0xabc", startTime: 0 });
    expect(sleeps).toEqual([]);
    // 120 weight at 600 a minute: 12 seconds before the next request.
    await client.post({ type: "userFillsByTime", user: "0xabc", startTime: 1 });
    expect(sleeps).toEqual([12_000]);
    // An empty page weighs 20: 2 seconds.
    await client.post({ type: "userFillsByTime", user: "0xabc", startTime: 2 });
    expect(sleeps).toEqual([12_000, 2_000]);
    expect(client.stats.weight).toBe(160);
  });

  it("does not pace by weight unless asked to", async () => {
    const { impl } = fakeFetch([json([1]), json([1])]);
    const sleeps: number[] = [];
    const client = createClient({ fetchImpl: impl, sleep: async (ms) => void sleeps.push(ms) });
    await client.post({ type: "portfolio" });
    await client.post({ type: "portfolio" });
    expect(sleeps).toEqual([]);
  });

  describe("with a shared weight budget (ADR 0027)", () => {
    function setup(responses: Array<Response | Error>, deadlineMs?: number) {
      const { impl, calls } = fakeFetch(responses);
      let clock = 5_000_000;
      const sleeps: number[] = [];
      const budget = createWeightBudget({ perMinute: 1200, now: () => clock });
      const make = () =>
        createClient({
          fetchImpl: impl,
          now: () => clock,
          sleep: async (ms) => {
            sleeps.push(ms);
            clock += ms;
          },
          random: () => 0.5,
          budget,
          ...(deadlineMs === undefined ? {} : { deadlineMs }),
        });
      return { make, budget, calls, sleeps };
    }

    it("takes a request's weight from the budget, and the rest once the answer is in", async () => {
      const { make, budget } = setup([json({ role: "user" }), json(new Array(2000).fill(0))]);
      const client = make();
      await client.post({ type: "userRole", user: "0xabc" });
      expect(budget.available()).toBe(1140);
      await client.post({ type: "userFillsByTime", user: "0xabc", startTime: 0 });
      expect(budget.available()).toBe(1020);
    });

    it("is one allowance for every client that shares it", async () => {
      const { make, budget, sleeps } = setup([json([]), json([]), json([])]);
      budget.charge(1190);
      await make().post({ type: "portfolio" });
      // The first client left −10; the second waits for that and its own 20.
      await make().post({ type: "portfolio" });
      expect(sleeps).toEqual([500, 1_000]);
    });

    it("waits for the allowance when the wait fits inside the deadline", async () => {
      const { make, budget, sleeps, calls } = setup([json([])], 45_000);
      budget.charge(1200 + 400);
      await make().post({ type: "portfolio" });
      expect(sleeps).toEqual([21_000]);
      expect(calls).toHaveLength(1);
    });

    it("fails at once with rate_limited, and does not call Hyperliquid, when the wait would pass the deadline", async () => {
      const { make, budget, sleeps, calls } = setup([json([])], 45_000);
      budget.charge(1200 + 900);
      const client = make();
      const error = await caught(client.post({ type: "portfolio" }));
      expect(error.code).toBe("rate_limited");
      expect(error.details).toEqual({ reason: "budget", requestType: "portfolio" });
      expect(calls).toHaveLength(0);
      expect(sleeps).toEqual([]);
      expect(client.stats.requests).toBe(0);
      // Nothing was taken for the request that was not sent.
      expect(budget.available()).toBe(-900);
    });

    it("drains the budget when Hyperliquid answers 429, so other clients slow down too", async () => {
      const { make, budget, sleeps } = setup([json({}, 429), json([])]);
      await make().post({ type: "portfolio" });
      // Drained to 0 after the 429; the backoff (500 ms) returns 10, and the retry needs 20.
      expect(sleeps).toEqual([500, 500]);
      expect(budget.available()).toBe(0);
    });
  });
});
