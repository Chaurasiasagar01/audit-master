# ADR 0038: A body that is not JSON is asked for again, and a daily copy carries over the report of an address it could not read

- Status: Accepted (Priyansh, 2026-12-22: "Retry a non-JSON answer up to 3 times, then skip that address and use yesterday's copy for it, rather than stopping the whole daily job."). The details marked Proposed below are settled: on 2026-12-22 Priyansh left the remaining choices to the developer ([ADR 0039](0039-delegated-decisions-and-alerts.md)), and they stand as built, with the limit of point 12 added.
- Date: 2026-12-22
- Source: open question 46. Adds to [ADR 0025](0025-live-leaderboard.md) and to fetch rule 4 of spec 02. Changes the rule of spec 06.2 that any failing address stops a copy.

## Context

In the measured run of 2026-12-21, Hyperliquid answered one request in 289 with a body that was not JSON. The client did not ask again, so a live audit failed with `upstream_error`, and a daily copy stopped at that address. The daily job has no cache between runs, so one such answer cost that day's copy until someone ran the job again.

## Decision

**The client**

1. A body that is not JSON is asked for again up to 3 times, so 4 attempts (`MAX_ATTEMPTS_ON_INVALID_JSON`), with the same backoff as a 429. After that the request fails with `upstream_error`, reason `invalid_json`, as before.
2. This applies to every caller: the daily copy, a live audit and the leaderboard.
3. The retries on a 429 and on a body that is not JSON are counted apart. **[Proposed]**
4. A retry is a request like any other: it waits for the weight allowance and stops at the client's deadline.

**The daily copy**

5. When the fetch for an address does not complete, the copy goes on and that address keeps the report of the copy `current.json` names, byte for byte. That is normally yesterday's.
6. The failures this covers are the ones the frozen-report fallback covers ([ADR 0024](0024-frozen-report-fallback.md)): `upstream_error` and `rate_limited`. Priyansh named the non-JSON answer; a timeout or a rate limit that outlasts its retries is the same kind of failure, so they are treated alike. **[Proposed]**
7. The copy says so. `carried.json` lists each such address with the date its report was audited for and the error code. The file exists only when a report was carried over, and it is in `SHA256SUMS`. A report carried over again keeps its first date.
8. The run prints each carried-over address, and a summary at the end.
9. The copy still stops, naming the address, when:
   - the failure is a finding about the address or the list (not an address, an agent wallet, no history, the wrong kind), or anything unexpected;
   - no earlier copy holds a report for the address, or the file does not hash to its row;
   - the earlier report was made with another method or schema version, so a copy never mixes two;
   - no address at all could be audited afresh. **[Proposed]**
10. A copy made with `--inputs` never carries over: it must reproduce from its inputs alone. The tests' copy is such a copy.
11. `pnpm snapshot --verify` checks a carried-over report like any other, by its hash, and checks that `carried.json` is well formed and names listed addresses.

## Consequences

- One bad answer no longer costs a day's copy, and usually costs nothing: the same request sent again was answered in the measured run.
- A live audit can take a few seconds longer when Hyperliquid answers badly, inside its deadline.
- A carried-over row shows yesterday's figures under today's date. Its `asOf` is the earlier report's, and `carried.json` names it. The site does not show this: the leaderboard file and its rows are unchanged in shape.
- When the site falls back to a frozen report that was carried over, its notice gives the copy's date, which is later than the report's. The report's own "as of" time is right.
- A report is carried for at most 7 days (`MAX_CARRIED_DAYS`), counted from the copy it was audited for. On the eighth day the job stops at that address and names it, so an address that can no longer be read is seen by a person and is not shown stale for ever. **[Decided 2026-12-22, [ADR 0039](0039-delegated-decisions-and-alerts.md)]** (point 12)
- The day after a method change, the earlier copy's reports are of the old method, so nothing can be carried over and a failing address stops the copy as it did before.
- No report, figure or hash changes. The method version stays 2.6.0.
