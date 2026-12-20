"use client";

import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { HOME_UI } from "@/content/audit";
import { isAddress } from "@/hyperliquid/address";

/**
 * The home page's one search box (spec 05.2). A valid address goes to
 * /a/<address>; an invalid one shows an inline message and does not
 * navigate. Without JavaScript the form goes to /search, which redirects to the audit page.
 */
export function SearchBox() {
  const router = useRouter();
  const inputId = useId();
  const errorId = useId();
  const [invalid, setInvalid] = useState(false);

  return (
    <form
      action="/search"
      method="get"
      noValidate
      className="flex flex-col gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        const value = String(new FormData(event.currentTarget).get("address") ?? "").trim();
        if (!isAddress(value)) {
          setInvalid(true);
          return;
        }
        setInvalid(false);
        router.push(`/a/${value.toLowerCase()}`);
      }}
    >
      <label htmlFor={inputId} className="text-lg font-medium">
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
          className="h-11 w-full min-w-0 flex-1 rounded-lg border border-input bg-background px-3 font-mono text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring aria-invalid:border-destructive"
        />
        <button
          type="submit"
          className="h-11 cursor-pointer rounded-lg bg-primary px-5 text-sm font-medium text-primary-foreground hover:bg-primary/85 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          {HOME_UI.searchButton.text}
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
