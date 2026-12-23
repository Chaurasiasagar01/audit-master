import { SCHEMA_VERSION } from "@/engine/constants";
import type { AuditErrorCode } from "@/hyperliquid/errors";

/**
 * The frozen-report fallback (ADR 0024, open question 8). When a live audit
 * of a listed address fails because Hyperliquid could not be reached, the
 * site shows the report frozen in the published snapshot, and says so.
 *
 * No I/O here: the caller supplies the lookup, so the rule can be tested alone.
 */

export type FrozenReport = { json: string; sha256: string; snapshotDate: string };

/**
 * The failures a frozen report stands in for: the fetch did not complete.
 * The other codes are findings about the address (not an address, an agent
 * wallet, no history) and are never replaced.
 */
export const FALLBACK_ERROR_CODES: readonly AuditErrorCode[] = ["rate_limited", "upstream_error"];

export type LiveResult =
  { ok: true; json: string; sha256: string } | { ok: false; code: AuditErrorCode; master?: string };

export type FallbackResult =
  | {
      ok: true;
      json: string;
      sha256: string;
      /**
       * Set when the report is the published snapshot's. `pending` says why:
       * the live audit has not failed, it is still running (ADR 0040).
       */
      frozen?: { snapshotDate: string; pending?: true };
    }
  | { ok: false; code: AuditErrorCode; master?: string };

/** The frozen report of an address, when this build can draw it. */
export function usableFrozen(
  address: string,
  lookup: (address: string) => FrozenReport | null,
): FrozenReport | null {
  const frozen = lookup(address);
  return frozen !== null && sameSchema(frozen.json) ? frozen : null;
}

/**
 * The saved copy first (ADR 0040): the frozen report as the answer while
 * the live audit runs, marked `pending` so the page says which it is.
 */
export function savedCopyMeanwhile(frozen: FrozenReport): FallbackResult {
  return {
    ok: true,
    json: frozen.json,
    sha256: frozen.sha256,
    frozen: { snapshotDate: frozen.snapshotDate, pending: true },
  };
}

/**
 * A frozen report is used only when this build can draw it: a report of
 * another schema version is left alone and the live error is shown.
 */
function sameSchema(json: string): boolean {
  try {
    return (JSON.parse(json) as { schemaVersion?: unknown }).schemaVersion === SCHEMA_VERSION;
  } catch {
    return false;
  }
}

export function withFrozenFallback(
  address: string,
  live: LiveResult,
  lookup: (address: string) => FrozenReport | null,
): FallbackResult {
  if (live.ok || !FALLBACK_ERROR_CODES.includes(live.code)) return live;
  const frozen = usableFrozen(address, lookup);
  if (frozen === null) return live;
  return {
    ok: true,
    json: frozen.json,
    sha256: frozen.sha256,
    frozen: { snapshotDate: frozen.snapshotDate },
  };
}
