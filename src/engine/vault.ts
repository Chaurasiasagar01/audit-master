import { VAULT_FOLLOWERS_LIST_MAX } from "./constants";
import type { VaultMeta } from "./inputs";
import { parseDecimal } from "./round";

export type VaultFollowers = {
  /**
   * Followers holding a share of the vault, among those Hyperliquid lists.
   * Null when the response carried no list.
   */
  count: number | null;
  /** The list was full, so there may be more followers than `count`. */
  capped: boolean;
};

/**
 * The vault's follower count (ADR 0032), from the `followers` list of
 * `vaultDetails`. Three things about that list [Measured 2026-12-21, on the
 * 17 listed vaults]:
 *
 * - it holds at most 100 rows, so a full list is a lower bound, not a count;
 * - one row is the leader, with `user: "Leader"` in place of an address;
 * - a follower who has withdrawn everything stays on a list that is not
 *   full, with an equity of zero.
 *
 * So a follower is a row with an address and an equity above zero.
 */
export function vaultFollowers(vault: VaultMeta): VaultFollowers {
  const rows = vault.followers;
  if (rows === undefined) return { count: null, capped: false };
  let count = 0;
  for (const row of rows) {
    if (row.user.startsWith("0x") && parseDecimal(row.vaultEquity) > 0) count += 1;
  }
  return { count, capped: rows.length >= VAULT_FOLLOWERS_LIST_MAX };
}
