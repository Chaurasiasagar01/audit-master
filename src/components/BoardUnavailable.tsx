import Link from "next/link";
import { ERROR_TEXTS } from "@/content/errors";
import { LEADERBOARD_UI } from "@/content/leaderboard";
import { shortAddress } from "@/lib/format";
import type { BoardUnavailable as Unavailable } from "@/snapshot/board";

const t = LEADERBOARD_UI;

function reason(code: Unavailable["code"]): string {
  if (code === "kind_mismatch") return t.unavailableKind.text;
  if (code === "deferred") return t.unavailableDeferred.text;
  return ERROR_TEXTS[code].text;
}

/**
 * Listed addresses that could not be read at this refresh (ADR 0025). They
 * are named with the reason, never dropped in silence.
 */
export function BoardUnavailable({ items }: { items: readonly Unavailable[] }) {
  if (items.length === 0) return null;
  return (
    <section className="panel mt-6 p-5 text-sm" data-testid="board-unavailable">
      <h2 className="eyebrow">{t.unavailableHeading.text}</h2>
      <p className="mt-2 text-muted-foreground">{t.unavailableLead.text}</p>
      <ul className="mt-3 space-y-1.5">
        {items.map((item) => (
          <li key={item.address} data-address={item.address} data-code={item.code}>
            <Link href={`/a/${item.address}`} prefetch={false} className="link">
              {item.name}
            </Link>{" "}
            <span className="font-mono text-muted-foreground">{shortAddress(item.address)}</span>
            {": "}
            <span className="text-muted-foreground">{reason(item.code)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
