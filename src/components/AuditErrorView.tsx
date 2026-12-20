import Link from "next/link";
import { ERROR_TEXTS, ERROR_UI } from "@/content/errors";
import type { AuditErrorCode } from "@/hyperliquid/errors";

const LINK = "underline underline-offset-2";

/** Every error state of spec 05.6, as a page that is not broken. */
export function AuditErrorView({
  code,
  master,
  retryHref,
}: {
  code: AuditErrorCode;
  master?: string | undefined;
  retryHref: string;
}) {
  const retryable = code === "rate_limited" || code === "upstream_error";
  return (
    <section data-testid="audit-error" data-error-code={code}>
      <p className="text-sm text-muted-foreground">{ERROR_UI.heading.text}</p>
      <h1 className="mt-2 text-2xl leading-snug font-semibold">{ERROR_TEXTS[code].text}</h1>
      <ul className="mt-6 space-y-2 text-sm">
        {code === "agent_wallet" && master !== undefined ? (
          <li>
            <Link href={`/a/${master}`} prefetch={false} className={LINK} data-testid="master-link">
              {ERROR_UI.masterLink.text}
            </Link>{" "}
            <span className="font-mono break-all text-muted-foreground">({master})</span>
          </li>
        ) : null}
        {retryable ? (
          <li>
            {/* A plain link: a full reload asks the server again. */}
            <a href={retryHref} className={LINK}>
              {ERROR_UI.retry.text}
            </a>
          </li>
        ) : null}
        <li>
          <Link href="/" className={LINK}>
            {ERROR_UI.searchAgain.text}
          </Link>
        </li>
      </ul>
    </section>
  );
}
