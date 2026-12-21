import { describe, expect, it } from "vitest";
import {
  FILLS_PAGE_SIZE,
  LEDGER_MAX_PAGES,
  LEDGER_PAGE_SIZE,
  LEDGER_TAIL_MAX_PAGES,
  LEDGER_TAIL_WINDOW_MS,
  LIVE_FILLS_MAX_PAGES as FILLS_MAX_PAGES,
} from "@/engine/constants";
import { isAddress, normalizeAddress } from "@/hyperliquid/address";
import { cacheKey, diskCache, memoryCache } from "@/hyperliquid/cache";
import type { InfoClient, InfoRequest } from "@/hyperliquid/client";
import { AuditError } from "@/hyperliquid/errors";
import {
  candleEndTime,
  fetchFills,
  fetchInputs,
  fetchLedger,
  resolveSubject,
} from "@/hyperliquid/fetchInputs";
import {
  fixture,
  loadFixtureInputs,
  manifest,
  offlineClient,
  RESPONSES_DIR,
} from "../fixtures/replay";

async function caught(promise: Promise<unknown>): Promise<AuditError> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof AuditError) return error;
    throw error;
  }
  throw new Error("expected the call to fail");
}

/** A scripted client: answers by request type, records what was asked. */
function scriptedClient(answer: (body: InfoRequest) => unknown) {
  const requests: InfoRequest[] = [];
  const client: InfoClient = {
    post: async (body) => {
      requests.push(body);
      return answer(body);
    },
    stats: { requests: 0, retries: 0, weight: 0 },
  };
  return { client, requests };
}

const MASTER = "0x85ecf584f25db6f146718b86d493e33c5af72052";

describe("addresses", () => {
  it("accepts 0x plus 40 hex characters and lower-cases them", () => {
    expect(normalizeAddress(" 0xDFC24B077BC1425AD1DEA75BCB6F8158E10DF303 ")).toBe(
      "0xdfc24b077bc1425ad1dea75bcb6f8158e10df303",
    );
  });

  it.each([
    "",
    "0x123",
    "dfc24b077bc1425ad1dea75bcb6f8158e10df303",
    `0x${"g".repeat(40)}`,
    `0x${"a".repeat(41)}`,
  ])("rejects %j", async (input) => {
    expect(isAddress(input)).toBe(false);
    const error = await caught(fetchInputs(input, memoryCache(), { client: offlineClient }));
    expect(error.code).toBe("invalid_address");
  });
});

describe("resolveSubject (ADR 0012)", () => {
  it("audits a vault as a vault and anything else that exists as an account", () => {
    expect(resolveSubject({ role: "vault" })).toEqual({ kind: "vault" });
    expect(resolveSubject({ role: "user" })).toEqual({ kind: "account" });
    expect(resolveSubject({ role: "subAccount", data: { master: MASTER } })).toEqual({
      kind: "account",
    });
    expect(resolveSubject({ role: "somethingNew" })).toEqual({ kind: "account" });
  });

  it("stops on an agent wallet and names the master", () => {
    expect(() =>
      resolveSubject({ role: "agent", data: { user: MASTER.toUpperCase().replace("0X", "0x") } }),
    ).toThrowError(expect.objectContaining({ code: "agent_wallet", details: { master: MASTER } }));
    expect(() => resolveSubject({ role: "agent" })).toThrowError(
      expect.objectContaining({ code: "agent_wallet", details: {} }),
    );
  });

  it("stops on a never-used address", () => {
    expect(() => resolveSubject({ role: "missing" })).toThrowError(
      expect.objectContaining({ code: "no_history" }),
    );
  });
});

describe("fetchInputs on recorded fixtures (no network)", () => {
  const audited = manifest.accounts.filter((a) => a.expect === "account" || a.expect === "vault");

  it("has at least five audited accounts, one of them a vault", () => {
    expect(audited.length).toBeGreaterThanOrEqual(5);
    expect(audited.some((a) => a.expect === "vault")).toBe(true);
  });

  it.each(audited.map((a) => [a.label, a] as const))(
    "%s rebuilds from its recordings",
    async (label, account) => {
      const inputs = await loadFixtureInputs(label);
      expect(inputs.address).toBe(account.address);
      expect(inputs.kind).toBe(account.expect);
      expect(inputs.fills).toHaveLength(account.fills ?? -1);
      expect(inputs.funding).toHaveLength(account.funding ?? -1);
      expect(inputs.fillsComplete).toBe(true);

      const names = inputs.portfolio.map(([name]) => name);
      // Only the stitched windows are kept; the perp windows are dropped (ADR 0034).
      expect([...names].sort()).toEqual(["allTime", "day", "month", "week"]);
      expect(inputs.vault === null).toBe(inputs.kind === "account");
      expect(inputs.btcCandles.length).toBeGreaterThan(2000);

      // Ascending and free of repeats after paging.
      const fillTimes = inputs.fills.map((f) => f.time);
      expect(fillTimes).toEqual([...fillTimes].sort((a, b) => a - b));
      expect(new Set(inputs.fills.map((f) => f.tid)).size).toBe(inputs.fills.length);
      expect(new Set(inputs.funding.map((f) => `${f.time}|${f.delta.coin}`)).size).toBe(
        inputs.funding.length,
      );
      if (inputs.fills.length > 0) {
        expect(inputs.funding.every((f) => f.time >= inputs.fills[0]!.time)).toBe(true);
      }
    },
  );

  it("gives identical inputs on two runs", async () => {
    const [a, b] = await Promise.all([
      loadFixtureInputs("vault-small"),
      loadFixtureInputs("vault-small"),
    ]);
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });

  it("lifts the vault's portfolio out of vaultDetails and keeps the follower list", async () => {
    const inputs = await loadFixtureInputs("vault-hlp");
    expect(inputs.vault?.name).toBe("Hyperliquidity Provider (HLP)");
    expect(inputs.vault).not.toHaveProperty("portfolio");
    // 100 rows: the list is full, and one row is the leader (ADR 0032).
    expect(inputs.vault?.followers).toHaveLength(100);
    expect(inputs.vault?.followers?.filter((row) => row.user === "Leader")).toHaveLength(1);
    expect(inputs.fills).toEqual([]);
    expect(inputs.fundingComplete).toBe(false);
  });

  it("stops on the recorded agent wallet and names its master", async () => {
    const error = await caught(
      fetchInputs(fixture("agent-wallet").address, diskCache(RESPONSES_DIR), {
        client: offlineClient,
      }),
    );
    expect(error.code).toBe("agent_wallet");
    expect(error.details.master).toBe(MASTER);
  });

  it("stops on the recorded never-used address", async () => {
    const error = await caught(
      fetchInputs(fixture("never-used").address, diskCache(RESPONSES_DIR), {
        client: offlineClient,
      }),
    );
    expect(error.code).toBe("no_history");
  });
});

describe("fetchInputs behaviour", () => {
  it("fails loudly when a response has an unexpected shape, and does not cache it", async () => {
    const cache = memoryCache();
    const { client } = scriptedClient((body) =>
      body.type === "userRole" ? { role: "user" } : [["allTime", { accountValueHistory: "oops" }]],
    );
    const error = await caught(fetchInputs(fixture("account-active").address, cache, { client }));
    expect(error.code).toBe("upstream_error");
    expect(error.details.requestType).toBe("portfolio");
    expect(error.details.reason).toContain("shape");
    expect(cache.size).toBe(1); // only the valid userRole response
  });

  it("answers from the cache without calling the client again", async () => {
    const address = fixture("account-active").address;
    const cache = memoryCache();
    await cache.set(cacheKey({ type: "userRole", user: address }), { role: "missing" });
    const error = await caught(fetchInputs(address, cache, { client: offlineClient }));
    expect(error.code).toBe("no_history");
  });

  it("stops paging fills at the page budget and reports them as incomplete", async () => {
    let tid = 0;
    const { client, requests } = scriptedClient((body) => {
      const start = body.startTime as number;
      return Array.from({ length: FILLS_PAGE_SIZE }, (_, i) => ({
        closedPnl: "0.0",
        coin: "BTC",
        dir: "Open Long",
        fee: "0.1",
        feeToken: "USDC",
        px: "1",
        sz: "1",
        startPosition: "0.0",
        side: "B",
        time: start + i + 1,
        tid: (tid += 1),
        oid: 1,
        hash: "0x0",
      }));
    });
    const result = await fetchFills(client, memoryCache(), "0xabc");
    expect(requests).toHaveLength(FILLS_MAX_PAGES);
    expect(result.complete).toBe(false);
    expect(result.fills).toHaveLength(FILLS_PAGE_SIZE * FILLS_MAX_PAGES);
  });

  it("fails with upstream_error when fills come back out of time order", async () => {
    const fill = (time: number, tid: number) => ({
      closedPnl: "0.0",
      coin: "BTC",
      dir: "Open Long",
      fee: "0.1",
      feeToken: "USDC",
      px: "1",
      sz: "1",
      startPosition: "0.0",
      side: "B",
      time,
      tid,
      oid: 1,
      hash: "0x0",
    });
    const { client } = scriptedClient(() => [fill(20, 1), fill(10, 2)]);
    const error = await caught(fetchFills(client, memoryCache(), "0xabc"));
    expect(error.code).toBe("upstream_error");
    expect(error.details).toEqual({ reason: "fills_order", requestType: "userFillsByTime" });
  });

  describe("the ledger of an address past the page budget (ADR 0035)", () => {
    const DAY = 86_400_000;
    const NOW = Date.UTC(2026, 11, 20, 15);
    const END = Date.UTC(2026, 11, 21);
    const TAIL_FROM = Date.UTC(2026, 11, 20) - LEDGER_TAIL_WINDOW_MS;
    const event = (time: number) => ({
      time,
      hash: `0x${time}`,
      delta: { type: "deposit", usdc: "1.0" },
    });
    /** Full pages for as long as it is asked from the oldest: the budget runs out. */
    const headPage = (start: number) =>
      Array.from({ length: LEDGER_PAGE_SIZE }, (_, i) => event(start + i + 1));

    it("reads the last days as well, bounded by the day, and joins the two parts", async () => {
      const { client, requests } = scriptedClient((body) =>
        body.endTime === undefined
          ? headPage(body.startTime as number)
          : [event(TAIL_FROM + 5), event(TAIL_FROM + DAY)],
      );
      const result = await fetchLedger(client, memoryCache(), "0xabc", NOW);
      expect(requests).toHaveLength(LEDGER_MAX_PAGES + 1);
      expect(requests.at(-1)).toMatchObject({ startTime: TAIL_FROM, endTime: END });
      expect(result.complete).toBe(false);
      expect(result.tailFrom).toBe(TAIL_FROM);
      expect(result.ledger).toHaveLength(LEDGER_PAGE_SIZE * LEDGER_MAX_PAGES + 2);
      expect(result.ledger.at(-1)!.time).toBe(TAIL_FROM + DAY);
    });

    it("keeps the earliest events only when the last days hold nothing", async () => {
      const { client } = scriptedClient((body) =>
        body.endTime === undefined ? headPage(body.startTime as number) : [],
      );
      const result = await fetchLedger(client, memoryCache(), "0xabc", NOW);
      expect(result).toMatchObject({ complete: false, tailFrom: null });
      expect(result.ledger).toHaveLength(LEDGER_PAGE_SIZE * LEDGER_MAX_PAGES);
    });

    it("keeps the earliest events only when the last days hold too many to read", async () => {
      const { client, requests } = scriptedClient((body) => headPage(body.startTime as number));
      const result = await fetchLedger(client, memoryCache(), "0xabc", NOW);
      expect(requests).toHaveLength(LEDGER_MAX_PAGES + LEDGER_TAIL_MAX_PAGES);
      expect(result).toMatchObject({ complete: false, tailFrom: null });
      expect(result.ledger).toHaveLength(LEDGER_PAGE_SIZE * LEDGER_MAX_PAGES);
    });

    it("is complete when the first reading already reaches the last days", async () => {
      // The budget runs out inside the last days; the second reading covers the rest.
      const first = TAIL_FROM + DAY;
      const { client } = scriptedClient((body) => {
        const start = body.startTime as number;
        if (body.endTime === undefined) return headPage(start === 0 ? first : start);
        const all = [
          ...Array.from({ length: LEDGER_PAGE_SIZE * LEDGER_MAX_PAGES }, (_, i) =>
            event(first + i + 1),
          ),
          event(END - 1),
        ];
        return all.filter((e) => e.time >= start).slice(0, LEDGER_PAGE_SIZE);
      });
      const result = await fetchLedger(client, memoryCache(), "0xabc", NOW);
      expect(result).toMatchObject({ complete: true, tailFrom: null });
      expect(result.ledger).toHaveLength(LEDGER_PAGE_SIZE * LEDGER_MAX_PAGES + 1);
    });

    it("asks once for an address whose ledger fits the budget", async () => {
      const { client, requests } = scriptedClient(() => [event(1), event(2)]);
      const result = await fetchLedger(client, memoryCache(), "0xabc", NOW);
      expect(requests).toHaveLength(1);
      expect(result).toMatchObject({ complete: true, tailFrom: null });
    });
  });

  it("bounds the candle request at the end of the current UTC day so it caches all day", () => {
    const midnight = Date.UTC(2026, 11, 20);
    expect(candleEndTime(midnight)).toBe(midnight + 86_400_000);
    expect(candleEndTime(midnight + 1)).toBe(midnight + 86_400_000);
    expect(candleEndTime(midnight + 86_399_999)).toBe(midnight + 86_400_000);
  });
});
