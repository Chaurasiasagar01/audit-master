import { canonicalJson, compareCodePoints } from "./canonical";
import {
  DAY_MS,
  METHOD_VERSION,
  PNL_OUTSIDE_RETURN_MAX_SHARE,
  SCHEMA_VERSION,
  SHORT_RECORD_MIN_CLOSING_FILLS,
  SHORT_RECORD_MIN_DAYS,
} from "./constants";
import {
  btcComparison,
  dailyCloses,
  type DatedValue,
  daysUnderwater,
  riskAdjustedReturn,
  worstDrop,
  worstPeriod,
  worstWeek,
} from "./figures";
import { fundingFigures } from "./funding";
import { sha256Hex } from "./hash";
import type { AuditInputs, SubjectKind } from "./inputs";
import { reconcile, type ReconciliationStatus } from "./reconcile";
import { ledgerFlows } from "./flows";
import { buildReturnIndex } from "./returnIndex";
import { parseDecimal, round6 } from "./round";
import { resolutionOf, stitchReadings } from "./stitch";
import { buildTimeline, type Timeline } from "./timeline";
import { tradeFigures } from "./trades";
import { vaultFollowers } from "./vault";
import { buildVerdict, type Verdict } from "./verdict";

export type FlagCode =
  | "btc_not_available"
  | "fills_capped"
  | "fills_start_mid_position"
  | "flows_estimated"
  | "no_closing_fills"
  | "no_positive_closed_pnl"
  | "not_computable"
  | "pnl_before_record"
  | "pnl_in_skipped_steps"
  | "step_floored"
  | "steps_skipped_low_capital"
  | "stitch_window_skipped"
  | "worst_week_not_available"
  | "zero_worst_drop";

export const FLAG_CODES: readonly FlagCode[] = [
  "btc_not_available",
  "fills_capped",
  "fills_start_mid_position",
  "flows_estimated",
  "no_closing_fills",
  "no_positive_closed_pnl",
  "not_computable",
  "pnl_before_record",
  "pnl_in_skipped_steps",
  "step_floored",
  "steps_skipped_low_capital",
  "stitch_window_skipped",
  "worst_week_not_available",
  "zero_worst_drop",
];

export type Flag = { code: FlagCode; count?: number; window?: string };

export type ShortRecordReason = "under_30_days" | "under_20_closing_fills";

/** The report (spec 04.4). Ratios are fractions; times are integer ms UTC; null means not computable. */
export type Report = {
  schemaVersion: number;
  methodVersion: string;
  asOf: number;
  inputsHash: string;
  subject: {
    address: string;
    kind: SubjectKind;
    vault: {
      name: string;
      leader: string;
      description: string;
      /** Followers holding a share, among those listed; null when no list came (ADR 0032). */
      followers: number | null;
      /** The list was full: there may be more followers than `followers`. */
      followersCapped: boolean;
    } | null;
  };
  record: {
    start: number | null;
    end: number | null;
    days: number | null;
    readings: number;
    medianGapHours: number | null;
    maxGapHours: number | null;
    dailyResolutionFrom: number | null;
    includesBtcFall20: boolean | null;
    shortRecord: boolean;
    shortRecordReasons: ShortRecordReason[];
    /**
     * Profit or loss from before the record's first reading, and in the
     * skipped steps: both are in `profitUsd` and neither is in the return
     * (ADR 0016, ADR 0026, ADR 0037). Null when there is no record.
     */
    pnlBeforeStartUsd: number | null;
    pnlSkippedUsd: number | null;
  };
  figures: {
    return: number | null;
    profitUsd: number;
    btcReturn: number | null;
    vsBtc: number | null;
    worstDrop: number | null;
    daysUnderwater: number | null;
    worstWeek: DatedValue | null;
    worstPeriod: DatedValue | null;
    riskAdjustedReturn: number | null;
  };
  trades: {
    fillsCount: number;
    fillsCapped: boolean;
    fillsFrom: number | null;
    fillsTo: number | null;
    closingFills: number;
    winRate: number | null;
    luckCheck: number | null;
    feesUsd: number;
    /** The part of `feesUsd` not paid in USDC, converted to dollars (ADR 0033). */
    feesOtherTokensUsd: number;
    feesOtherTokensFillCount: number;
    /** Fills whose fee could not be valued in dollars. Not in `feesUsd`. */
    feesUnconvertedFillCount: number;
  };
  /** Funding received minus paid, over the payments retrieved (ADR 0030). Already inside the PnL. */
  funding: {
    netUsd: number | null;
    count: number;
    from: number | null;
    to: number | null;
    capped: boolean;
  };
  reconciliation: {
    status: ReconciliationStatus;
    expectedUsd: number | null;
    observedUsd: number | null;
  };
  /** Deposits, withdrawals, transfers and liquidations (ADR 0023). No figure is built from it. */
  timeline: Timeline;
  flags: Flag[];
  verdict: Verdict;
  series: {
    /** `[t, accountValue, pnl on the allTime basis, index]` */
    readings: Array<[number, string, number, number]>;
    /** `[candle close time, close]` */
    btcDailyCloses: Array<[number, string]>;
  };
};

const roundOrNull = (value: number | null): number | null =>
  value === null ? null : round6(value);
const roundDated = (value: DatedValue | null): DatedValue | null =>
  value === null ? null : { value: round6(value.value), from: value.from, to: value.to };

/** Short record (spec 03.8): under 30 days of record, or fewer than 20 closing fills. */
export function shortRecordReasons(days: number | null, closingFills: number): ShortRecordReason[] {
  const reasons: ShortRecordReason[] = [];
  if (days === null || days < SHORT_RECORD_MIN_DAYS) reasons.push("under_30_days");
  if (closingFills < SHORT_RECORD_MIN_CLOSING_FILLS) reasons.push("under_20_closing_fills");
  return reasons;
}

function sortFlags(flags: Flag[]): Flag[] {
  return [...flags].sort(
    (a, b) =>
      compareCodePoints(a.code, b.code) || compareCodePoints(a.window ?? "", b.window ?? ""),
  );
}

/**
 * SHA-256 over the canonical JSON of the raw inputs (spec 04.2).
 *
 * Since method 1.1.0 this covers the ledger too: the event timeline is built
 * from it and every caller fetches it (ADR 0023). Since 2.0.0 the return
 * index reads it as well (ADR 0026).
 */
export function hashInputs(inputs: AuditInputs): string {
  return sha256Hex(canonicalJson(inputs));
}

/**
 * The engine's one output (ADR 0002). Pure: the same inputs always give the
 * same report, with no network, clock, environment or randomness.
 */
export function buildReport(inputs: AuditInputs): Report {
  const flags: Flag[] = [];

  const { readings: stitched, skippedWindows } = stitchReadings(inputs.portfolio);
  for (const window of skippedWindows) flags.push({ code: "stitch_window_skipped", window });
  const firstStitched = stitched[0]!;
  const lastStitched = stitched[stitched.length - 1]!;

  // Profit counts all PnL, including readings before the record start (ADR 0016).
  const profitUsd = lastStitched.pnl - firstStitched.pnl;

  const trades = tradeFigures(inputs.fills);
  if (!inputs.fillsComplete) flags.push({ code: "fills_capped" });
  if (trades.coinsStartingMidPosition > 0) {
    flags.push({ code: "fills_start_mid_position", count: trades.coinsStartingMidPosition });
  }
  if (trades.winRate === null) flags.push({ code: "no_closing_fills" });
  if (trades.luckCheck === null) flags.push({ code: "no_positive_closed_pnl" });

  const returnIndex = buildReturnIndex(stitched, ledgerFlows(inputs.ledger, inputs.address));
  const computable = returnIndex !== null && returnIndex.readings.length >= 2;

  let record: Report["record"];
  let figures: Report["figures"];
  let series: Report["series"];
  let verdictComputed: Parameters<typeof buildVerdict>[0]["computed"] = null;

  if (!computable) {
    flags.push({ code: "not_computable" });
    const reasons = shortRecordReasons(null, trades.closingFills);
    record = {
      start: null,
      end: null,
      days: null,
      readings: 0,
      medianGapHours: null,
      maxGapHours: null,
      dailyResolutionFrom: null,
      includesBtcFall20: null,
      shortRecord: true,
      shortRecordReasons: reasons,
      pnlBeforeStartUsd: null,
      pnlSkippedUsd: null,
    };
    figures = {
      return: null,
      profitUsd: round6(profitUsd),
      btcReturn: null,
      vsBtc: null,
      worstDrop: null,
      daysUnderwater: null,
      worstWeek: null,
      worstPeriod: null,
      riskAdjustedReturn: null,
    };
    series = { readings: [], btcDailyCloses: [] };
  } else {
    const { readings, index, steps } = returnIndex;
    if (returnIndex.skippedLowCapital > 0) {
      flags.push({ code: "steps_skipped_low_capital", count: returnIndex.skippedLowCapital });
    }
    if (returnIndex.flowsEstimated > 0) {
      flags.push({ code: "flows_estimated", count: returnIndex.flowsEstimated });
    }
    if (returnIndex.floored > 0) flags.push({ code: "step_floored", count: returnIndex.floored });

    const times = readings.map((reading) => reading.t);
    const start = times[0]!;
    const end = times[times.length - 1]!;
    const days = (end - start) / DAY_MS;
    const resolution = resolutionOf(times);

    // ADR 0018: a floored record has no return-index figures at all. Since ADR 0026
    // a floor means a loss larger than the money at work, which a step should not show.
    const floored = returnIndex.floored > 0;
    if (floored) flags.push({ code: "not_computable" });

    const totalReturn = index[index.length - 1]! - 1;
    const drop = worstDrop(index);
    const ratio = riskAdjustedReturn(totalReturn, drop);
    if (ratio === null && !floored) flags.push({ code: "zero_worst_drop" });

    const week = worstWeek(dailyCloses(times, index, resolution.dailyResolutionFromIndex));
    if (week === null && !floored) flags.push({ code: "worst_week_not_available" });

    const btc = btcComparison(inputs.btcCandles, start, end);
    if (btc === null) flags.push({ code: "btc_not_available" });

    // ADR 0037: profit or loss the return does not see, against the money the record starts with.
    const startValue = parseDecimal(readings[0]!.accountValue);
    const pnlBeforeStart = readings[0]!.pnl - firstStitched.pnl;
    const outsideLimit = PNL_OUTSIDE_RETURN_MAX_SHARE * startValue;
    if (Math.abs(pnlBeforeStart) > outsideLimit) flags.push({ code: "pnl_before_record" });
    if (Math.abs(returnIndex.skippedPnl) > outsideLimit) {
      flags.push({ code: "pnl_in_skipped_steps" });
    }

    const reasons = shortRecordReasons(days, trades.closingFills);
    record = {
      start,
      end,
      days: round6(days),
      readings: readings.length,
      medianGapHours: roundOrNull(resolution.medianGapHours),
      maxGapHours: roundOrNull(resolution.maxGapHours),
      dailyResolutionFrom: times[resolution.dailyResolutionFromIndex]!,
      includesBtcFall20: btc === null ? null : btc.includesFall,
      shortRecord: reasons.length > 0,
      shortRecordReasons: reasons,
      pnlBeforeStartUsd: round6(pnlBeforeStart),
      pnlSkippedUsd: round6(returnIndex.skippedPnl),
    };
    figures = {
      return: floored ? null : round6(totalReturn),
      profitUsd: round6(profitUsd),
      btcReturn: btc === null ? null : round6(btc.btcReturn),
      vsBtc: btc === null || floored ? null : round6(totalReturn - btc.btcReturn),
      worstDrop: floored ? null : round6(drop),
      daysUnderwater: floored ? null : round6(daysUnderwater(times, index)),
      worstWeek: floored ? null : roundDated(week),
      worstPeriod: floored ? null : roundDated(worstPeriod(times, steps)),
      riskAdjustedReturn: floored ? null : roundOrNull(ratio),
    };
    series = {
      readings: readings.map((reading, i) => [
        reading.t,
        reading.accountValue,
        reading.pnl,
        round6(index[i]!),
      ]),
      btcDailyCloses: btc === null ? [] : btc.closes,
    };
    verdictComputed = {
      totalReturn,
      worstDrop: drop,
      btcReturn: btc === null ? null : btc.btcReturn,
      start,
      end,
      floored,
      profitUsd,
    };
  }

  const followers = inputs.vault === null ? null : vaultFollowers(inputs.vault);
  const funding = fundingFigures(inputs.fills, inputs.funding, inputs.fundingComplete);

  const reconciliation = reconcile(
    stitched,
    inputs.fills,
    inputs.fillsComplete,
    inputs.funding,
    inputs.fundingComplete,
  );

  return {
    schemaVersion: SCHEMA_VERSION,
    methodVersion: METHOD_VERSION,
    asOf: lastStitched.t,
    inputsHash: hashInputs(inputs),
    subject: {
      address: inputs.address,
      kind: inputs.kind,
      vault:
        inputs.vault === null
          ? null
          : {
              name: inputs.vault.name,
              leader: inputs.vault.leader.toLowerCase(),
              description: inputs.vault.description,
              followers: followers!.count,
              followersCapped: followers!.capped,
            },
    },
    record,
    figures,
    trades: {
      fillsCount: trades.fillsCount,
      fillsCapped: !inputs.fillsComplete,
      fillsFrom: trades.fillsFrom,
      fillsTo: trades.fillsTo,
      closingFills: trades.closingFills,
      winRate: roundOrNull(trades.winRate),
      luckCheck: roundOrNull(trades.luckCheck),
      feesUsd: round6(trades.feesUsd),
      feesOtherTokensUsd: round6(trades.feesOtherTokensUsd),
      feesOtherTokensFillCount: trades.feesOtherTokensFillCount,
      feesUnconvertedFillCount: trades.feesUnconvertedFillCount,
    },
    funding: { ...funding, netUsd: roundOrNull(funding.netUsd) },
    reconciliation: {
      status: reconciliation.status,
      expectedUsd: roundOrNull(reconciliation.expectedUsd),
      observedUsd: roundOrNull(reconciliation.observedUsd),
    },
    timeline: buildTimeline(
      inputs.ledger,
      inputs.ledgerComplete,
      inputs.address,
      inputs.ledgerTailFrom,
    ),
    flags: sortFlags(flags),
    verdict: buildVerdict({ computed: verdictComputed, shortRecord: record.shortRecord }),
    series,
  };
}

/** The canonical report bytes: exactly the downloadable file (spec 04.2). */
export function serializeReport(report: Report): string {
  return canonicalJson(report);
}

/** The report hash: SHA-256 of the canonical report bytes. */
export function hashReport(serialized: string): string {
  return sha256Hex(serialized);
}
