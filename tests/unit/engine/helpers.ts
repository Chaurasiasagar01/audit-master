import type {
  AuditInputs,
  Candle,
  Fill,
  FundingItem,
  Portfolio,
  PortfolioWindow,
} from "@/engine/inputs";

export const HOUR = 3_600_000;
export const DAY = 86_400_000;
/** 2026-01-01T00:00:00Z */
export const T0 = Date.UTC(2026, 0, 1);

/** `[t, accountValue, pnl]` rows into a portfolio window. */
export function window(rows: Array<[number, number | string, number | string]>): PortfolioWindow {
  return {
    accountValueHistory: rows.map(([t, value]) => [t, String(value)]),
    pnlHistory: rows.map(([t, , pnl]) => [t, String(pnl)]),
    vlm: "0.0",
  };
}

/** A portfolio whose finer windows are single readings at the allTime end, so stitching changes nothing. */
export function portfolio(
  allTime: Array<[number, number | string, number | string]>,
  finer: Partial<
    Record<"month" | "week" | "day", Array<[number, number | string, number | string]>>
  > = {},
): Portfolio {
  const last = allTime[allTime.length - 1]!;
  const stub: Array<[number, number | string, number | string]> = [[last[0], last[1], 0]];
  return [
    ["day", window(finer.day ?? stub)],
    ["week", window(finer.week ?? stub)],
    ["month", window(finer.month ?? stub)],
    ["allTime", window(allTime)],
  ];
}

let nextTid = 1;
export function fill(overrides: Partial<Fill> & { closedPnl?: string } = {}): Fill {
  return {
    closedPnl: "0.0",
    coin: "BTC",
    dir: "Open Long",
    fee: "0.0",
    feeToken: "USDC",
    px: "100",
    sz: "1",
    startPosition: "0.0",
    side: "B",
    time: T0,
    tid: (nextTid += 1),
    oid: 1,
    hash: "0x0",
    ...overrides,
  };
}

export function fundingItem(time: number, usdc: string, coin = "BTC"): FundingItem {
  return {
    time,
    hash: "0x0",
    delta: { type: "funding", coin, usdc, szi: "1", fundingRate: "0.0001" },
  };
}

/** Daily candles: candle i opens at `firstOpen + i days` and closes 1 ms before the next opens. */
export function candles(firstOpen: number, closes: Array<number | string>): Candle[] {
  return closes.map((close, i) => ({
    t: firstOpen + i * DAY,
    T: firstOpen + (i + 1) * DAY - 1,
    o: String(close),
    h: String(close),
    l: String(close),
    c: String(close),
  }));
}

export function inputs(overrides: Partial<AuditInputs> = {}): AuditInputs {
  return {
    address: "0x00000000000000000000000000000000000000aa",
    kind: "account",
    role: { role: "user" },
    portfolio: portfolio([
      [T0, 1000, 0],
      [T0 + DAY, 1100, 100],
    ]),
    vault: null,
    fills: [],
    fillsComplete: true,
    funding: [],
    fundingComplete: true,
    ledger: [],
    ledgerComplete: true,
    ledgerTailFrom: null,
    btcCandles: candles(T0 - 3 * DAY, [100, 100, 100, 100, 100]),
    ...overrides,
  };
}
