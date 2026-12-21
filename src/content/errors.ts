import type { AuditErrorCode } from "@/hyperliquid/errors";
import { type Copy, fromPlan, placeholder } from "./copy";

/**
 * What a visitor sees for each error (spec 05.6). The quoted sentences are
 * the spec's, which itself calls them placeholders for Priyansh's wording.
 */
export const ERROR_TEXTS: Record<AuditErrorCode, Copy> = {
  invalid_address: fromPlan("That doesn't look like a Hyperliquid address."),
  agent_wallet: placeholder(
    "This is an agent (API) wallet. Agent wallets hold no history. Paste the master account or sub-account address instead.",
  ),
  no_history: fromPlan("No trading history found for this address."),
  rate_limited: fromPlan("Hyperliquid is busy. Try again in a minute."),
  upstream_error: fromPlan("Couldn't reach Hyperliquid."),
  // ADR 0028: the visitor's own allowance of new audits is spent. One comes back within a minute.
  too_many_audits: placeholder(
    "You have started several new audits in a short time. Try again in a minute.",
  ),
};

export const ERROR_UI = {
  heading: placeholder("No audit for this address"),
  masterLink: placeholder("Open the audit of the master account"),
  retry: placeholder("Try again"),
  searchAgain: placeholder("Audit another address"),
  unexpected: placeholder("Something went wrong on our side. Try again."),
  notFound: placeholder("This page does not exist."),
} satisfies Record<string, Copy>;
