import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import type { z } from "zod";
import {
  candlesSchema,
  decimalString,
  fillsSchema,
  fundingSchema,
  ledgerSchema,
  portfolioSchema,
  userRoleSchema,
  vaultDetailsSchema,
} from "@/hyperliquid/schemas";
import { RESPONSES_DIR } from "../fixtures/replay";

const schemaByType: Record<string, z.ZodType> = {
  portfolio: portfolioSchema,
  vaultDetails: vaultDetailsSchema,
  userFillsByTime: fillsSchema,
  userFunding: fundingSchema,
  userNonFundingLedgerUpdates: ledgerSchema,
  candleSnapshot: candlesSchema,
  userRole: userRoleSchema,
};

type Recording = { request: { type: string }; response: unknown };
const recordings = readdirSync(RESPONSES_DIR).map((file) => ({
  file,
  ...(JSON.parse(readFileSync(path.join(RESPONSES_DIR, file), "utf8")) as Recording),
}));

const point = (t: number, v = "1.0"): [number, string] => [t, v];
const window = (times: number[], pnlTimes = times) => ({
  accountValueHistory: times.map((t) => point(t)),
  pnlHistory: pnlTimes.map((t) => point(t, "0.0")),
  vlm: "0.0",
});
const portfolio = (overrides: Record<string, unknown> = {}) =>
  Object.entries({
    day: window([1, 2]),
    week: window([1, 2]),
    month: window([1, 2]),
    allTime: window([1, 2]),
    ...overrides,
  }).filter(([, w]) => w !== undefined);

describe("contract: recorded responses", () => {
  it("covers all seven request types", () => {
    expect([...new Set(recordings.map((r) => r.request.type))].sort()).toEqual(
      Object.keys(schemaByType).sort(),
    );
  });

  it.each(recordings.map((r) => [r.file, r] as const))("%s parses", (_file, recording) => {
    const schema = schemaByType[recording.request.type];
    expect(schema).toBeDefined();
    const parsed = schema!.safeParse(recording.response);
    expect(parsed.error?.issues).toBeUndefined();
    // Loose objects: parsing passes every field through, so the raw inputs stay raw.
    // The one exception is the portfolio, which keeps only the stitched windows (ADR 0034).
    const stitched = (windows: [string, unknown][]) =>
      windows.filter(([name]) => !name.startsWith("perp"));
    const response = recording.response as unknown;
    const expected =
      recording.request.type === "portfolio"
        ? stitched(response as [string, unknown][])
        : recording.request.type === "vaultDetails"
          ? {
              ...(response as object),
              portfolio: stitched((response as { portfolio: [string, unknown][] }).portfolio),
            }
          : response;
    expect(parsed.data).toEqual(expected);
  });
});

describe("schemas fail loudly on a mismatch", () => {
  it("accepts plain decimals only", () => {
    for (const ok of ["0.0", "-12.5", "42", "1797745395971.000001"]) {
      expect(decimalString.safeParse(ok).success).toBe(true);
    }
    for (const bad of ["", "NaN", "1e5", "1,000", " 1", "--1", ".5", "Infinity", 1]) {
      expect(decimalString.safeParse(bad).success).toBe(false);
    }
  });

  it("accepts a well-formed portfolio", () => {
    expect(portfolioSchema.safeParse(portfolio()).success).toBe(true);
  });

  it("keeps the four stitched windows, in the order returned, and drops the rest", () => {
    const answer = [
      ["day", window([1, 2])],
      ["perpDay", window([1, 2])],
      ["week", window([1, 2])],
      ["month", window([1, 2])],
      ["allTime", window([1, 2])],
      ["perpAllTime", window([1, 2])],
    ];
    const parsed = portfolioSchema.parse(answer);
    expect(parsed.map(([name]) => name)).toEqual(["day", "week", "month", "allTime"]);
  });

  it("rejects a portfolio with a missing or repeated window", () => {
    expect(portfolioSchema.safeParse(portfolio({ week: undefined })).success).toBe(false);
    expect(portfolioSchema.safeParse([...portfolio(), ["day", window([1])]]).success).toBe(false);
  });

  it("rejects a window whose two series disagree on timestamps or length", () => {
    expect(portfolioSchema.safeParse(portfolio({ allTime: window([1, 2], [1, 3]) })).success).toBe(
      false,
    );
    expect(portfolioSchema.safeParse(portfolio({ allTime: window([1, 2], [1]) })).success).toBe(
      false,
    );
  });

  it("rejects an allTime window with no readings; a finer window may be empty", () => {
    expect(portfolioSchema.safeParse(portfolio({ allTime: window([]) })).success).toBe(false);
    expect(portfolioSchema.safeParse(portfolio({ day: window([]) })).success).toBe(true);
  });

  it("rejects a window whose timestamps do not increase", () => {
    expect(portfolioSchema.safeParse(portfolio({ month: window([2, 2]) })).success).toBe(false);
  });

  it("rejects a number where a decimal string is expected", () => {
    const bad = portfolio({ day: { ...window([1]), accountValueHistory: [[1, 5]] } });
    expect(portfolioSchema.safeParse(bad).success).toBe(false);
  });

  it("requires the fill fields the figures use and treats builderFee as optional", () => {
    const fill = recordings.find(
      (r) => r.request.type === "userFillsByTime" && (r.response as unknown[]).length > 0,
    );
    const first = (fill!.response as Array<Record<string, unknown>>)[0]!;
    expect(first.builderFee).toBeUndefined();
    expect(fillsSchema.safeParse([{ ...first, builderFee: "0.01" }]).success).toBe(true);
    for (const field of ["closedPnl", "fee", "feeToken", "time", "tid"]) {
      const { [field]: _removed, ...rest } = first;
      expect(fillsSchema.safeParse([rest]).success).toBe(false);
    }
  });

  it("rejects candles out of order", () => {
    const candle = (t: number) => ({ t, T: t + 1, o: "1", h: "1", l: "1", c: "1" });
    expect(candlesSchema.safeParse([candle(1), candle(2)]).success).toBe(true);
    expect(candlesSchema.safeParse([candle(2), candle(1)]).success).toBe(false);
  });

  it("parses every userRole shape observed", () => {
    const master = "0x85ecf584f25db6f146718b86d493e33c5af72052";
    for (const role of [
      { role: "user" },
      { role: "vault" },
      { role: "missing" },
      { role: "agent", data: { user: master } },
      { role: "subAccount", data: { master } },
    ]) {
      expect(userRoleSchema.safeParse(role).success).toBe(true);
    }
    expect(
      userRoleSchema.safeParse({ role: "agent", data: { user: "not-an-address" } }).success,
    ).toBe(false);
    expect(userRoleSchema.safeParse({}).success).toBe(false);
  });

  it("takes a vault with or without a follower list, and refuses a malformed one (ADR 0032)", () => {
    const vault = {
      name: "V",
      vaultAddress: "0x00000000000000000000000000000000000000aa",
      leader: "0x00000000000000000000000000000000000000bb",
      description: "",
      portfolio: portfolio(),
    };
    expect(vaultDetailsSchema.safeParse(vault).success).toBe(true);
    const rows = [
      { user: "Leader", vaultEquity: "10.0", daysFollowing: 3 },
      { user: "0x00000000000000000000000000000000000000cc", vaultEquity: "0.0" },
    ];
    const parsed = vaultDetailsSchema.safeParse({ ...vault, followers: rows });
    expect(parsed.success).toBe(true);
    // Fields the count does not use are kept, so the raw inputs stay raw.
    expect(parsed.data?.followers?.[0]).toMatchObject({ daysFollowing: 3 });
    expect(
      vaultDetailsSchema.safeParse({ ...vault, followers: [{ user: "Leader", vaultEquity: 10 }] })
        .success,
    ).toBe(false);
  });
});
