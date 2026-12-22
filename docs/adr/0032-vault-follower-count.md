# ADR 0032: A vault's follower count is the listed holders, and a full list is a lower bound

- Status: Accepted (Priyansh, 2026-12-22: "Yes to everything else as built: … the '99+' follower count"). Built on Sagar's instruction of 2026-12-21, "build the vault follower count". The wording is still his to write.
- Date: 2026-12-21
- Source: open question 17. The plan lists "followers" among the vault details taken from `vaultDetails`.

## Context

`vaultDetails` returns a `followers` list. On day 1 it held 100 rows for HLP, one of them with `user: "Leader"`, and the list was set aside as "not a reliable follower count" and dropped from the inputs.

**Measured on 2026-12-21, on the 17 listed vaults:**

- Every list has exactly one row with `user: "Leader"` in place of an address: the leader's own share.
- No list has more than 100 rows. Six of the 17 have exactly 100.
- On lists that are not full, 8 of 11 vaults carry rows with an equity of zero: followers who withdrew everything. No full list had one.

So the list is exact for a vault with fewer than 100 holders, and a floor for a larger one.

## Decision

1. **A follower is a row with an address and an equity above zero.** The "Leader" row is not counted, and neither is a follower who has withdrawn everything.
2. **A list of 100 rows is full** (`VAULT_FOLLOWERS_LIST_MAX`), and the count is then a lower bound. The page shows it with a plus sign and says why: "99+ (Hyperliquid lists at most 100 holders, so there may be more)".
3. **The report carries both:** `subject.vault.followers` and `subject.vault.followersCapped`.
4. **The follower list stays in the raw inputs**, as returned, so it is inside `inputsHash`.
5. **The list is optional.** If Hyperliquid sends none, the audit still runs and the count is `null`, shown as "n/a". A list that is present and malformed is an upstream error, like any other.
6. **Report schema 5, method version 2.2.0.** Every report hash changes; no figure does.
7. It is shown in the vault block of the audit page, under the leader. It is not on the leaderboard, not in the verdict, and nothing is computed from it.

## Alternatives considered

- **Leave it out**, as before. The plan names it, and for most listed vaults (11 of 17) the count is exact.
- **Show "100+"** for a full list, as the question was first put. The list holds 99 followers and the leader, so "99+" is what was counted.
- **Count every row with an address**, zero equity included. That counts people who have left.
- **Page through the followers some other way.** No endpoint for it is known.

## Consequences

- For a large vault the figure says little: HLP shows "99+".
- Which holders a full list contains is not documented. If it were not the largest ones, the count would still be a lower bound.
- It is the count when the audit ran. It changes without any trade, and with it `inputsHash`, which already changed with every new reading.
- The raw inputs of a vault now hold its listed followers' addresses and equity. They are public on Hyperliquid, and the report itself carries only the count. The daily copies hold no inputs ([ADR 0025](0025-live-leaderboard.md)); the test fixtures already held these responses.
- The daily copies saved before this change hold reports of schema 3 and 4, and are not used as fallbacks until the next copy is saved ([ADR 0030](0030-funding-figure.md) has the same note).
