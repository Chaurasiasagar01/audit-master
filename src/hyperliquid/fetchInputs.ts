import type { z } from "zod";
import type {
  AuditInputs,
  Candle,
  Fill,
  FundingItem,
  LedgerItem,
  Portfolio,
  SubjectKind,
  UserRole,
  VaultMeta,
} from "@/engine/inputs";
import {
  FILLS_PAGE_SIZE,
  FUNDING_PAGE_SIZE,
  LEDGER_MAX_PAGES,
  LEDGER_PAGE_SIZE,
  LEDGER_TAIL_MAX_PAGES,
  LEDGER_TAIL_WINDOW_MS,
  LIVE_FILLS_MAX_PAGES,
  LIVE_FUNDING_MAX_PAGES,
} from "@/engine/constants";
import { normalizeAddress } from "./address";
import { cacheKey, type ResponseCache } from "./cache";
import { createClient, type InfoClient, type InfoRequest } from "./client";
import { AuditError } from "./errors";
import { pageForward } from "./paging";
import {
  candlesSchema,
  fillsSchema,
  fundingSchema,
  ledgerSchema,
  portfolioSchema,
  userRoleSchema,
  vaultDetailsSchema,
} from "./schemas";

const DAY_MS = 86_400_000;

export type FetchInputsOptions = {
  client?: InfoClient;
  /** The clock, used only to bound the BTC candle request. */
  now?: () => number;
  /** Page budgets (ADR 0014). Default: the live budgets. The snapshot script passes larger ones. */
  fillsMaxPages?: number;
  fundingMaxPages?: number;
};

/** One request: answered from the cache, or fetched, validated and then cached. */
export async function request<Schema extends z.ZodType>(
  client: InfoClient,
  cache: ResponseCache,
  body: InfoRequest,
  schema: Schema,
): Promise<z.infer<Schema>> {
  const key = cacheKey(body);
  const cached = await cache.get(key);
  const raw = cached === undefined ? await client.post(body) : cached;
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const where = issue ? `${issue.path.join(".")}: ${issue.message}` : "unknown";
    throw new AuditError(
      "upstream_error",
      `Hyperliquid's ${body.type} response did not match the expected shape.`,
      { reason: `shape: ${where}`, requestType: body.type },
    );
  }
  // Only responses that passed validation are cached.
  if (cached === undefined) await cache.set(key, raw);
  return parsed.data;
}

export type Subject = { kind: SubjectKind };

/**
 * Address resolution (ADR 0012): what to do with an address, given its role.
 * Throws for addresses that cannot be audited.
 */
export function resolveSubject(role: UserRole): Subject {
  switch (role.role) {
    case "vault":
      return { kind: "vault" };
    case "agent": {
      const master = role.data?.user;
      throw new AuditError(
        "agent_wallet",
        "This is an agent (API) wallet. Agent wallets hold no history.",
        master === undefined ? {} : { master: master.toLowerCase() },
      );
    }
    case "missing":
      throw new AuditError("no_history", "No trading history found for this address.");
    default:
      // "user", "subAccount" and any role not seen yet are audited as an account.
      return { kind: "account" };
  }
}

/** End of the current UTC day: a candle request bound that is stable all day, so it caches. */
export function candleEndTime(nowMs: number): number {
  return Math.floor(nowMs / DAY_MS) * DAY_MS + DAY_MS;
}

export async function fetchBtcCandles(
  client: InfoClient,
  cache: ResponseCache,
  nowMs: number,
): Promise<Candle[]> {
  return request(
    client,
    cache,
    {
      type: "candleSnapshot",
      req: { coin: "BTC", interval: "1d", startTime: 0, endTime: candleEndTime(nowMs) },
    },
    candlesSchema,
  );
}

export async function fetchFills(
  client: InfoClient,
  cache: ResponseCache,
  address: string,
  maxPages: number = LIVE_FILLS_MAX_PAGES,
): Promise<{ fills: Fill[]; complete: boolean }> {
  const result = await pageForward<Fill>({
    fetchPage: (startTime) =>
      request(client, cache, { type: "userFillsByTime", user: address, startTime }, fillsSchema),
    timeOf: (fill) => fill.time,
    identityOf: (fill) => String(fill.tid),
    pageSize: FILLS_PAGE_SIZE,
    maxPages,
    startTime: 0,
  });
  // The engine reads the first fill as the earliest (coverage dates, the
  // mid-position check). Paging forward gives that order; if it ever does
  // not, that is a changed upstream, not a figure to get quietly wrong.
  for (let i = 1; i < result.items.length; i += 1) {
    if (result.items[i]!.time < result.items[i - 1]!.time) {
      throw new AuditError("upstream_error", "Hyperliquid returned fills out of time order.", {
        reason: "fills_order",
        requestType: "userFillsByTime",
      });
    }
  }
  return { fills: result.items, complete: result.complete };
}

export async function fetchFunding(
  client: InfoClient,
  cache: ResponseCache,
  address: string,
  startTime: number,
  maxPages: number = LIVE_FUNDING_MAX_PAGES,
): Promise<{ funding: FundingItem[]; complete: boolean }> {
  const result = await pageForward<FundingItem>({
    fetchPage: (from) =>
      request(
        client,
        cache,
        { type: "userFunding", user: address, startTime: from },
        fundingSchema,
      ),
    timeOf: (item) => item.time,
    identityOf: (item) => `${item.time}|${item.delta.coin}`,
    pageSize: FUNDING_PAGE_SIZE,
    maxPages,
    startTime,
  });
  return { funding: result.items, complete: result.complete };
}

const ledgerIdentity = (item: LedgerItem) => `${item.time}|${item.hash}|${item.delta.type}`;

/**
 * The ledger, from the oldest event. When the page budget runs out before
 * the end, it is read once more over the last LEDGER_TAIL_WINDOW_MS, so the
 * latest events are known too (ADR 0035). `tailFrom` is where that second
 * reading starts, and is null when there was none, when it found nothing new,
 * or when it did not reach the end either.
 */
export async function fetchLedger(
  client: InfoClient,
  cache: ResponseCache,
  address: string,
  nowMs: number,
): Promise<{ ledger: LedgerItem[]; complete: boolean; tailFrom: number | null }> {
  const head = await pageForward<LedgerItem>({
    fetchPage: (startTime) =>
      request(
        client,
        cache,
        { type: "userNonFundingLedgerUpdates", user: address, startTime },
        ledgerSchema,
      ),
    timeOf: (item) => item.time,
    identityOf: ledgerIdentity,
    pageSize: LEDGER_PAGE_SIZE,
    maxPages: LEDGER_MAX_PAGES,
    startTime: 0,
  });
  if (head.complete) return { ledger: head.items, complete: true, tailFrom: null };

  // Both bounds are stable all day, so the request caches, like the candles'.
  const endTime = candleEndTime(nowMs);
  const tailFrom = endTime - DAY_MS - LEDGER_TAIL_WINDOW_MS;
  const lastOfHead = head.items[head.items.length - 1]!.time;
  // The first reading may already be inside the last days: then this one carries on from it.
  const joined = lastOfHead >= tailFrom;
  const tail = await pageForward<LedgerItem>({
    fetchPage: (startTime) =>
      request(
        client,
        cache,
        { type: "userNonFundingLedgerUpdates", user: address, startTime, endTime },
        ledgerSchema,
      ),
    timeOf: (item) => item.time,
    identityOf: ledgerIdentity,
    pageSize: LEDGER_PAGE_SIZE,
    maxPages: LEDGER_TAIL_MAX_PAGES,
    startTime: joined ? lastOfHead : tailFrom,
  });
  const earliestOnly = { ledger: head.items, complete: false, tailFrom: null };
  if (!tail.complete) return earliestOnly;

  const seen = new Set(head.items.map(ledgerIdentity));
  const fresh = tail.items.filter((item) => !seen.has(ledgerIdentity(item)));
  // Together they are the whole ledger.
  if (joined) {
    return { ledger: [...head.items, ...fresh], complete: true, tailFrom: null };
  }
  if (fresh.length === 0) return earliestOnly;
  return { ledger: [...head.items, ...fresh], complete: false, tailFrom };
}

/**
 * All the I/O of one audit (ADR 0002). Requests run one at a time, to stay
 * well inside Hyperliquid's unpublished rate limits.
 */
export async function fetchInputs(
  addressInput: string,
  cache: ResponseCache,
  options: FetchInputsOptions = {},
): Promise<AuditInputs> {
  const client = options.client ?? createClient();
  const now = options.now ?? Date.now;
  const address = normalizeAddress(addressInput);

  const role = await request(client, cache, { type: "userRole", user: address }, userRoleSchema);
  const { kind } = resolveSubject(role);

  let portfolio: Portfolio;
  let vault: VaultMeta | null = null;
  if (kind === "vault") {
    const details = await request(
      client,
      cache,
      { type: "vaultDetails", vaultAddress: address },
      vaultDetailsSchema,
    );
    // The portfolio is lifted out; the rest, with the follower list, stays as returned.
    const { portfolio: vaultPortfolio, ...meta } = details;
    portfolio = vaultPortfolio;
    vault = meta;
  } else {
    portfolio = await request(client, cache, { type: "portfolio", user: address }, portfolioSchema);
  }

  const { fills, complete: fillsComplete } = await fetchFills(
    client,
    cache,
    address,
    options.fillsMaxPages,
  );

  // Funding is bounded to the fills window on purpose (spec 02).
  const firstFill = fills[0];
  let funding: FundingItem[] = [];
  let fundingComplete = false;
  if (firstFill !== undefined) {
    const result = await fetchFunding(
      client,
      cache,
      address,
      firstFill.time,
      options.fundingMaxPages,
    );
    funding = result.funding;
    fundingComplete = result.complete;
  }

  const {
    ledger,
    complete: ledgerComplete,
    tailFrom: ledgerTailFrom,
  } = await fetchLedger(client, cache, address, now());
  const btcCandles = await fetchBtcCandles(client, cache, now());

  return {
    address,
    kind,
    role,
    portfolio,
    vault,
    fills,
    fillsComplete,
    funding,
    fundingComplete,
    ledger,
    ledgerComplete,
    ledgerTailFrom,
    btcCandles,
  };
}
