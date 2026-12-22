import type { NextRequest } from "next/server";
import { reportFault } from "@/lib/alerts";
import {
  createReportLimiter,
  parseClientErrorReport,
  REPORT_BODY_MAX_BYTES,
} from "@/lib/errorReport";

const empty = (status: number): Response =>
  new Response(null, { status, headers: { "Cache-Control": "no-store" } });

/** One count for this route in this server process: a flood of reports must not fill the log. */
const allow = createReportLimiter();

/**
 * POST /api/client-error (ADR 0029): a fault in a visitor's browser, written
 * to the server log as one structured line. Sent by
 * src/lib/reportClientError.ts.
 *
 * It records the fault and the page, never the visitor: no IP address, no
 * cookies. The browser's name is kept, because faults are often one browser's.
 */
export async function POST(request: NextRequest): Promise<Response> {
  // Only the site's own pages report here.
  const origin = request.headers.get("origin");
  if (origin === null || URL.parse(origin)?.host !== request.headers.get("host")) {
    return empty(403);
  }
  const raw = await request.text();
  if (Buffer.byteLength(raw) > REPORT_BODY_MAX_BYTES) return empty(413);
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return empty(400);
  }
  const report = parseClientErrorReport(body);
  if (report === null) return empty(400);
  // Dropped quietly when there are too many: the browser has nothing to do about it.
  if (allow()) {
    await reportFault({
      event: "client_error",
      ...report,
      userAgent: (request.headers.get("user-agent") ?? "").slice(0, 200),
    });
  }
  return empty(204);
}
