import { audit, type AuditResult } from "@/app/_lib/audit";
import { shareImagePng } from "@/app/_lib/shareImage";
import {
  LIVE_CACHE_SECONDS,
  TRANSIENT_ERROR_CODES,
  TRANSIENT_ERROR_SECONDS,
} from "@/hyperliquid/platformCache";
import { reportFault } from "@/lib/alerts";
import { requestErrorLine } from "@/lib/errorReport";
import { SHARE_IMAGE_SIZE, SHARE_IMAGE_TYPE, shareImageContent } from "@/lib/shareImage";

export const size = SHARE_IMAGE_SIZE;
export const contentType = SHARE_IMAGE_TYPE;

/** An audit gives up on Hyperliquid at 45 s (AUDIT_DEADLINE_MS); the host must outlast that. */
export const maxDuration = 60;

/**
 * GET /a/<address>/opengraph-image (spec 05.1): the share image.
 *
 * It reads `audit`, the same cached result the page shows, so it adds no
 * upstream request. Every state is an image, never an error response: a
 * report shows its verdict, an error shows its sentence.
 * Runs on the Node runtime (the engine hashes with node:crypto).
 */
export default async function Image({
  params,
}: {
  params: Promise<{ address: string }>;
}): Promise<Response> {
  const { address } = await params;
  let result: AuditResult | null;
  try {
    result = await audit(address);
  } catch (error) {
    // Not one of the spec's cases. Caught here, so Next never sees it and it
    // is logged here instead (ADR 0029).
    await reportFault(
      requestErrorLine(
        error,
        { path: `/a/${address}/opengraph-image`, method: "GET" },
        { routePath: "/a/[address]/opengraph-image", routeType: "route" },
      ),
    );
    result = null;
  }
  const png = await shareImagePng(shareImageContent(address, result));

  // Like /api/audit: a report is cacheable for its 10 minutes; a rate limit
  // or upstream failure, or the frozen report standing in for one (ADR 0024),
  // only as long as the failure is held; our own fault not at all, and
  // neither is a refusal that belongs to one visitor (ADR 0028).
  const cacheControl =
    result === null || (!result.ok && result.code === "too_many_audits")
      ? "no-store"
      : `public, s-maxage=${
          (result.ok && result.frozen) ||
          (!result.ok && TRANSIENT_ERROR_CODES.includes(result.code))
            ? TRANSIENT_ERROR_SECONDS
            : LIVE_CACHE_SECONDS
        }`;
  return new Response(Buffer.from(png, "base64"), {
    status: 200,
    headers: { "Content-Type": SHARE_IMAGE_TYPE, "Cache-Control": cacheControl },
  });
}
