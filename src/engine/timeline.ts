import { TIMELINE_EVENTS_MAX } from "./constants";
import type { LedgerItem } from "./inputs";
import { parseDecimal, round6 } from "./round";

/**
 * The event timeline (spec 03.11, ADR 0023): money moving in and out of the
 * subject, and liquidations, from Hyperliquid's non-funding ledger updates.
 *
 * It explains the account-value chart, which moves with deposits and
 * withdrawals as well as trading. No figure is computed from it.
 *
 * For an address with more events than an audit reads, the ledger holds the
 * earliest events and the latest ones, with a stretch between them that was
 * not read (ADR 0035). The list is the latest events either way.
 */
export const TIMELINE_KINDS = [
  "deposit",
  "withdrawal",
  "transfer_in",
  "transfer_out",
  "vault_deposit",
  "vault_withdrawal",
  "follower_deposit",
  "follower_withdrawal",
  "liquidation",
  "other",
] as const;

export type TimelineKind = (typeof TIMELINE_KINDS)[number];

/** `[time, kind, Hyperliquid's own type, dollars or null]` */
export type TimelineEvent = [number, TimelineKind, string, number | null];

export type Timeline = {
  /** Ledger updates retrieved. */
  eventsCount: number;
  eventsFrom: number | null;
  eventsTo: number | null;
  /** True when the page budget ran out: these are not all of the updates. */
  eventsCapped: boolean;
  /**
   * `[from, to]` when the updates were read in two parts: none between the
   * last update of the first part (`from`) and the start of the second (`to`)
   * was read. Null when the updates are complete, and when they are capped
   * and only the earliest were read.
   */
  eventsGap: [number, number] | null;
  /**
   * Over every retrieved update. `usd` sums the updates that carry a dollar
   * amount, and is null when none of that kind does: no amount is not $0.
   */
  totals: Record<TimelineKind, { count: number; usd: number | null }>;
  /** The latest TIMELINE_EVENTS_MAX of the retrieved updates, ascending by time. */
  events: TimelineEvent[];
};

const DECIMAL = /^-?\d+(\.\d+)?$/;

/** A dollar amount from a ledger field, or null when the field is not a plain decimal. */
function dollars(value: unknown): number | null {
  return typeof value === "string" && DECIMAL.test(value) ? parseDecimal(value) : null;
}

const sameAddress = (value: unknown, address: string): boolean =>
  typeof value === "string" && value.toLowerCase() === address;

/** Transfers between addresses: the direction is read from `destination`. */
const TRANSFER_TYPES = ["internalTransfer", "send", "spotTransfer", "subAccountTransfer"];

/**
 * What one ledger update is, seen from the subject. `address` is lower case.
 *
 * - A transfer whose destination is the subject is money in; any other is
 *   money out. One that starts and ends at the subject (a move between its
 *   own balances) is neither, and is listed under "other".
 * - `vaultDeposit` and `vaultWithdraw` appear on both sides: on a vault's
 *   own ledger they are its followers' money; on an account's ledger they
 *   are that account's money going into or out of some vault.
 * - Every type not named here is "other", with whatever `usdc` it carries.
 */
export function classify(item: LedgerItem, address: string): [TimelineKind, number | null] {
  const { delta } = item;
  switch (delta.type) {
    case "deposit":
      return ["deposit", dollars(delta.usdc)];
    case "withdraw":
      return ["withdrawal", dollars(delta.usdc)];
    case "liquidation":
      return ["liquidation", dollars(delta.liquidatedNtlPos)];
    case "vaultDeposit":
      return [
        sameAddress(delta.vault, address) ? "follower_deposit" : "vault_deposit",
        dollars(delta.usdc),
      ];
    case "vaultWithdraw":
      return [
        sameAddress(delta.vault, address) ? "follower_withdrawal" : "vault_withdrawal",
        dollars(delta.netWithdrawnUsd) ?? dollars(delta.requestedUsd),
      ];
    default: {
      const usd = dollars(delta.usdcValue) ?? dollars(delta.usdc);
      if (!TRANSFER_TYPES.includes(delta.type)) return ["other", usd];
      const toSubject = sameAddress(delta.destination, address);
      const fromSubject = sameAddress(delta.user, address);
      if (toSubject && fromSubject) return ["other", usd];
      return [toSubject ? "transfer_in" : "transfer_out", usd];
    }
  }
}

/** Pure. Sums run in the order the ledger is given. */
export function buildTimeline(
  ledger: LedgerItem[],
  complete: boolean,
  address: string,
  tailFrom: number | null = null,
): Timeline {
  const sums = new Map<TimelineKind, { count: number; valued: number; usd: number }>(
    TIMELINE_KINDS.map((kind) => [kind, { count: 0, valued: 0, usd: 0 }]),
  );
  const events: TimelineEvent[] = [];
  for (const item of ledger) {
    const [kind, usd] = classify(item, address);
    const sum = sums.get(kind)!;
    sum.count += 1;
    if (usd !== null) {
      sum.valued += 1;
      sum.usd += usd;
    }
    events.push([item.time, kind, item.delta.type, usd === null ? null : round6(usd)]);
  }
  const totals = Object.fromEntries(
    TIMELINE_KINDS.map((kind) => {
      const sum = sums.get(kind)!;
      return [kind, { count: sum.count, usd: sum.valued === 0 ? null : round6(sum.usd) }];
    }),
  ) as Timeline["totals"];
  const first = ledger[0];
  const last = ledger[ledger.length - 1];
  let eventsGap: Timeline["eventsGap"] = null;
  if (!complete && tailFrom !== null) {
    let lastBefore: number | null = null;
    for (const item of ledger) {
      if (item.time >= tailFrom) break;
      lastBefore = item.time;
    }
    if (lastBefore !== null) eventsGap = [lastBefore, tailFrom];
  }
  return {
    eventsCount: ledger.length,
    eventsFrom: first === undefined ? null : first.time,
    eventsTo: last === undefined ? null : last.time,
    eventsCapped: !complete,
    eventsGap,
    totals,
    events: events.length > TIMELINE_EVENTS_MAX ? events.slice(-TIMELINE_EVENTS_MAX) : events,
  };
}
