import type { AuditInputs } from "./inputs";
import type { Report } from "./report";
import { ledgerFlows } from "./flows";
import { buildReturnIndex } from "./returnIndex";
import { stitchReadings } from "./stitch";

/**
 * The readings behind a report, as CSV, so the return-index figures can be
 * recomputed by hand in a spreadsheet (spec 03.10, day-2 check). Values are
 * unrounded except PnL, which is the 6-decimal value the index is built from.
 * Each step carries its working: PnL, money moved, the part the ledger dates,
 * and the money at work it is divided by (ADR 0026).
 */
export function readingsCsv(inputs: AuditInputs): string {
  const header = [
    "row",
    "t_ms",
    "time_utc",
    "account_value",
    "pnl_alltime_basis",
    "step_pnl",
    "step_net_flow",
    "step_ledger_flow",
    "step_capital",
    "step_return",
    "step_rule",
    "index",
    "running_peak",
    "drawdown",
  ];
  const lines = [header.join(",")];
  const returnIndex = buildReturnIndex(
    stitchReadings(inputs.portfolio).readings,
    ledgerFlows(inputs.ledger, inputs.address),
  );
  if (returnIndex === null) return `${lines.join("\n")}\n`;

  let peak = 1;
  returnIndex.readings.forEach((reading, i) => {
    const value = returnIndex.index[i]!;
    if (value > peak) peak = value;
    const step = returnIndex.steps[i];
    const detail = returnIndex.details[i];
    let rule = "start";
    if (detail !== null && detail !== undefined) {
      if (step === null || step === undefined) rule = "skipped_low_capital";
      else if (detail.pnl / detail.capital < -1) rule = "floored";
      else rule = "ok";
    }
    const working =
      detail === null || detail === undefined
        ? ["", "", "", ""]
        : [detail.pnl, detail.netFlow, detail.ledgerFlow, detail.capital];
    lines.push(
      [
        i + 1,
        reading.t,
        new Date(reading.t).toISOString(),
        reading.accountValue,
        reading.pnl,
        ...working,
        step === null || step === undefined ? "" : step,
        rule,
        value,
        peak,
        1 - value / peak,
      ].join(","),
    );
  });
  return `${lines.join("\n")}\n`;
}

/** The report's figures as `figure,value` rows, to compare the hand calculation against. */
export function figuresCsv(report: Report): string {
  const rows: Array<[string, string | number | boolean | null]> = [
    ["address", report.subject.address],
    ["as_of_ms", report.asOf],
    ["record_start_ms", report.record.start],
    ["record_end_ms", report.record.end],
    ["record_days", report.record.days],
    ["readings", report.record.readings],
    ["median_gap_hours", report.record.medianGapHours],
    ["max_gap_hours", report.record.maxGapHours],
    ["daily_resolution_from_ms", report.record.dailyResolutionFrom],
    ["return", report.figures.return],
    ["profit_usd", report.figures.profitUsd],
    ["btc_return", report.figures.btcReturn],
    ["vs_btc", report.figures.vsBtc],
    ["worst_drop", report.figures.worstDrop],
    ["days_underwater", report.figures.daysUnderwater],
    ["worst_week", report.figures.worstWeek?.value ?? null],
    ["worst_week_from_ms", report.figures.worstWeek?.from ?? null],
    ["worst_week_to_ms", report.figures.worstWeek?.to ?? null],
    ["worst_period", report.figures.worstPeriod?.value ?? null],
    ["worst_period_from_ms", report.figures.worstPeriod?.from ?? null],
    ["worst_period_to_ms", report.figures.worstPeriod?.to ?? null],
    ["risk_adjusted_return", report.figures.riskAdjustedReturn],
    ["btc_start_close", report.series.btcDailyCloses[0]?.[1] ?? null],
    [
      "btc_end_close",
      report.series.btcDailyCloses[report.series.btcDailyCloses.length - 1]?.[1] ?? null,
    ],
    ["includes_btc_fall_20", report.record.includesBtcFall20],
    ["fills", report.trades.fillsCount],
    ["closing_fills", report.trades.closingFills],
    ["win_rate", report.trades.winRate],
    ["luck_check", report.trades.luckCheck],
    ["fees_usd", report.trades.feesUsd],
    ["funding_net_usd", report.funding.netUsd],
    ["funding_payments", report.funding.count],
  ];
  return `figure,value\n${rows.map(([name, value]) => `${name},${value === null ? "" : value}`).join("\n")}\n`;
}
