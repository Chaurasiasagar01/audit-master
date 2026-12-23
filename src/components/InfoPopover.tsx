"use client";

import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useHydrated } from "./useHydrated";

const TRIGGER =
  "inline-flex size-6 cursor-pointer list-none items-center justify-center rounded-full text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none [&::-webkit-details-marker]:hidden";

/**
 * The ⓘ beside a figure (spec 05.3). Progressive (spec 05.7): the server
 * renders a native <details>, which opens without JavaScript; once the page
 * is interactive it becomes a Radix popover, reachable by keyboard.
 */
export function InfoPopover({
  label,
  text,
  details = [],
}: {
  label: string;
  text: string;
  /** What the figure covers for this account: its dates, its base, how far apart its readings are. */
  details?: readonly string[];
}) {
  const hydrated = useHydrated();
  if (!hydrated) {
    return (
      <details className="inline-block align-middle">
        <summary className={TRIGGER} aria-label={label}>
          <span aria-hidden="true">ⓘ</span>
        </summary>
        <p className="mt-1 text-sm font-normal text-muted-foreground">{text}</p>
        {details.map((detail) => (
          <p key={detail} className="mt-1 text-sm font-normal text-muted-foreground">
            {detail}
          </p>
        ))}
      </details>
    );
  }
  return (
    <Popover>
      <PopoverTrigger className={TRIGGER} aria-label={label}>
        <span aria-hidden="true">ⓘ</span>
      </PopoverTrigger>
      <PopoverContent align="start" className="font-normal leading-relaxed">
        <p>{text}</p>
        {details.map((detail) => (
          <p key={detail} className="mt-2 text-muted-foreground" data-testid="figure-detail">
            {detail}
          </p>
        ))}
      </PopoverContent>
    </Popover>
  );
}
