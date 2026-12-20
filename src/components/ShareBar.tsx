"use client";

import { useState } from "react";
import { AUDIT_UI } from "@/content/audit";

const BUTTON = "btn";

/**
 * Share, download and hash (spec 05.3, item 6).
 *
 * The download is the exact bytes this page was rendered from, so its
 * SHA-256 is the hash shown here. Without JavaScript the link falls back to
 * /api/audit, which serves the current cached report with its own hash in
 * the X-Report-SHA256 header.
 */
export function ShareBar({
  address,
  json,
  shareText,
}: {
  address: string;
  json: string;
  shareText: string;
}) {
  const [copied, setCopied] = useState(false);
  const fileName = `agent-audit-${address}.json`;

  return (
    <div className="flex flex-wrap gap-2">
      <button
        type="button"
        className={BUTTON}
        onClick={() => {
          void navigator.clipboard
            .writeText(window.location.href)
            .then(() => setCopied(true))
            // Clipboard access can be refused; the address bar still has the link.
            .catch(() => setCopied(false));
        }}
      >
        <span aria-live="polite">{copied ? AUDIT_UI.shareCopied.text : AUDIT_UI.share.text}</span>
      </button>
      <a
        className={BUTTON}
        href={`https://x.com/intent/post?text=${encodeURIComponent(shareText)}`}
        target="_blank"
        rel="noopener noreferrer"
        onClick={(event) => {
          event.currentTarget.href = `https://x.com/intent/post?text=${encodeURIComponent(
            shareText,
          )}&url=${encodeURIComponent(window.location.href)}`;
        }}
      >
        {AUDIT_UI.shareX.text}
      </a>
      <a
        className={`${BUTTON} btn-primary`}
        href={`/api/audit?address=${address}`}
        download={fileName}
        onClick={(event) => {
          event.preventDefault();
          const url = URL.createObjectURL(new Blob([json], { type: "application/json" }));
          const link = document.createElement("a");
          link.href = url;
          link.download = fileName;
          document.body.append(link);
          link.click();
          link.remove();
          URL.revokeObjectURL(url);
        }}
      >
        {AUDIT_UI.download.text}
      </a>
    </div>
  );
}
