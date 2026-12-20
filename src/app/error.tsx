"use client";

import { ERROR_UI } from "@/content/errors";

/** A fault on our side (not one of the audit error states, which render in place). */
export default function ErrorPage({ retry }: { error: unknown; retry: () => void }) {
  return (
    <section>
      <h1 className="text-2xl font-semibold">{ERROR_UI.unexpected.text}</h1>
      <button
        type="button"
        onClick={() => retry()}
        className="mt-4 cursor-pointer text-sm underline underline-offset-2"
      >
        {ERROR_UI.retry.text}
      </button>
    </section>
  );
}
