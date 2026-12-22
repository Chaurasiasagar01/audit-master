import { describe, expect, it } from "vitest";
import { canonicalJson, compareCodePoints } from "@/engine/canonical";
import { sha256Hex } from "@/engine/hash";
import {
  buildReport,
  FLAG_CODES,
  hashInputs,
  hashReport,
  serializeReport,
  shortRecordReasons,
} from "@/engine/report";
import { round6 } from "@/engine/round";
import { candles, DAY, fill, fundingItem, inputs, portfolio, T0 } from "./helpers";

const closingFills = (n: number, closedPnl = "1") =>
  Array.from({ length: n }, (_, i) => fill({ closedPnl, time: T0 + i }));

/** 60 days, one reading every 10 days: +10%, −20%, +5%, +5%, +5%, +5%. */
const sixtyDays = () =>
  portfolio([
    [T0, 1000, 0],
    [T0 + 10 * DAY, 1100, 100],
    [T0 + 20 * DAY, 880, -120],
    [T0 + 30 * DAY, 924, -76],
    [T0 + 40 * DAY, 970.2, -29.8],
    [T0 + 50 * DAY, 1018.71, 18.71],
    [T0 + 60 * DAY, 1069.6455, 69.6455],
  ]);
const btc = candles(
  T0 - 2 * DAY,
  Array.from({ length: 64 }, (_, i) => 100 + i),
);

describe("rounding and canonical JSON", () => {
  it("rounds to 6 decimals and turns negative zero into zero", () => {
    expect(round6(0.1234564)).toBe(0.123456);
    expect(round6(0.1234566)).toBe(0.123457);
    expect(Object.is(round6(-0.0000001), 0)).toBe(true);
    expect(Object.is(round6(-0), 0)).toBe(true);
  });

  it("sorts keys by code point at every level and writes no whitespace", () => {
    expect(canonicalJson({ b: 1, a: { d: [3, { z: 1, y: null }], c: "x" }, B: true })).toBe(
      '{"B":true,"a":{"c":"x","d":[3,{"y":null,"z":1}]},"b":1}',
    );
  });

  it("orders by code point, not UTF-16 unit", () => {
    // U+FF5E sorts before U+1F600 by code point, after it by UTF-16 unit.
    expect(compareCodePoints("\u{FF5E}", "\u{1F600}")).toBeLessThan(0);
    expect(compareCodePoints("a", "ab")).toBeLessThan(0);
    expect(compareCodePoints("a", "a")).toBe(0);
  });

  it("omits undefined properties, keeps strings raw, and refuses non-finite numbers", () => {
    expect(canonicalJson({ a: undefined, b: "0.10" })).toBe('{"b":"0.10"}');
    expect(canonicalJson(-0)).toBe("0");
    expect(() => canonicalJson({ a: Number.NaN })).toThrow();
    expect(() => canonicalJson(Number.POSITIVE_INFINITY)).toThrow();
  });

  it("hashes with SHA-256", () => {
    expect(sha256Hex("")).toBe("e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855");
    expect(sha256Hex("abc")).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    );
  });
});

describe("shortRecordReasons", () => {
  it("is short under 30 days or under 20 closing fills", () => {
    expect(shortRecordReasons(30, 20)).toEqual([]);
    expect(shortRecordReasons(29.999999, 20)).toEqual(["under_30_days"]);
    expect(shortRecordReasons(30, 19)).toEqual(["under_20_closing_fills"]);
    expect(shortRecordReasons(1, 0)).toEqual(["under_30_days", "under_20_closing_fills"]);
    expect(shortRecordReasons(null, 50)).toEqual(["under_30_days"]);
  });
});

describe("buildReport", () => {
  it("assembles every figure for a plain record", () => {
    const report = buildReport(
      inputs({ portfolio: sixtyDays(), fills: closingFills(25), btcCandles: btc }),
    );
    expect(report.schemaVersion).toBe(8);
    expect(report.methodVersion).toBe("2.6.0");
    expect(report.asOf).toBe(T0 + 60 * DAY);
    expect(report.subject).toEqual({
      address: "0x00000000000000000000000000000000000000aa",
      kind: "account",
      vault: null,
    });
    expect(report.record).toEqual({
      start: T0,
      end: T0 + 60 * DAY,
      days: 60,
      readings: 7,
      medianGapHours: 240,
      maxGapHours: 240,
      dailyResolutionFrom: T0 + 60 * DAY,
      includesBtcFall20: false,
      shortRecord: false,
      shortRecordReasons: [],
      pnlBeforeStartUsd: 0,
      pnlSkippedUsd: 0,
    });
    // 1.1 × 0.8 × 1.05⁴ = 1.0696455
    expect(report.figures.return).toBe(0.069646);
    expect(report.figures.profitUsd).toBe(69.6455);
    expect(report.figures.worstDrop).toBe(0.2);
    expect(report.figures.daysUnderwater).toBe(50); // peak at day 10, never regained 1.1
    expect(report.figures.worstPeriod).toEqual({
      value: -0.2,
      from: T0 + 10 * DAY,
      to: T0 + 20 * DAY,
    });
    expect(report.figures.riskAdjustedReturn).toBe(0.348228);
    // BTC: start priced at the candle closing just before T0 (101), end at 161.
    expect(report.figures.btcReturn).toBe(round6(161 / 101 - 1));
    expect(report.figures.vsBtc).toBe(round6(0.0696455 - (161 / 101 - 1)));
    expect(report.figures.worstWeek).toBeNull();
    expect(report.flags).toEqual([{ code: "worst_week_not_available" }]);
    expect(report.verdict.templateId).toBe("gain_behind_btc");
    expect(report.series.readings[0]).toEqual([T0, "1000", 0, 1]);
    expect(report.series.readings[6]).toEqual([T0 + 60 * DAY, "1069.6455", 69.6455, 1.069646]);
    expect(report.series.btcDailyCloses[0]).toEqual([T0 - 1, "101"]);
    expect(report.series.btcDailyCloses).toHaveLength(61);
  });

  it("puts PnL from before the first positive reading in profit but not in the return (ADR 0016)", () => {
    const report = buildReport(
      inputs({
        portfolio: portfolio([
          [T0, "0.0", "0.0"], // zero anchor
          [T0 + DAY, 1000, 250], // 250 made before any positive reading
          [T0 + 40 * DAY, 1100, 350], // +10%
        ]),
      }),
    );
    expect(report.figures.profitUsd).toBe(350);
    expect(report.figures.return).toBe(0.1);
    expect(report.record.start).toBe(T0 + DAY);
    expect(report.series.readings).toHaveLength(2);
    expect(report.record.pnlBeforeStartUsd).toBe(250);
  });

  describe("profit or loss outside the return (ADR 0037)", () => {
    /** A zero anchor, then a first reading of 1,000 that already carries `early` of PnL, then +10%. */
    const withEarlyPnl = (early: number) =>
      buildReport(
        inputs({
          portfolio: portfolio([
            [T0, "0.0", "0.0"],
            [T0 + DAY, 1000, early],
            [T0 + 40 * DAY, 1100, early + 100],
          ]),
        }),
      );
    const codes = (report: ReturnType<typeof buildReport>) => report.flags.map((f) => f.code);

    it("flags PnL before the first reading above 20% of that reading's value, gain or loss", () => {
      expect(codes(withEarlyPnl(250))).toContain("pnl_before_record");
      expect(codes(withEarlyPnl(-250))).toContain("pnl_before_record");
      expect(withEarlyPnl(-250).record.pnlBeforeStartUsd).toBe(-250);
    });

    it("does not flag at exactly 20%, or with none", () => {
      expect(codes(withEarlyPnl(200))).not.toContain("pnl_before_record");
      expect(codes(withEarlyPnl(-200))).not.toContain("pnl_before_record");
      expect(codes(withEarlyPnl(200.01))).toContain("pnl_before_record");
      expect(codes(withEarlyPnl(0))).not.toContain("pnl_before_record");
    });

    /** 1,000 at the start; emptied; `gain` of PnL lands in a step with nothing at work. */
    const withSkippedPnl = (gain: number) =>
      buildReport(
        inputs({
          portfolio: portfolio([
            [T0, 1000, 0],
            [T0 + DAY, "0.0", 10],
            [T0 + 2 * DAY, "0.0", 10 + gain], // nothing at work: skipped
            [T0 + 3 * DAY, 1000, 10 + gain],
            [T0 + 40 * DAY, 1100, 110 + gain],
          ]),
          ledger: [
            { time: T0 + DAY, hash: "0x1", delta: { type: "withdraw", usdc: "1010" } },
            { time: T0 + 2 * DAY, hash: "0x2", delta: { type: "withdraw", usdc: String(gain) } },
            { time: T0 + 3 * DAY, hash: "0x3", delta: { type: "deposit", usdc: "1000" } },
          ],
        }),
      );

    it("flags PnL in the skipped steps above 20% of the first reading's value", () => {
      const over = withSkippedPnl(300);
      expect(over.record.pnlSkippedUsd).toBe(300);
      expect(codes(over)).toContain("pnl_in_skipped_steps");
      expect(codes(over)).not.toContain("pnl_before_record");
      expect(over.figures.return).not.toBeNull();

      const under = withSkippedPnl(150);
      expect(under.record.pnlSkippedUsd).toBe(150);
      expect(codes(under)).toContain("steps_skipped_low_capital");
      expect(codes(under)).not.toContain("pnl_in_skipped_steps");
    });

    it("has neither amount when there is no record", () => {
      const report = buildReport(inputs({ portfolio: portfolio([[T0, "0.0", "0.0"]]) }));
      expect(report.record.pnlBeforeStartUsd).toBeNull();
      expect(report.record.pnlSkippedUsd).toBeNull();
      expect(codes(report)).not.toContain("pnl_before_record");
    });

    it("adds the dollar line to the verdict when return and profit disagree in sign", () => {
      const report = withEarlyPnl(-6773);
      expect(report.figures.return).toBe(0.1);
      expect(report.figures.profitUsd).toBe(-6673);
      expect(report.verdict.dollarLineId).toBe("dollar_loss");
      expect(report.verdict.text).toContain("In dollars it lost $6,673");
      expect(withEarlyPnl(250).verdict.dollarLineId).toBeNull();
    });
  });

  it("computes worst week inside the daily-resolution span only", () => {
    const rows: Array<[number, number, number]> = [
      [T0, 1000, 0],
      [T0 + 14 * DAY, 500, -500], // −50%, outside the daily span
    ];
    let pnl = -500;
    for (let d = 15; d <= 30; d += 1) {
      pnl += d === 25 ? -50 : 5; // one −10% day inside the span (on 500), small gains otherwise
      rows.push([T0 + d * DAY, 500, pnl]);
    }
    const report = buildReport(inputs({ portfolio: portfolio(rows), btcCandles: btc }));
    expect(report.record.dailyResolutionFrom).toBe(T0 + 14 * DAY);
    expect(report.figures.worstDrop).toBeGreaterThan(0.5);
    const week = report.figures.worstWeek!;
    expect(week.from).toBeGreaterThanOrEqual(T0 + 14 * DAY);
    expect(week.to - week.from).toBe(7 * DAY);
    expect(week.value).toBeGreaterThan(-0.1);
    expect(week.value).toBeLessThan(-0.03);
    expect(report.flags.map((f) => f.code)).not.toContain("worst_week_not_available");
  });

  it("flags skipped and floored steps with their counts", () => {
    const report = buildReport(
      inputs({
        portfolio: portfolio([
          [T0, 1000, 0],
          [T0 + DAY, "0.0", 10], // +1%, then everything withdrawn at the reading
          [T0 + 2 * DAY, "0.0", 10], // nothing at work: skipped
          [T0 + 3 * DAY, 1000, -5000], // 5,010 lost on the 3,005 at work: floored
          [T0 + 40 * DAY, 1000, -4900],
        ]),
        ledger: [
          { time: T0 + DAY, hash: "0x1", delta: { type: "withdraw", usdc: "1010" } },
          { time: T0 + 2.5 * DAY, hash: "0x2", delta: { type: "deposit", usdc: "6010" } },
        ],
      }),
    );
    expect(report.flags).toEqual(
      expect.arrayContaining([
        { code: "steps_skipped_low_capital", count: 1 },
        { code: "step_floored", count: 1 },
      ]),
    );
    // ADR 0018: a floored record has no return-index figures, but keeps what is still true.
    expect(report.flags.map((f) => f.code)).toContain("not_computable");
    expect(report.flags.map((f) => f.code)).not.toContain("worst_week_not_available");
    expect(report.figures).toEqual({
      return: null,
      profitUsd: -4900,
      btcReturn: 0,
      vsBtc: null,
      worstDrop: null,
      daysUnderwater: null,
      worstWeek: null,
      worstPeriod: null,
      riskAdjustedReturn: null,
    });
    expect(report.record).toMatchObject({ start: T0, end: T0 + 40 * DAY, days: 40, readings: 5 });
    // The readings stay in the file, so the floored step can be seen.
    expect(report.series.readings.map((row) => row[3])).toEqual([1, 1.01, 1.01, 0, 0]);
    expect(report.verdict.templateId).toBe("floored");
  });

  it("has a null ratio and a flag when the record never fell", () => {
    const report = buildReport(inputs());
    expect(report.figures.worstDrop).toBe(0);
    expect(report.figures.daysUnderwater).toBe(0);
    expect(report.figures.riskAdjustedReturn).toBeNull();
    expect(report.flags.map((f) => f.code)).toContain("zero_worst_drop");
  });

  it("marks a short record with its reasons and uses the short-record verdict", () => {
    const young = buildReport(inputs({ fills: closingFills(25) }));
    expect(young.record.shortRecord).toBe(true);
    expect(young.record.shortRecordReasons).toEqual(["under_30_days"]);
    expect(young.verdict.templateId).toBe("short_record_gain");

    const fewTrades = buildReport(
      inputs({ portfolio: sixtyDays(), fills: closingFills(19), btcCandles: btc }),
    );
    expect(fewTrades.record.shortRecordReasons).toEqual(["under_20_closing_fills"]);
    // Figures are still shown.
    expect(fewTrades.figures.return).toBe(0.069646);
  });

  it("is not computable when no reading has a positive account value, and says so", () => {
    const report = buildReport(
      inputs({
        portfolio: portfolio([
          [T0, "0.0", "0.0"],
          [T0 + DAY, "0.0", "0.0"],
        ]),
      }),
    );
    expect(report.figures).toEqual({
      return: null,
      profitUsd: 0,
      btcReturn: null,
      vsBtc: null,
      worstDrop: null,
      daysUnderwater: null,
      worstWeek: null,
      worstPeriod: null,
      riskAdjustedReturn: null,
    });
    expect(report.record).toMatchObject({
      start: null,
      end: null,
      days: null,
      readings: 0,
      shortRecord: true,
    });
    expect(report.flags.map((f) => f.code)).toContain("not_computable");
    expect(report.verdict.templateId).toBe("not_computable");
    expect(report.series).toEqual({ readings: [], btcDailyCloses: [] });
    expect(report.asOf).toBe(T0 + DAY);
  });

  it("is not computable with a single positive reading", () => {
    const report = buildReport(
      inputs({
        portfolio: portfolio([
          [T0, "0.0", "0.0"],
          [T0 + DAY, 500, 0],
        ]),
      }),
    );
    expect(report.figures.return).toBeNull();
    expect(report.flags.map((f) => f.code)).toContain("not_computable");
  });

  it("has null BTC figures and a flag when no candle had closed by the record start", () => {
    const report = buildReport(inputs({ btcCandles: candles(T0 + 10 * DAY, [100, 100]) }));
    expect(report.figures.btcReturn).toBeNull();
    expect(report.figures.vsBtc).toBeNull();
    expect(report.record.includesBtcFall20).toBeNull();
    expect(report.flags.map((f) => f.code)).toContain("btc_not_available");
    expect(report.series.btcDailyCloses).toEqual([]);
  });

  it("carries trade figures, the fill coverage and the trade flags", () => {
    const report = buildReport(
      inputs({
        fills: [
          fill({ time: T0 + 1, closedPnl: "0.0", fee: "1", startPosition: "2.0", coin: "ETH" }),
          fill({ time: T0 + 2, closedPnl: "-10", fee: "1.5" }),
          fill({ time: T0 + 3, closedPnl: "4", fee: "0.1", feeToken: "HYPE" }),
        ],
        fillsComplete: false,
      }),
    );
    expect(report.trades).toEqual({
      fillsCount: 3,
      fillsCapped: true,
      fillsFrom: T0 + 1,
      fillsTo: T0 + 3,
      closingFills: 2,
      winRate: 0.5,
      luckCheck: null,
      feesUsd: 2.5,
      feesOtherTokensUsd: 0,
      feesOtherTokensFillCount: 0,
      // A perp fill with a fee in a token that is not a dollar token: not valued (ADR 0033).
      feesUnconvertedFillCount: 1,
    });
    expect(report.flags).toEqual(
      expect.arrayContaining([
        { code: "fills_capped" },
        { code: "fills_start_mid_position", count: 1 },
        { code: "no_positive_closed_pnl" },
      ]),
    );
    expect(report.reconciliation).toEqual({
      status: "not_checked",
      expectedUsd: null,
      observedUsd: null,
    });
  });

  it("flags missing closing fills", () => {
    const codes = buildReport(inputs()).flags.map((f) => f.code);
    expect(codes).toEqual(expect.arrayContaining(["no_closing_fills", "no_positive_closed_pnl"]));
  });

  it("records reconciliation numbers but always reports not_checked (ADR 0017)", () => {
    const report = buildReport(
      inputs({
        fills: [fill({ time: T0, closedPnl: "100", fee: "3" })],
        funding: [fundingItem(T0 + 5, "-2")],
      }),
    );
    expect(report.reconciliation).toEqual({
      status: "not_checked",
      expectedUsd: 95,
      observedUsd: 100,
    });
  });

  it("reports a skipped stitch window", () => {
    const report = buildReport(
      inputs({
        portfolio: portfolio(
          [
            [T0, 1000, 0],
            [T0 + DAY, 1100, 100],
          ],
          { week: [[T0 + DAY - 5, 1100, 0]] },
        ),
      }),
    );
    expect(report.flags).toContainEqual({ code: "stitch_window_skipped", window: "week" });
  });

  it("describes a vault and lower-cases its leader", () => {
    const report = buildReport(
      inputs({
        kind: "vault",
        role: { role: "vault" },
        vault: {
          name: "A Vault",
          vaultAddress: "0x00000000000000000000000000000000000000aa",
          leader: "0xABCDEF0000000000000000000000000000000001",
          description: "text",
        },
      }),
    );
    expect(report.subject.kind).toBe("vault");
    expect(report.subject.vault).toEqual({
      name: "A Vault",
      leader: "0xabcdef0000000000000000000000000000000001",
      description: "text",
      // No follower list in these inputs: missing, not zero (ADR 0032).
      followers: null,
      followersCapped: false,
    });
  });

  it("sorts flags by code, then by window, and uses only known codes", () => {
    const report = buildReport(
      inputs({
        portfolio: portfolio(
          [
            [T0, 1000, 0],
            [T0 + DAY, 1100, 100],
          ],
          { week: [[T0 + 5, 1, 0]], day: [[T0 + 6, 1, 0]], month: [[T0 + 7, 1, 0]] },
        ),
      }),
    );
    const codes = report.flags.map((f) => f.code);
    expect(codes).toEqual([...codes].sort());
    expect(
      report.flags.filter((f) => f.code === "stitch_window_skipped").map((f) => f.window),
    ).toEqual(["day", "month", "week"]);
    for (const code of codes) expect(FLAG_CODES).toContain(code);
  });
});

describe("determinism and hashes", () => {
  const build = () => inputs({ portfolio: sixtyDays(), fills: closingFills(25), btcCandles: btc });

  it("gives byte-identical reports for equal inputs", () => {
    const original = build();
    const first = serializeReport(buildReport(original));
    const second = serializeReport(
      buildReport(JSON.parse(JSON.stringify(original)) as typeof original),
    );
    expect(second).toBe(first);
    expect(hashReport(second)).toBe(hashReport(first));
    expect(hashReport(first)).toMatch(/^[0-9a-f]{64}$/);
  });

  it("does not depend on the key order of the inputs", () => {
    const original = build();
    const reversed = Object.fromEntries(Object.entries(original).reverse()) as typeof original;
    expect(hashInputs(reversed)).toBe(hashInputs(original));
    expect(serializeReport(buildReport(reversed))).toBe(serializeReport(buildReport(original)));
  });

  it("covers the ledger in the inputs hash; it dates money that moved, and changes nothing else (ADR 0023, ADR 0026)", () => {
    const original = build();
    const withLedger = {
      ...original,
      ledger: [{ time: 1, hash: "0xabc", delta: { type: "deposit", usdc: "250.5" } }],
    };
    expect(hashInputs(withLedger)).not.toBe(hashInputs(original));
    expect(hashInputs({ ...original, ledgerComplete: false })).not.toBe(hashInputs(original));
    // No money moves in this record after its start, so an event from before it changes no figure.
    const [before, after] = [buildReport(original), buildReport(withLedger)];
    expect(after.figures).toEqual(before.figures);
    expect(after.trades).toEqual(before.trades);
    expect(after.verdict).toEqual(before.verdict);
    expect(after.timeline.events).toEqual([[1, "deposit", "deposit", 250.5]]);
  });

  it("changes the inputs hash and the report hash when one raw value changes", () => {
    const original = build();
    const changed = { ...original, fills: [...original.fills] };
    changed.fills[0] = { ...changed.fills[0]!, fee: "0.000001" };
    expect(hashInputs(changed)).not.toBe(hashInputs(original));
    expect(hashReport(serializeReport(buildReport(changed)))).not.toBe(
      hashReport(serializeReport(buildReport(original))),
    );
  });

  it("serialises canonically: sorted keys, no whitespace, no wall-clock field, parseable", () => {
    const text = serializeReport(buildReport(build()));
    expect(text).not.toMatch(/\s"|:\s|,\s\S*"/);
    expect(text.startsWith('{"asOf":')).toBe(true);
    const parsed = JSON.parse(text) as Record<string, unknown>;
    expect(Object.keys(parsed)).toEqual([...Object.keys(parsed)].sort());
    expect(text).not.toMatch(/generatedAt|createdAt|timestamp/i);
    expect(canonicalJson(parsed)).toBe(text);
  });

  it("does not mutate its inputs", () => {
    const original = build();
    const before = JSON.stringify(original);
    buildReport(original);
    expect(JSON.stringify(original)).toBe(before);
  });
});
