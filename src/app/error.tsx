"use client";

import { ERROR_UI } from "@/content/errors";

/** A fault on our side (not one of the audit error states, which render in place). */
export default function ErrorPage({ retry }: { error: unknown; retry: () => void }) {
  return (
    <section className="panel mx-auto max-w-2xl border-l-2 border-l-destructive p-6 sm:p-8">
      <h1 className="text-2xl font-semibold tracking-tight">{ERROR_UI.unexpected.text}</h1>
      <button type="button" onClick={() => retry()} className="btn mt-6">
        {ERROR_UI.retry.text}
      </button>
    </section>
  );
}
