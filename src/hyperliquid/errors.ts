/**
 * Errors the fetch layer can raise. The codes are the API route's error
 * codes from spec 05.6 [Proposed].
 *
 * `too_many_audits` is the one the fetch layer never raises: the site
 * answers it itself, before Hyperliquid is called, to a visitor who has
 * started too many new audits (ADR 0028).
 */
export type AuditErrorCode =
  | "invalid_address"
  | "agent_wallet"
  | "no_history"
  | "rate_limited"
  | "upstream_error"
  | "too_many_audits";

export type AuditErrorDetails = {
  /** For `agent_wallet`: the master account, when the API names it. */
  master?: string;
  /**
   * What went wrong, for logs. Never shown to visitors as is. On `rate_limited`
   * it is `budget` when the site held the request back itself (ADR 0027).
   */
  reason?: string;
  /** For `upstream_error`: the HTTP status, when there was one. */
  status?: number;
  /** The request type that failed. */
  requestType?: string;
};

export class AuditError extends Error {
  readonly code: AuditErrorCode;
  readonly details: AuditErrorDetails;

  constructor(code: AuditErrorCode, message: string, details: AuditErrorDetails = {}) {
    super(message);
    this.name = "AuditError";
    this.code = code;
    this.details = details;
  }
}

export function isAuditError(value: unknown): value is AuditError {
  return value instanceof AuditError;
}
