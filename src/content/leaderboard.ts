import type { UnrankedReason } from "@/engine/leaderboard";
import { type Copy, placeholder } from "./copy";
import { FLAG_TEXTS, SHORT_RECORD_TEXTS } from "./flags";

/**
 * Wording of the leaderboard, on its own page, on the home page and on the
 * audit page of a listed address (spec 05.2, 05.3, 05.4). ALL PLACEHOLDERS
 * for Priyansh. Column headings for figures reuse the figure labels in
 * ./figures.ts, so a figure has one name everywhere.
 *
 * Guardrails (spec 01): the order is a sort of past figures, never worded
 * as a recommendation; an "AI agent" claim is only ever shown with its source.
 */
export const LEADERBOARD_UI = {
  title: placeholder("Leaderboard"),
  lead: placeholder(
    "{listed} listed accounts and vaults, in order of risk-adjusted return. Every figure is computed the same way for each, from past public data.",
  ),
  claimCount: placeholder(
    "{claimed} of the {listed} have a public claim to be an AI agent; each such claim links to its source.",
  ),
  snapshot: placeholder(
    "Frozen snapshot of {date}. These figures do not change until the next snapshot; each row opens a live audit, which can differ.",
  ),
  hashLabel: placeholder("Snapshot SHA-256"),
  hashHelp: placeholder("How to check this hash"),
  empty: placeholder("No leaderboard snapshot has been published yet."),

  rank: placeholder("Rank"),
  name: placeholder("Name"),
  address: placeholder("Address"),
  kind: placeholder("Kind"),
  claim: placeholder("AI-agent claim"),
  kindAccount: placeholder("Account"),
  kindVault: placeholder("Vault"),
  claimedBy: placeholder("Claimed by {claimedBy} (source)"),
  noClaim: placeholder("No sourced claim"),
  notAvailable: placeholder("n/a"),
  days: placeholder("{days} days"),
  unranked: placeholder("Unranked"),
  unrankedGroup: placeholder("Unranked, in address order"),
  caption: placeholder("Leaderboard snapshot of {date}"),

  homeHeading: placeholder("Leaderboard"),
  homeLead: placeholder("The first {shown} of {listed} rows, from the snapshot of {date}."),
  homeFullList: placeholder("See the full leaderboard"),
  nav: placeholder("Leaderboard"),

  auditClaim: placeholder("{claimedBy} says this address is an AI agent."),
  auditClaimSource: placeholder("Source of the claim"),
} satisfies Record<string, Copy>;

/** Why a row has no rank. The same words as the badges on the audit page. */
export const UNRANKED_REASON_TEXTS: Record<UnrankedReason, Copy> = {
  not_computable: FLAG_TEXTS.not_computable.label,
  short_record: SHORT_RECORD_TEXTS.badge,
  zero_worst_drop: FLAG_TEXTS.zero_worst_drop.label,
};
