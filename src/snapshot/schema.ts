import { z } from "zod";
import type { Leaderboard } from "@/engine/leaderboard";

/** The shapes of the two snapshot files the site reads (spec 06.2, 06.3). */

const sha256 = z.string().regex(/^[0-9a-f]{64}$/);
const address = z.string().regex(/^0x[0-9a-f]{40}$/);
const figure = z.number().nullable();

export const currentSchema = z.strictObject({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  leaderboardSha256: sha256,
});

/** carried.json: the addresses whose report came from an earlier copy (ADR 0038). */
export const carriedSchema = z.strictObject({
  carried: z
    .array(
      z.strictObject({
        address,
        fromDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        code: z.enum(["rate_limited", "upstream_error"]),
      }),
    )
    .min(1),
});

export const leaderboardRowSchema = z.strictObject({
  rank: z.number().int().positive().nullable(),
  unrankedReason: z
    .enum(["not_computable", "short_record", "pnl_outside_return", "zero_worst_drop"])
    .nullable(),
  address,
  name: z.string().min(1),
  kind: z.enum(["account", "vault"]),
  // The source becomes a link on the site, so it must be an https URL here too.
  aiClaim: z
    .strictObject({ source: z.string().startsWith("https://"), claimedBy: z.string().min(1) })
    .nullable(),
  reportSha256: sha256,
  asOf: z.number().int(),
  return: figure,
  worstDrop: figure,
  riskAdjustedReturn: figure,
  vsBtc: figure,
  recordDays: figure,
});

export const leaderboardSchema = z.strictObject({
  schemaVersion: z.number().int(),
  methodVersion: z.string(),
  snapshotDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  listed: z.number().int().nonnegative(),
  rows: z.array(leaderboardRowSchema),
});

// The schema and the engine's type must describe the same file.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : never) : never;
export const _leaderboardShapeCheck: Same<z.infer<typeof leaderboardSchema>, Leaderboard> = true;
