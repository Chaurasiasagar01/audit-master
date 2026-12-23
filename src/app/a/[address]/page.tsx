import type { Metadata } from "next";
import { audit } from "@/app/_lib/audit";
import { AuditErrorView } from "@/components/AuditErrorView";
import { AUDIT_UI } from "@/content/audit";
import { AuditReport } from "@/components/AuditReport";
import type { Report } from "@/engine/report";
import { isAddress } from "@/hyperliquid/address";
import { BRAND } from "@/content/site";
import { fill, shortAddress } from "@/lib/format";
import { auditPageIndexable, auditPagePath, indexingAllowed } from "@/lib/indexing";
import {
  SHARE_IMAGE_SIZE,
  SHARE_IMAGE_TYPE,
  shareImageAlt,
  shareImageContent,
  shareImagePath,
} from "@/lib/shareImage";
import { listedAgent } from "@/snapshot/agentList";

/**
 * The audit page renders in one piece, with no streamed fallback, so a
 * report can be read without client JavaScript (spec 05.7). The report
 * itself is cached for 10 minutes inside `audit`. A listed address whose
 * live audit takes longer than 2 seconds renders its saved daily copy
 * instead, also in one piece, and says so (ADR 0040).
 */
export const instant = false;

/** An audit gives up on Hyperliquid at 45 s (AUDIT_DEADLINE_MS); the host must outlast that. */
export const maxDuration = 60;

/**
 * Link-preview metadata (spec 05.3). The description is the verdict (or the
 * error sentence), from the same cached audit the page renders; the image
 * is the share image route. Absolute URLs come from `metadataBase` in the
 * root layout. Nothing here is part of the report, so no hash depends on it.
 */
export async function generateMetadata({ params }: PageProps<"/a/[address]">): Promise<Metadata> {
  const { address } = await params;
  // A listed address is titled by its name on the list, any other by its address (ADR 0036).
  const agent = isAddress(address) ? listedAgent(address) : null;
  const title =
    agent !== null
      ? fill(AUDIT_UI.pageTitleListed.text, { name: agent.name })
      : isAddress(address)
        ? fill(AUDIT_UI.pageTitle.text, { address: shortAddress(address.toLowerCase()) })
        : AUDIT_UI.pageTitleInvalid.text;
  // The same call as the page's, so both get one answer (ADR 0040).
  const result = await audit(address, { savedCopyFirst: true });
  const content = shareImageContent(address, result);
  // ADR 0031: only a listed address's audit page is indexable, and only when it shows a report.
  const indexable = auditPageIndexable({
    listed: agent !== null,
    hasReport: result.ok,
    allowed: indexingAllowed(),
  });
  const image = { url: shareImagePath(address), ...SHARE_IMAGE_SIZE, alt: shareImageAlt(content) };
  return {
    title,
    description: content.sentence,
    robots: { index: indexable, follow: indexable },
    // However the address was typed, the page is the lower-case one.
    ...(isAddress(address) ? { alternates: { canonical: auditPagePath(address) } } : {}),
    openGraph: {
      type: "website",
      siteName: BRAND,
      title,
      description: content.sentence,
      url: `/a/${encodeURIComponent(address)}`,
      images: [{ ...image, type: SHARE_IMAGE_TYPE }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description: content.sentence,
      images: [image],
    },
  };
}

export default async function AuditPage({ params }: PageProps<"/a/[address]">) {
  const { address } = await params;
  // ADR 0040: a listed address whose live audit is not ready in 2 seconds
  // shows its saved daily copy now; the audit finishes after the response.
  const result = await audit(address, { savedCopyFirst: true });
  if (!result.ok) {
    return (
      <AuditErrorView
        code={result.code}
        master={result.master}
        retryHref={`/a/${encodeURIComponent(address)}`}
      />
    );
  }
  const report = JSON.parse(result.json) as Report;
  // Spec 05.3: an address on the leaderboard shows its "AI agent" claim with the source.
  const aiClaim = listedAgent(report.subject.address)?.aiClaim ?? null;
  return (
    <AuditReport
      report={report}
      json={result.json}
      sha256={result.sha256}
      aiClaim={aiClaim}
      frozenDate={result.frozen?.snapshotDate ?? null}
      livePending={result.frozen?.pending === true}
    />
  );
}
