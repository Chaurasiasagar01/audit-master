/**
 * Day-1 measurements (spec 08, items 1 to 4; spec 03.7).
 *
 * For each address it fetches the audit inputs plus the current open
 * positions, then prints:
 *   1. how the change in portfolio PnL compares with closed PnL, fees and funding;
 *   2. where the allTime series starts relative to the first fill and ledger event;
 *   3. whether the window-stitching identity of spec 03.1 holds;
 *   4. what userRole returns (pass extra addresses with --role).
 *
 * Usage: pnpm reconcile [--cache <dir>] [--role <address>]... <address>...
 * Responses are cached on disk, so a rerun reads the same data.
 */
import type { AuditInputs, PortfolioWindow } from "../src/engine/inputs";
import { normalizeAddress } from "../src/hyperliquid/address";
import { diskCache } from "../src/hyperliquid/cache";
import { createClient } from "../src/hyperliquid/client";
import { fetchInputs, request } from "../src/hyperliquid/fetchInputs";
import { clearinghouseStateSchema, userRoleSchema } from "../src/hyperliquid/schemas";
import type { InfoClient } from "../src/hyperliquid/client";
import type { ResponseCache } from "../src/hyperliquid/cache";
import { z } from "zod";

const DAY_MS = 86_400_000;
const WINDOWS = ["allTime", "month", "week", "day"] as const;

const num = (s: string) => Number(s);
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const usd = (x: number) => x.toFixed(2);
const days = (ms: number) => (ms / DAY_MS).toFixed(2);
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 16) + "Z";

function windowOf(inputs: AuditInputs, name: string): PortfolioWindow {
  const found = inputs.portfolio.find(([n]) => n === name);
  if (!found) throw new Error(`no ${name} window`);
  return found[1];
}

/** PnL at time t, linearly interpolated between readings (spec 03.7 [Proposed]). */
function pnlAt(window: PortfolioWindow, t: number): number {
  const points = window.pnlHistory;
  const first = points[0]!;
  const last = points[points.length - 1]!;
  if (t <= first[0]) return num(first[1]);
  if (t >= last[0]) return num(last[1]);
  for (let i = 1; i < points.length; i += 1) {
    const [t1, p1] = points[i]!;
    if (t <= t1) {
      const [t0, p0] = points[i - 1]!;
      return num(p0) + ((num(p1) - num(p0)) * (t - t0)) / (t1 - t0);
    }
  }
  return num(last[1]);
}

const rawWindows = z.array(
  z.tuple([
    z.string(),
    z.looseObject({
      accountValueHistory: z.array(z.tuple([z.number(), z.string()])),
      pnlHistory: z.array(z.tuple([z.number(), z.string()])),
      vlm: z.string(),
    }),
  ]),
);

/**
 * The `perpAllTime` window. The audit inputs no longer keep it (ADR 0034), so
 * this script reads it from the same response, which `fetchInputs` has
 * already put in the cache.
 */
async function perpAllTimeOf(
  client: InfoClient,
  cache: ResponseCache,
  inputs: AuditInputs,
): Promise<PortfolioWindow | null> {
  const windows =
    inputs.kind === "vault"
      ? (
          await request(
            client,
            cache,
            { type: "vaultDetails", vaultAddress: inputs.address },
            z.looseObject({ portfolio: rawWindows }),
          )
        ).portfolio
      : await request(client, cache, { type: "portfolio", user: inputs.address }, rawWindows);
  return windows.find(([name]) => name === "perpAllTime")?.[1] ?? null;
}

function reconcile(
  inputs: AuditInputs,
  perpAllTime: PortfolioWindow | null,
  unrealizedNow: number | null,
  openPositions: number | null,
) {
  const allTime = windowOf(inputs, "allTime");
  const readings = allTime.pnlHistory;
  const firstReading = readings[0]![0];
  const lastReading = readings[readings.length - 1]![0];
  const fills = inputs.fills;
  if (fills.length === 0) return { note: "no fills: nothing to reconcile" };

  const firstFill = fills[0]!.time;
  const inWindow = fills.filter((f) => f.time <= lastReading);
  const closed = sum(inWindow.map((f) => num(f.closedPnl)));
  const usdcFees = sum(inWindow.filter((f) => f.feeToken === "USDC").map((f) => num(f.fee)));
  const builderFees = sum(inWindow.map((f) => (f.builderFee ? num(f.builderFee) : 0)));
  const funding = sum(
    inputs.funding.filter((f) => f.time <= lastReading).map((f) => num(f.delta.usdc)),
  );
  const spotFills = inWindow.filter((f) => f.coin.startsWith("@") || f.coin.includes("/")).length;
  const observed = pnlAt(allTime, lastReading) - pnlAt(allTime, firstFill);
  const observedPerp =
    perpAllTime === null ? null : pnlAt(perpAllTime, lastReading) - pnlAt(perpAllTime, firstFill);

  const candidates = {
    closed: closed,
    "closed - fees": closed - usdcFees,
    "closed + funding": closed + funding,
    "closed - fees + funding": closed - usdcFees + funding,
  };
  const fillsBeforeFirstReading = fills.filter((f) => f.time < firstReading);

  // Completeness: a coin whose first retrievable fill starts from a non-zero position was
  // opened by something the fills do not show (an older fill that is gone, or a transfer).
  const firstStart = new Map<string, string>();
  for (const fill of fills) {
    const start = (fill as { startPosition?: unknown }).startPosition;
    if (!firstStart.has(fill.coin))
      firstStart.set(fill.coin, typeof start === "string" ? start : "0");
  }
  const coinsOpenedOutsideFills = [...firstStart]
    .filter(([, start]) => num(start) !== 0)
    .map(([coin]) => coin);

  // Is `fee` inclusive of `builderFee`? Compare fee rates on fills with and without one.
  const notional = (f: (typeof fills)[number]) => num(f.px) * num(f.sz);
  const withBuilder = inWindow.filter((f) => f.builderFee !== undefined && notional(f) > 0);
  const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)] ?? null;
  const builderFeeCheck = {
    fillsWithBuilderFee: withBuilder.length,
    feeAtLeastBuilderFeeOnAll: withBuilder.every((f) => num(f.fee) >= num(f.builderFee!)),
    medianFeeRate: median(withBuilder.map((f) => num(f.fee) / notional(f))),
    medianBuilderFeeRate: median(withBuilder.map((f) => num(f.builderFee!) / notional(f))),
  };

  return {
    window: `${iso(firstFill)} to ${iso(lastReading)} (${days(lastReading - firstFill)} days)`,
    fills: inWindow.length,
    fillsComplete: inputs.fillsComplete,
    fundingComplete: inputs.fundingComplete,
    spotFills,
    nonUsdcFeeFills: inWindow.filter((f) => f.feeToken !== "USDC").length,
    closedPnl: usd(closed),
    feesUsdc: usd(usdcFees),
    builderFees: usd(builderFees),
    funding: usd(funding),
    observedAllTime: usd(observed),
    observedPerpAllTime: observedPerp === null ? null : usd(observedPerp),
    residuals: Object.fromEntries(
      Object.entries(candidates).map(([name, expected]) => [
        name,
        `${usd(observed - expected)} (perp series: ${
          observedPerp === null ? "none" : usd(observedPerp - expected)
        })`,
      ]),
    ),
    openPositionsNow: openPositions,
    unrealizedPnlNow: unrealizedNow === null ? null : usd(unrealizedNow),
    coinsOpenedOutsideFills,
    builderFeeCheck,
    fillsBeforeFirstReading: fillsBeforeFirstReading.length,
    closedMinusFeesBeforeFirstReading: usd(
      sum(
        fillsBeforeFirstReading.map(
          (f) => num(f.closedPnl) - (f.feeToken === "USDC" ? num(f.fee) : 0),
        ),
      ),
    ),
  };
}

function seriesStart(inputs: AuditInputs) {
  const allTime = windowOf(inputs, "allTime");
  const firstReading = allTime.accountValueHistory[0]!;
  const firstPositive = allTime.accountValueHistory.find(([, v]) => num(v) > 0);
  const firstFill = inputs.fills[0]?.time ?? null;
  const firstLedger = inputs.ledger[0] ?? null;
  return {
    firstReading: `${iso(firstReading[0])} value ${firstReading[1]} pnl ${allTime.pnlHistory[0]![1]}`,
    firstPositiveReading: firstPositive ? iso(firstPositive[0]) : null,
    firstFill: firstFill === null ? null : iso(firstFill),
    firstLedgerEvent: firstLedger ? `${iso(firstLedger.time)} ${firstLedger.delta.type}` : null,
    firstFillMinusFirstReadingDays: firstFill === null ? null : days(firstFill - firstReading[0]),
    firstLedgerMinusFirstReadingDays: firstLedger ? days(firstLedger.time - firstReading[0]) : null,
    readings: allTime.accountValueHistory.length,
    medianGapDays: days(
      [
        ...allTime.accountValueHistory
          .slice(1)
          .map(([t], i) => t - allTime.accountValueHistory[i]![0]),
      ].sort((a, b) => a - b)[Math.floor((allTime.accountValueHistory.length - 1) / 2)] ?? 0,
    ),
  };
}

/** Spec 03.1: where two windows share a timestamp, their PnL change to the end must agree. */
function stitching(inputs: AuditInputs) {
  const ends = Object.fromEntries(
    WINDOWS.map((name) => {
      const points = windowOf(inputs, name).pnlHistory;
      return [name, points[points.length - 1]![0]];
    }),
  );
  const sameEnd = new Set(Object.values(ends)).size === 1;
  const pairs: Record<string, unknown> = {};
  for (let c = 0; c < WINDOWS.length; c += 1) {
    for (let f = c + 1; f < WINDOWS.length; f += 1) {
      const coarse = windowOf(inputs, WINDOWS[c]!);
      const fine = windowOf(inputs, WINDOWS[f]!);
      const fineByTime = new Map(
        fine.pnlHistory.map(([t, p], i) => [t, { p, v: fine.accountValueHistory[i]![1] }]),
      );
      const coarseEnd = num(coarse.pnlHistory[coarse.pnlHistory.length - 1]![1]);
      const fineEnd = num(fine.pnlHistory[fine.pnlHistory.length - 1]![1]);
      let shared = 0;
      let maxPnlDiff = 0;
      let valueMismatches = 0;
      coarse.pnlHistory.forEach(([t, p], i) => {
        const match = fineByTime.get(t);
        if (!match) return;
        shared += 1;
        const diff = Math.abs(coarseEnd - num(p) - (fineEnd - num(match.p)));
        if (diff > maxPnlDiff) maxPnlDiff = diff;
        if (coarse.accountValueHistory[i]![1] !== match.v) valueMismatches += 1;
      });
      pairs[`${WINDOWS[c]}/${WINDOWS[f]}`] = {
        sharedTimestamps: shared,
        maxPnlDiffUsd: maxPnlDiff.toFixed(6),
        valueMismatches,
      };
    }
  }
  return { sameEnd, ends, pairs };
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const addresses: string[] = [];
  const roleAddresses: string[] = [];
  let cacheDir = `.hl-cache/reconcile`;
  for (let i = 0; i < args.length; i += 1) {
    if (args[i] === "--cache") cacheDir = args[(i += 1)]!;
    else if (args[i] === "--role") roleAddresses.push(normalizeAddress(args[(i += 1)]!));
    else addresses.push(normalizeAddress(args[i]!));
  }
  if (addresses.length === 0 && roleAddresses.length === 0) {
    throw new Error("Usage: pnpm reconcile [--cache <dir>] [--role <address>]... <address>...");
  }

  const cache = diskCache(cacheDir);
  const client = createClient({ minIntervalMs: 1_500 });
  const startedAt = Date.now();

  for (const address of addresses) {
    const inputs = await fetchInputs(address, cache, {
      client,
      now: () => startedAt,
    });
    const state = await request(
      client,
      cache,
      { type: "clearinghouseState", user: address },
      clearinghouseStateSchema,
    );
    const open = state.assetPositions.filter((p) => num(p.position.szi) !== 0);
    const unrealized = sum(open.map((p) => num(p.position.unrealizedPnl)));
    console.log(
      JSON.stringify(
        {
          address,
          kind: inputs.kind,
          role: inputs.role,
          reconciliation: reconcile(
            inputs,
            await perpAllTimeOf(client, cache, inputs),
            unrealized,
            open.length,
          ),
          seriesStart: seriesStart(inputs),
          stitching: stitching(inputs),
        },
        null,
        2,
      ),
    );
  }

  for (const address of roleAddresses) {
    const role = await request(client, cache, { type: "userRole", user: address }, userRoleSchema);
    console.log(JSON.stringify({ address, userRole: role }));
  }
  console.log(`requests: ${client.stats.requests}, requests sent again: ${client.stats.retries}`);
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
