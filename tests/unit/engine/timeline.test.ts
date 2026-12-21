import { describe, expect, it } from "vitest";
import { TIMELINE_EVENTS_MAX } from "@/engine/constants";
import type { LedgerItem } from "@/engine/inputs";
import { buildTimeline, classify, TIMELINE_KINDS } from "@/engine/timeline";

const ME = "0x00000000000000000000000000000000000000aa";
const OTHER = "0x00000000000000000000000000000000000000bb";

const item = (time: number, delta: LedgerItem["delta"]): LedgerItem => ({
  time,
  hash: `0x${time}`,
  delta,
});

describe("classify (ADR 0023)", () => {
  it.each([
    [{ type: "deposit", usdc: "100.5" }, "deposit", 100.5],
    [{ type: "withdraw", usdc: "40.0", fee: "1.0" }, "withdrawal", 40],
    [
      { type: "liquidation", liquidatedNtlPos: "5000.0", accountValue: "10.0" },
      "liquidation",
      5000,
    ],
    [{ type: "send", user: OTHER, destination: ME, usdcValue: "12.0" }, "transfer_in", 12],
    [{ type: "send", user: ME, destination: OTHER, usdcValue: "12.0" }, "transfer_out", 12],
    [
      { type: "spotTransfer", user: ME, destination: OTHER, usdcValue: "26.786" },
      "transfer_out",
      26.786,
    ],
    [{ type: "internalTransfer", user: OTHER, destination: ME, usdc: "7.0" }, "transfer_in", 7],
    [{ type: "subAccountTransfer", user: ME, destination: OTHER, usdc: "9.0" }, "transfer_out", 9],
    [{ type: "vaultDeposit", vault: OTHER, usdc: "10.0" }, "vault_deposit", 10],
    [{ type: "vaultDeposit", vault: ME, usdc: "10.0" }, "follower_deposit", 10],
    [
      { type: "vaultWithdraw", vault: OTHER, netWithdrawnUsd: "616.4", requestedUsd: "617.3" },
      "vault_withdrawal",
      616.4,
    ],
    [
      { type: "vaultWithdraw", vault: ME, user: OTHER, requestedUsd: "617.3" },
      "follower_withdrawal",
      617.3,
    ],
    [{ type: "accountClassTransfer", usdc: "9999.59", toPerp: false }, "other", 9999.59],
    [{ type: "vaultCreate", vault: ME, usdc: "180000.0", fee: "10000.0" }, "other", 180000],
    [{ type: "cStakingTransfer", token: "HYPE", amount: "10.0", isDeposit: true }, "other", null],
    [{ type: "somethingNew" }, "other", null],
  ] as const)("%j is %s", (delta, kind, usd) => {
    expect(classify(item(1, { ...delta }), ME)).toEqual([kind, usd]);
  });

  it("compares addresses without regard to case", () => {
    const delta = { type: "send", user: OTHER, destination: ME.toUpperCase().replace("0X", "0x") };
    expect(classify(item(1, delta), ME)[0]).toBe("transfer_in");
  });

  it("a transfer that starts and ends at the subject is neither in nor out", () => {
    const delta = { type: "send", user: ME, destination: ME, usdcValue: "5.0" };
    expect(classify(item(1, delta), ME)).toEqual(["other", 5]);
  });

  it("an amount that is missing or not a plain decimal is null, never a guess", () => {
    for (const usdc of [undefined, 12, "1e5", "NaN", "", null]) {
      expect(classify(item(1, { type: "deposit", usdc }), ME)).toEqual(["deposit", null]);
    }
  });
});

describe("buildTimeline", () => {
  it("an empty ledger is an empty timeline with every total at zero", () => {
    const timeline = buildTimeline([], true, ME);
    expect(timeline).toMatchObject({
      eventsCount: 0,
      eventsFrom: null,
      eventsTo: null,
      eventsCapped: false,
      events: [],
    });
    expect(Object.keys(timeline.totals)).toEqual([...TIMELINE_KINDS]);
    for (const kind of TIMELINE_KINDS)
      expect(timeline.totals[kind]).toEqual({ count: 0, usd: null });
  });

  it("lists events in ledger order and totals them by kind, rounded to 6 decimals", () => {
    const timeline = buildTimeline(
      [
        item(10, { type: "deposit", usdc: "0.1" }),
        item(20, { type: "deposit", usdc: "0.2" }),
        item(30, { type: "withdraw", usdc: "50.0" }),
        item(40, { type: "deposit" }),
        item(50, { type: "liquidation", liquidatedNtlPos: "1234.5678901" }),
      ],
      true,
      ME,
    );
    expect(timeline.events).toEqual([
      [10, "deposit", "deposit", 0.1],
      [20, "deposit", "deposit", 0.2],
      [30, "withdrawal", "withdraw", 50],
      [40, "deposit", "deposit", null],
      [50, "liquidation", "liquidation", 1234.56789],
    ]);
    // 0.1 + 0.2 is 0.30000000000000004 before rounding. The amountless deposit is counted, not summed.
    expect(timeline.totals.deposit).toEqual({ count: 3, usd: 0.3 });
    expect(timeline.totals.withdrawal).toEqual({ count: 1, usd: 50 });
    expect(timeline.totals.liquidation).toEqual({ count: 1, usd: 1234.56789 });
    expect(timeline).toMatchObject({ eventsCount: 5, eventsFrom: 10, eventsTo: 50 });
  });

  it("a kind whose events carry no amount has a null total, not $0", () => {
    const timeline = buildTimeline(
      [item(1, { type: "cStakingTransfer", token: "HYPE", amount: "10.0" })],
      true,
      ME,
    );
    expect(timeline.totals.other).toEqual({ count: 1, usd: null });
  });

  it("keeps the latest events when there are more than the list holds; totals cover all", () => {
    const count = TIMELINE_EVENTS_MAX + 3;
    const ledger = Array.from({ length: count }, (_, i) =>
      item(i + 1, { type: "deposit", usdc: "1.0" }),
    );
    const timeline = buildTimeline(ledger, false, ME);
    expect(timeline.eventsCapped).toBe(true);
    expect(timeline.eventsCount).toBe(count);
    expect(timeline.events).toHaveLength(TIMELINE_EVENTS_MAX);
    expect(timeline.events[0]![0]).toBe(4);
    expect(timeline.events.at(-1)![0]).toBe(count);
    expect(timeline.totals.deposit).toEqual({ count, usd: count });
    expect(timeline).toMatchObject({ eventsFrom: 1, eventsTo: count, eventsGap: null });
  });

  it("names the stretch that was not read when the ledger came in two parts (ADR 0035)", () => {
    const ledger = [10, 20, 30, 1000, 1010].map((t) => item(t, { type: "deposit", usdc: "1.0" }));
    const timeline = buildTimeline(ledger, false, ME, 900);
    expect(timeline.eventsCapped).toBe(true);
    expect(timeline.eventsGap).toEqual([30, 900]);
    expect(timeline.totals.deposit.count).toBe(5);
    expect(timeline.events.at(-1)![0]).toBe(1010);
  });

  it("has no unread stretch for a complete ledger", () => {
    const ledger = [10, 20].map((t) => item(t, { type: "deposit", usdc: "1.0" }));
    expect(buildTimeline(ledger, true, ME).eventsGap).toBeNull();
    expect(buildTimeline(ledger, true, ME, 15).eventsGap).toBeNull();
  });
});
