import { z } from "zod";
import type {
  Candle,
  Fill,
  FundingItem,
  LedgerItem,
  Portfolio,
  UserRole,
  VaultMeta,
} from "@/engine/inputs";

/**
 * Zod schemas for every Hyperliquid response the fetch layer uses.
 *
 * The shapes were observed on 2026-12-20 (spec 02); they are not a contract.
 * Every field the product relies on is required here, so a change upstream
 * is an `upstream_error`, never a silently wrong figure. Objects are "loose":
 * fields the product does not use are passed through untouched, so the raw
 * inputs stay raw and a new upstream field does not take the site down.
 */

/** A plain decimal string such as "-12.5" or "0.0". No exponent, no NaN. */
export const decimalString = z.string().regex(/^-?\d+(\.\d+)?$/, "expected a decimal string");

const timestampMs = z.number().int().nonnegative();
const addressString = z.string().regex(/^0x[0-9a-fA-F]{40}$/, "expected a 0x address");

const seriesPoint = z.tuple([timestampMs, decimalString]);

const portfolioWindow = z
  .looseObject({
    accountValueHistory: z.array(seriesPoint),
    pnlHistory: z.array(seriesPoint),
    vlm: decimalString,
  })
  .superRefine((window, context) => {
    // The return index pairs the two series by position (spec 03.2).
    const { accountValueHistory: values, pnlHistory: pnls } = window;
    if (values.length !== pnls.length) {
      context.addIssue({
        code: "custom",
        message: `accountValueHistory has ${values.length} readings but pnlHistory has ${pnls.length}`,
      });
      return;
    }
    for (let i = 0; i < values.length; i += 1) {
      const t = values[i]![0];
      if (t !== pnls[i]![0]) {
        context.addIssue({ code: "custom", message: `timestamps differ at reading ${i}` });
        return;
      }
      if (i > 0 && t <= values[i - 1]![0]) {
        context.addIssue({ code: "custom", message: `timestamps not increasing at reading ${i}` });
        return;
      }
    }
  });

/**
 * The windows the engine stitches (spec 03.1). They must all be present, and
 * they are the only ones kept: Hyperliquid also returns `perpDay`, `perpWeek`,
 * `perpMonth` and `perpAllTime`, which no figure reads (ADR 0034).
 */
export const REQUIRED_PORTFOLIO_WINDOWS = ["day", "week", "month", "allTime"] as const;
const KEPT_WINDOWS: ReadonlySet<string> = new Set(REQUIRED_PORTFOLIO_WINDOWS);

export const portfolioSchema = z
  .array(z.tuple([z.string(), portfolioWindow]))
  .superRefine((windows, context) => {
    const names = windows.map(([name]) => name);
    for (const required of REQUIRED_PORTFOLIO_WINDOWS) {
      if (names.filter((name) => name === required).length !== 1) {
        context.addIssue({ code: "custom", message: `expected exactly one "${required}" window` });
      }
    }
    // The base window is the record itself: stitching has nothing to start from without a
    // reading (spec 03.1), so an empty one is an unexpected shape, not a fault of ours.
    const base = windows.find(([name]) => name === "allTime")?.[1];
    if (base !== undefined && base.accountValueHistory.length === 0) {
      context.addIssue({ code: "custom", message: 'the "allTime" window has no readings' });
    }
  })
  // In the order returned, so the inputs do not depend on anything but the answer.
  .transform((windows) => windows.filter(([name]) => KEPT_WINDOWS.has(name)));

export const vaultDetailsSchema = z.looseObject({
  name: z.string(),
  vaultAddress: addressString,
  leader: addressString,
  description: z.string(),
  portfolio: portfolioSchema,
  // Optional: the follower count is not worth failing an audit for (ADR 0032).
  followers: z.array(z.looseObject({ user: z.string(), vaultEquity: decimalString })).optional(),
});

export const fillSchema = z.looseObject({
  closedPnl: decimalString,
  coin: z.string(),
  dir: z.string(),
  fee: decimalString,
  feeToken: z.string(),
  // Absent from every fill sampled; the plan sums `fee (+ builderFee)` (spec 02).
  builderFee: decimalString.optional(),
  px: decimalString,
  sz: decimalString,
  startPosition: decimalString,
  side: z.string(),
  time: timestampMs,
  tid: z.number().int(),
  oid: z.number().int(),
  hash: z.string(),
});
export const fillsSchema = z.array(fillSchema);

export const fundingItemSchema = z.looseObject({
  time: timestampMs,
  hash: z.string(),
  delta: z.looseObject({
    type: z.literal("funding"),
    coin: z.string(),
    usdc: decimalString,
    szi: decimalString,
    fundingRate: decimalString,
  }),
});
export const fundingSchema = z.array(fundingItemSchema);

export const ledgerItemSchema = z.looseObject({
  time: timestampMs,
  hash: z.string(),
  delta: z.looseObject({ type: z.string() }),
});
export const ledgerSchema = z.array(ledgerItemSchema);

export const candleSchema = z.looseObject({
  t: timestampMs,
  T: timestampMs,
  o: decimalString,
  h: decimalString,
  l: decimalString,
  c: decimalString,
});
export const candlesSchema = z.array(candleSchema).superRefine((candles, context) => {
  for (let i = 1; i < candles.length; i += 1) {
    if (candles[i]!.t <= candles[i - 1]!.t) {
      context.addIssue({ code: "custom", message: `candles not in ascending order at ${i}` });
      return;
    }
  }
});

/**
 * `userRole` [Measured 2026-12-20]: `user`, `vault`, `missing`,
 * `agent` with `data.user` (the master), `subAccount` with `data.master`.
 * The role is kept as a string so an unknown role is handled by the
 * address-resolution rule (ADR 0012), not rejected here.
 */
export const userRoleSchema = z.looseObject({
  role: z.string(),
  data: z
    .looseObject({
      user: addressString.optional(),
      master: addressString.optional(),
    })
    .optional(),
});

// Compile-time check: what the schemas produce is what the engine consumes.
type Assignable<From, To> = From extends To ? true : never;
export const schemaTypeChecks: {
  portfolio: Assignable<z.infer<typeof portfolioSchema>, Portfolio>;
  vault: Assignable<z.infer<typeof vaultDetailsSchema>, VaultMeta>;
  fill: Assignable<z.infer<typeof fillSchema>, Fill>;
  funding: Assignable<z.infer<typeof fundingItemSchema>, FundingItem>;
  ledger: Assignable<z.infer<typeof ledgerItemSchema>, LedgerItem>;
  candle: Assignable<z.infer<typeof candleSchema>, Candle>;
  role: Assignable<z.infer<typeof userRoleSchema>, UserRole>;
} = {
  portfolio: true,
  vault: true,
  fill: true,
  funding: true,
  ledger: true,
  candle: true,
  role: true,
};

/** `clearinghouseState`: used only by scripts/reconcile.ts, to read open positions. */
export const clearinghouseStateSchema = z.looseObject({
  marginSummary: z.looseObject({ accountValue: decimalString }),
  assetPositions: z.array(
    z.looseObject({
      position: z.looseObject({
        coin: z.string(),
        szi: decimalString,
        unrealizedPnl: decimalString,
      }),
    }),
  ),
  time: timestampMs,
});
