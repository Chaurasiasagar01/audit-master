import type { NextRequest } from "next/server";
import { audit } from "@/app/_lib/audit";
import { ERROR_STATUS } from "@/app/_lib/errorStatus";
import { ERROR_TEXTS } from "@/content/errors";
import { reportFault } from "@/lib/alerts";
import { requestErrorLine } from "@/lib/errorReport";
import { LIVE_CACHE_SECONDS, TRANSIENT_ERROR_SECONDS } from "@/hyperliquid/platformCache";

function errorResponse(
  status: number,
  error: { code: string; message: string; master?: string },
  headers: Record<string, string> = {},
): Response {
  return Response.json({ error }, { status, headers: { "Cache-Control": "no-store", ...headers } });
}

/** An audit gives up on Hyperliquid at 45 s (AUDIT_DEADLINE_MS); the host must outlast that. */
export const maxDuration = 60;

/**
 * GET /api/audit?address=<address> (spec 05.6): the canonical report bytes,
 * exactly the downloadable file, with its SHA-256 in a header.
 * Runs on the Node runtime (the engine hashes with node:crypto).
 */
export async function GET(request: NextRequest): Promise<Response> {
  const address = request.nextUrl.searchParams.get("address") ?? "";
  let result;
  try {
    result = await audit(address);
  } catch (error) {
    // Not one of the spec's cases: a fault on our side. Caught here, so Next
    // never sees it and it is logged here instead (ADR 0029).
    await reportFault(
      requestErrorLine(
        error,
        { path: request.nextUrl.pathname, method: request.method },
        { routePath: "/api/audit", routeType: "route" },
      ),
    );
    return errorResponse(500, { code: "internal_error", message: "The audit failed." });
  }

  if (result.ok) {
    return new Response(result.json, {
      status: 200,
      headers: {
        "Content-Type": "application/json",
        "X-Report-SHA256": result.sha256,
        // ADR 0024: the snapshot's frozen report stands in when the live fetch
        // fails, and only for as long as that failure is held.
        "X-Report-Source": result.frozen ? "snapshot" : "live",
        ...(result.frozen ? { "X-Snapshot-Date": result.frozen.snapshotDate } : {}),
        "Cache-Control": `public, s-maxage=${
          result.frozen ? TRANSIENT_ERROR_SECONDS : LIVE_CACHE_SECONDS
        }`,
      },
    });
  }

  return errorResponse(
    ERROR_STATUS[result.code],
    {
      code: result.code,
      message: ERROR_TEXTS[result.code].text,
      ...(result.master === undefined ? {} : { master: result.master }),
    },
    result.code === "rate_limited"
      ? { "Retry-After": String(TRANSIENT_ERROR_SECONDS) }
      : result.retryAfterSeconds === undefined
        ? {}
        : { "Retry-After": String(result.retryAfterSeconds) },
  );
}
