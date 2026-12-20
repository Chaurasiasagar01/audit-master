import type { Metadata } from "next";
import { audit } from "@/app/_lib/audit";
import { AuditErrorView } from "@/components/AuditErrorView";
import { AUDIT_UI } from "@/content/audit";
import { AuditReport } from "@/components/AuditReport";
import type { Report } from "@/engine/report";
import { isAddress } from "@/hyperliquid/address";
import { BRAND } from "@/content/site";
import { fill, shortAddress } from "@/lib/format";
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
 * itself is cached for 10 minutes inside `audit`.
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
  const title = isAddress(address)
    ? fill(AUDIT_UI.pageTitle.text, { address: shortAddress(address.toLowerCase()) })
    : AUDIT_UI.pageTitleInvalid.text;
  const content = shareImageContent(address, await audit(address));
  const image = { url: shareImagePath(address), ...SHARE_IMAGE_SIZE, alt: shareImageAlt(content) };
  return {
    title,
    description: content.sentence,
    // Spec 05.7: audit pages are noindex (open question 11).
    robots: { index: false },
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
  const result = await audit(address);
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
    />
  );
}
