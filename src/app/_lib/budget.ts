import { createWeightBudget, RATE_LIMIT_WEIGHT_PER_MINUTE } from "@/hyperliquid/budget";
import { processWide } from "./processWide";

/**
 * The one allowance of Hyperliquid rate-limit weight for everything this
 * server process sends: visitors' audits and the leaderboard's (ADR 0027).
 *
 * Kept process-wide, not as plain module state: pages and route handlers
 * are bundled apart and would each have their own (see ./processWide.ts).
 * Two function instances still each have their own, and a new instance
 * starts with a full one. It keeps one instance from spending more than
 * Hyperliquid allows; it is not a limit on visitors.
 */
export const siteBudget = processWide("siteBudget", () =>
  createWeightBudget({ perMinute: RATE_LIMIT_WEIGHT_PER_MINUTE }),
);
