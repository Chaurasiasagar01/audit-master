import type { UnrankedReason } from "@/engine/leaderboard";
import { type Copy, fromPlan, placeholder } from "./copy";
import { FLAG_TEXTS, PNL_OUTSIDE_RETURN_LABEL, SHORT_RECORD_TEXTS } from "./flags";

/**
 * Wording of the leaderboard, on its own page, on the home page and on the
 * audit page of a listed address (spec 05.2, 05.3, 05.4). Placeholders for
 * Priyansh, except the claim label, which is his. Column headings for figures reuse the figure labels in
 * ./figures.ts, so a figure has one name everywhere.
 *
 * Guardrails (spec 01): the order is a sort of past figures, never worded
 * as a recommendation; an AI claim is only ever shown as a link to its
 * source, and is reported, never asserted.
 */
export const LEADERBOARD_UI = {
  title: placeholder("Leaderboard"),
  lead: placeholder(
    "{listed} listed accounts and vaults, in order of risk-adjusted return. Every figure is computed the same way for each, from past public data.",
  ),
  claimCount: placeholder(
    "{claimed} of the {listed} describe themselves as AI-driven; each label links to where the claim is made.",
  ),
  // ADR 0025: the board is live. "Updated X minutes ago" is Priyansh's wording.
  updatedAt: placeholder("Updated {time}"),
  updatedNow: placeholder("Updated just now"),
  updatedMinute: placeholder("Updated 1 minute ago"),
  updatedMinutes: fromPlan("Updated {n} minutes ago"),
  updatedHour: placeholder("Updated 1 hour ago"),
  updatedHours: placeholder("Updated {n} hours ago"),
  updatedDays: placeholder("Updated {n} days ago"),
  live: placeholder(
    "Each address is recomputed from Hyperliquid's public data about every 3 hours, one at a time, by the same engine as its audit page. A row's audit page is computed on its own and can differ.",
  ),
  oldest: placeholder("The oldest figures here are from {time}."),
  // Feedback of 2026-12-23: a countdown to the next address that falls due.
  // The clock follows the sentence; {time} is where it goes.
  nextUpdateIn: placeholder("Next update in {time}"),
  nextUpdateDue: placeholder("Updating now. This page refreshes on its own."),
  // Under a row's name: the time of its last reading, to set beside its audit page's.
  rowAsOf: placeholder("Data up to {time}"),
  copiesHelp: placeholder("Daily copies of this leaderboard, and how to check them"),
  empty: placeholder("The leaderboard has not been computed in this build."),
  unavailableHeading: placeholder("Not on the leaderboard at this update"),
  unavailableLead: placeholder(
    "These listed addresses have no figures at this update. They are tried again at the next one.",
  ),
  unavailableDeferred: placeholder("Not computed yet."),
  unavailableKind: placeholder("Listed as the wrong kind of address."),

  rank: placeholder("Rank"),
  name: placeholder("Name"),
  kind: placeholder("Kind"),
  claim: placeholder("AI claim"),
  kindAccount: placeholder("Account"),
  kindVault: placeholder("Vault"),
  // Priyansh's handover for milestone 7 (2026-12-20): the site reports the
  // claim and does not assert it. Always a link to aiClaim.source.
  claimLabel: fromPlan("Describes itself as AI-driven"),
  noClaim: placeholder("No sourced claim"),
  notAvailable: placeholder("n/a"),
  days: placeholder("{days} days"),
  unranked: placeholder("Unranked"),
  unrankedGroup: placeholder("Unranked, in address order"),
  caption: placeholder("Leaderboard as of {date}"),

  homeHeading: placeholder("Leaderboard"),
  homeLead: placeholder("The first {shown} of {listed} rows."),
  homeFullList: placeholder("See the full leaderboard"),
  nav: placeholder("Leaderboard"),
} satisfies Record<string, Copy>;

/** Why a row has no rank. The same words as the badges on the audit page. */
export const UNRANKED_REASON_TEXTS: Record<UnrankedReason, Copy> = {
  not_computable: FLAG_TEXTS.not_computable.label,
  short_record: SHORT_RECORD_TEXTS.badge,
  pnl_outside_return: PNL_OUTSIDE_RETURN_LABEL,
  zero_worst_drop: FLAG_TEXTS.zero_worst_drop.label,
};
