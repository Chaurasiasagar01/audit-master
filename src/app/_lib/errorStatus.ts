import type { AuditErrorCode } from "@/hyperliquid/errors";

/** HTTP status of each error code on the API route (spec 05.6) [Proposed]. */
export const ERROR_STATUS: Record<AuditErrorCode, number> = {
  invalid_address: 400,
  agent_wallet: 422,
  no_history: 404,
  rate_limited: 503,
  upstream_error: 502,
  too_many_audits: 429,
};
