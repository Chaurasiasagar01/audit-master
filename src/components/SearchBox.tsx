"use client";

import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { HOME_UI } from "@/content/audit";
import { isAddress } from "@/hyperliquid/address";

/**
 * The home page's one search box (spec 05.2). A valid address goes to
 * /a/<address>; an invalid one shows an inline message and does not
 * navigate. Without JavaScript the form goes to /search, which redirects to the audit page.
 *
 * The audit page renders in one piece (spec 05.7), so a cold audit takes as
 * long as Hyperliquid takes to answer. The button says so while it waits.
 */
export function SearchBox() {
  const router = useRouter();
  const inputId = useId();
  const errorId = useId();
  const [invalid, setInvalid] = useState(false);
  const [pending, startTransition] = useTransition();

  return (
    <form
      action="/search"
      method="get"
      noValidate
      className="flex flex-col gap-2.5"
      aria-busy={pending}
      onSubmit={(event) => {
        event.preventDefault();
        if (pending) return;
        const value = String(new FormData(event.currentTarget).get("address") ?? "").trim();
        if (!isAddress(value)) {
          setInvalid(true);
          return;
        }
        setInvalid(false);
        startTransition(() => {
          router.push(`/a/${value.toLowerCase()}`);
        });
      }}
    >
      <label htmlFor={inputId} className="text-sm font-medium text-foreground">
        {HOME_UI.searchLabel.text}
      </label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          id={inputId}
          name="address"
          type="text"
          inputMode="text"
          autoComplete="off"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          placeholder="0x…"
          aria-invalid={invalid}
          aria-describedby={invalid ? errorId : undefined}
          onChange={() => setInvalid(false)}
          className="h-12 w-full min-w-0 shrink-0 rounded-lg sm:flex-1 sm:shrink border border-input bg-background/70 px-4 font-mono text-sm text-foreground transition-colors outline-none placeholder:text-muted-foreground/70 hover:border-primary/50 focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring/40 aria-invalid:border-destructive aria-invalid:ring-destructive/30"
        />
        <button type="submit" className="btn btn-primary h-12 px-7 font-semibold">
          {pending ? (
            <span
              aria-hidden="true"
              className="size-4 animate-spin rounded-full border-2 border-primary-foreground/30 border-t-primary-foreground motion-reduce:hidden"
            />
          ) : null}
          {HOME_UI.searchButton.text}
          {pending ? <span className="sr-only">{HOME_UI.searchPending.text}</span> : null}
        </button>
      </div>
      {invalid ? (
        <p
          id={errorId}
          role="alert"
          data-testid="search-error"
          className="text-sm text-destructive"
        >
          {HOME_UI.searchInvalid.text}
        </p>
      ) : null}
    </form>
  );
}
