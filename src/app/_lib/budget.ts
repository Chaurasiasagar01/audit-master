import { createWeightBudget, RATE_LIMIT_WEIGHT_PER_MINUTE } from "@/hyperliquid/budget";

/**
 * The one allowance of Hyperliquid rate-limit weight for everything this
 * server process sends: visitors' audits and the leaderboard's (ADR 0027).
 *
 * Module state, so it is shared by the requests one function instance is
 * serving and by nothing else. Two instances each have their own, and a
 * new instance starts with a full one. It keeps one instance from spending
 * more than Hyperliquid allows; it is not a limit on visitors.
 */
export const siteBudget = createWeightBudget({ perMinute: RATE_LIMIT_WEIGHT_PER_MINUTE });
