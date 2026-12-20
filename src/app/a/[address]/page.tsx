import type { Metadata } from "next";
import { audit } from "@/app/_lib/audit";
import { AuditErrorView } from "@/components/AuditErrorView";
import { AUDIT_UI } from "@/content/audit";
import { AuditReport } from "@/components/AuditReport";
import type { Report } from "@/engine/report";
import { isAddress } from "@/hyperliquid/address";
import { fill, shortAddress } from "@/lib/format";

/**
 * The audit page renders in one piece, with no streamed fallback, so a
 * report can be read without client JavaScript (spec 05.7). The report
 * itself is cached for 10 minutes inside `audit`.
 */
export const instant = false;

export async function generateMetadata({ params }: PageProps<"/a/[address]">): Promise<Metadata> {
  const { address } = await params;
  return {
    title: isAddress(address)
      ? fill(AUDIT_UI.pageTitle.text, { address: shortAddress(address.toLowerCase()) })
      : AUDIT_UI.pageTitleInvalid.text,
    // Spec 05.7: audit pages are noindex (open question 11).
    robots: { index: false },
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
  return <AuditReport report={report} json={result.json} sha256={result.sha256} />;
}
