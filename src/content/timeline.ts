import type { TimelineKind } from "@/engine/timeline";
import { type Copy, placeholder } from "./copy";

/**
 * Wording of the event timeline on the audit page (spec 05.3, ADR 0023).
 * ALL PLACEHOLDERS for Priyansh. Slots in braces are filled by the page.
 *
 * Guardrail (spec 01): a label says what happened. A liquidation is called
 * a liquidation and nothing more.
 */
export const TIMELINE_UI = {
  heading: placeholder("Deposits, withdrawals and other events"),
  lead: placeholder(
    "Money moving in and out changes account value without any trading. The figures above ignore it; this is the record of it.",
  ),
  coverage: placeholder("{count} ledger events, from {from} to {to}."),
  none: placeholder("Hyperliquid returns no ledger events for this address."),
  capped: placeholder(
    "The event budget ran out: these are the earliest {count} events, not all of them.",
  ),
  cappedWithLatest: placeholder(
    "This address has more events than an audit reads. These are its earliest and its latest: the events between {from} and {to} were not read.",
  ),
  listed: placeholder(
    "The list shows the latest {shown}. Older events are not shown. The totals cover all {count}.",
  ),
  totalsCaption: placeholder("Totals by kind of event"),
  listCaption: placeholder("Events, latest first"),
  date: placeholder("Date (UTC)"),
  event: placeholder("Event"),
  amount: placeholder("Amount (USD)"),
  events: placeholder("{count} event(s)"),
  notAvailable: placeholder("n/a"),
} satisfies Record<string, Copy>;

/**
 * One label per kind, and what its dollar amount is. The same text is the
 * definition on the method page.
 */
export const TIMELINE_KIND_TEXTS: Record<TimelineKind, { label: Copy; text: Copy }> = {
  deposit: {
    label: placeholder("Deposit"),
    text: placeholder("USDC deposited to Hyperliquid from outside. The amount is the deposit."),
  },
  withdrawal: {
    label: placeholder("Withdrawal"),
    text: placeholder("USDC withdrawn from Hyperliquid. The amount is the withdrawal."),
  },
  transfer_in: {
    label: placeholder("Transfer in"),
    text: placeholder(
      "A transfer from another Hyperliquid address to this one. The amount is its dollar value when Hyperliquid states one.",
    ),
  },
  transfer_out: {
    label: placeholder("Transfer out"),
    text: placeholder(
      "A transfer from this address to another Hyperliquid address. The amount is its dollar value when Hyperliquid states one.",
    ),
  },
  vault_deposit: {
    label: placeholder("Deposit into a vault"),
    text: placeholder("This account put money into a vault. The amount is what it put in."),
  },
  vault_withdrawal: {
    label: placeholder("Withdrawal from a vault"),
    text: placeholder(
      "This account took money out of a vault. The amount is what it received after the vault's commission and closing costs.",
    ),
  },
  follower_deposit: {
    label: placeholder("Follower deposit"),
    text: placeholder("Someone deposited into this vault. The amount is the deposit."),
  },
  follower_withdrawal: {
    label: placeholder("Follower withdrawal"),
    text: placeholder(
      "Someone withdrew from this vault. The amount is what they received after commission and closing costs.",
    ),
  },
  liquidation: {
    label: placeholder("Liquidation"),
    text: placeholder(
      "Hyperliquid closed positions because the account could no longer cover them. The amount is the size of the positions closed, not the loss.",
    ),
  },
  other: {
    label: placeholder("Other"),
    text: placeholder(
      "Every other ledger entry, shown with Hyperliquid's own name for it: moves between the account's own balances, staking, vault creation and types this method does not classify.",
    ),
  },
};
