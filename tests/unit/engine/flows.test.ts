import { describe, expect, it } from "vitest";
import { ledgerFlows } from "@/engine/flows";
import type { LedgerItem } from "@/engine/inputs";

const ME = "0x00000000000000000000000000000000000000aa";
const OTHER = "0x00000000000000000000000000000000000000bb";

const item = (time: number, delta: LedgerItem["delta"]): LedgerItem => ({
  time,
  hash: `0x${time}`,
  delta,
});

describe("ledgerFlows", () => {
  it("signs deposits, withdrawals and transfers from the subject's side", () => {
    expect(
      ledgerFlows(
        [
          item(1, { type: "deposit", usdc: "100.5" }),
          item(2, { type: "withdraw", usdc: "40", fee: "1" }),
          item(3, { type: "send", usdcValue: "7", user: OTHER, destination: ME }),
          item(4, { type: "internalTransfer", usdc: "8", user: ME, destination: OTHER }),
        ],
        ME,
      ),
    ).toEqual([
      { t: 1, usd: 100.5 },
      { t: 2, usd: -40 },
      { t: 3, usd: 7 },
      { t: 4, usd: -8 },
    ]);
  });

  it("reads a vault's own ledger as its followers' money, creation and final payout included", () => {
    expect(
      ledgerFlows(
        [
          item(1, { type: "vaultCreate", usdc: "250.0", vault: ME, fee: "0.0" }),
          item(2, { type: "vaultDeposit", usdc: "1000", vault: ME }),
          item(3, {
            type: "vaultWithdraw",
            vault: ME,
            user: OTHER,
            requestedUsd: "110",
            netWithdrawnUsd: "100",
          }),
          item(4, { type: "vaultDistribution", usdc: "44.361994", vault: ME }),
        ],
        ME,
      ),
    ).toEqual([
      { t: 1, usd: 250 },
      { t: 2, usd: 1000 },
      { t: 3, usd: -100 },
      { t: 4, usd: -44.361994 },
    ]);
  });

  it("reads the same types on an account's ledger the other way round", () => {
    expect(
      ledgerFlows(
        [
          item(1, { type: "vaultCreate", usdc: "250.0", vault: OTHER }),
          item(2, { type: "vaultDeposit", usdc: "1000", vault: OTHER }),
          item(3, { type: "vaultWithdraw", vault: OTHER, user: ME, netWithdrawnUsd: "100" }),
          item(4, { type: "vaultDistribution", usdc: "44", vault: OTHER }),
        ],
        ME,
      ).map((flow) => flow.usd),
    ).toEqual([-250, -1000, 100, 44]);
  });

  it("leaves out what moves no money across the subject's edge, and what has no amount", () => {
    expect(
      ledgerFlows(
        [
          item(1, { type: "accountClassTransfer", usdc: "500", toPerp: true }),
          item(2, { type: "liquidation", liquidatedNtlPos: "900" }),
          item(3, { type: "spotTransfer", usdcValue: "5", user: ME, destination: ME }),
          item(4, { type: "deposit" }),
          item(5, { type: "deposit", usdc: "0.0" }),
          item(6, { type: "somethingNew", usdc: "12" }),
        ],
        ME,
      ),
    ).toEqual([]);
  });

  it("is ascending by time and keeps the ledger's order within one time", () => {
    expect(
      ledgerFlows(
        [
          item(9, { type: "deposit", usdc: "3" }),
          item(5, { type: "deposit", usdc: "1" }),
          item(5, { type: "withdraw", usdc: "2" }),
        ],
        ME,
      ),
    ).toEqual([
      { t: 5, usd: 1 },
      { t: 5, usd: -2 },
      { t: 9, usd: 3 },
    ]);
  });
});
