"use client";

import { useEffect } from "react";
import { ERROR_UI } from "@/content/errors";
import { reportClientError } from "@/lib/reportClientError";

/** A fault on our side (not one of the audit error states, which render in place). */
export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  // A fault this boundary caught reaches no global handler, so it is reported here (ADR 0029).
  useEffect(() => {
    reportClientError("boundary", error);
  }, [error]);
  return (
    <section className="panel mx-auto max-w-2xl border-l-2 border-l-destructive p-6 sm:p-8">
      <h1 className="text-2xl font-semibold tracking-tight">{ERROR_UI.unexpected.text}</h1>
      <button type="button" onClick={() => retry()} className="btn mt-6">
        {ERROR_UI.retry.text}
      </button>
    </section>
  );
}
