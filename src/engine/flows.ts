import type { LedgerItem } from "./inputs";
import { classify, type TimelineKind } from "./timeline";

/** Money moving into (+) or out of (−) the subject, in dollars, at a time. */
export type Flow = { t: number; usd: number };

/** Which way each kind of timeline event moves the subject's money. */
const DIRECTION: Partial<Record<TimelineKind, 1 | -1>> = {
  deposit: 1,
  withdrawal: -1,
  transfer_in: 1,
  transfer_out: -1,
  follower_deposit: 1,
  follower_withdrawal: -1,
  vault_deposit: -1,
  vault_withdrawal: 1,
};

const sameAddress = (value: unknown, address: string): boolean =>
  typeof value === "string" && value.toLowerCase() === address;

/**
 * The dated money movements the ledger holds for the subject (spec 03.2,
 * ADR 0026). `address` is lower case.
 *
 * Beyond the kinds of the timeline, two types are read here. Both sit under
 * "other" on the timeline:
 *
 * - `vaultCreate`: the leader's first deposit. Money into the vault, and out
 *   of the account that created it.
 * - `vaultDistribution`: a closed vault paying out what is left. Money out of
 *   the vault, and into the account that receives it.
 *
 * An update with no dollar amount is left out. The return index does not rely
 * on this list being complete: it takes the amount moved in a step from the
 * readings, and uses the ledger only to date it.
 *
 * Ascending by time; updates at the same time keep the ledger's order.
 */
export function ledgerFlows(ledger: LedgerItem[], address: string): Flow[] {
  const flows: Flow[] = [];
  for (const item of ledger) {
    const [kind, usd] = classify(item, address);
    if (usd === null || usd === 0) continue;
    let direction = DIRECTION[kind];
    if (item.delta.type === "vaultCreate") {
      direction = sameAddress(item.delta.vault, address) ? 1 : -1;
    } else if (item.delta.type === "vaultDistribution") {
      direction = sameAddress(item.delta.vault, address) ? -1 : 1;
    }
    if (direction === undefined) continue;
    flows.push({ t: item.time, usd: direction * usd });
  }
  return flows
    .map((flow, i) => ({ flow, i }))
    .sort((a, b) => a.flow.t - b.flow.t || a.i - b.i)
    .map(({ flow }) => flow);
}
