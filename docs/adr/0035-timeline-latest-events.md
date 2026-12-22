# ADR 0035: The timeline lists the latest 50 events, and a ledger past the budget is read from both ends

- Status: Accepted for what the handover for milestone 7 decided ("Show the latest events first, capped at about 50, with a note saying older events are not shown"). Accepted for how the latest events of a ledger past the budget are read (Priyansh, 2026-12-22: "Yes to everything else as built: … the 10,000-event approach"): the second reading, its 7 days and 2 pages, and what happens when it fails.
- Date: 2026-12-21
- Source: open question 10. Changes points 2 and 5 of [ADR 0023](0023-event-timeline.md).

## Context

An audit reads the ledger forward from the oldest event, at most 10,000 events, and the report listed the latest 500 of those. For an address with more than 10,000 events those 500 were years old: the recorded HLP vault's list ended on 4 September 2023. ADR 0023 said reading backwards "needs the endpoint's `endTime` behaviour measured first".

**Measured on 2026-12-21** on `userNonFundingLedgerUpdates` for the HLP vault:

| Request | Answer |
| --- | --- |
| `startTime: 0` | 2,000 events, ascending, 4 May 2023 to 1 June 2023 |
| `startTime: 0`, `endTime: now` | the same 2,000 |
| `startTime: 0`, `endTime:` the time of the 1,000th event | the first 1,000, the last one at `endTime`: the bound is inclusive |
| `startTime: now − 30 days` | 2,000 events, ascending, the first 12 days of the 30 |
| `startTime: now − 1 day` | 81 events, up to the present |
| `endTime` alone | HTTP 500 |

So the endpoint cannot be read backwards. It answers with the oldest 2,000 events at or after `startTime`, whatever `endTime` is, and `startTime` is required. The latest events are reached only by starting close enough to the present that the answer is not a full page. HLP has about 80 events a day.

Measured on the same day on the 26 listed addresses: none is past the budget. The largest ledger has 6,166 events. The second reading below is for addresses a visitor types in.

## Decision

1. **The report lists the latest 50 events read** (`TIMELINE_EVENTS_MAX`, was 500), and the page says older events are not shown. Totals by kind still cover every event read.
2. **A ledger within the budget is read as before**: one pass from the oldest, no extra request.
3. **A ledger past the budget is read a second time**, from 7 days before the start of the current UTC day (`LEDGER_TAIL_WINDOW_MS`) up to the end of that day, at most 2 pages (`LEDGER_TAIL_MAX_PAGES`). Both bounds are stable all day, so the request caches, like the BTC candles'.
4. **The inputs then hold both parts**, in time order, with `ledgerTailFrom` naming where the second starts. `ledgerComplete` stays false.
5. **The second reading is dropped, and the report is as before (earliest events, and it says so), when** it holds no event, or when 2 pages do not reach the end of the day. One reading that stops short of the present would be a second stretch of old events.
6. **When the first reading already reaches the last 7 days**, the second carries on from its last event, and if it reaches the end the ledger is complete.
7. **The report says what was not read**: `timeline.eventsGap` is `[from, to]`, the time of the last event of the first part and the start of the second. `schemaVersion` is 7.
8. **Every event read is used the same way.** The return index dates money movements from the second part as it does from the first ([ADR 0026](0026-flow-adjusted-return.md)). `methodVersion` is 2.5.0.

## Alternatives considered

- **Only shorten the list.** Enough for every listed address today, and it would leave the question that was asked (a vault past the budget) as it was.
- **Search backwards for the last event** with wider and wider windows. It finds the latest events of a ledger that has gone quiet, at several more requests for an address that already costs five.
- **A wider window.** 30 days is about 2,400 events for HLP, more than a page, for the same list of 50.
- **Keep the second part out of the return index**, to leave figures untouched. Two rules for what a read event means.

## Consequences

- An address past the budget costs one or two more requests, about 20 to 240 weight.
- **Figures can change for such an address**, and only for such an address: the money movements of the last week are now dated. On the recorded HLP vault the risk-adjusted return moved in the sixth decimal (41.661320 to 41.661319) and one more step counts as estimated (107, was 106). The golden figure files of the two hand-checked accounts are byte-identical.
- The step that straddles the start of the second part has its money movements dated for part of the step only. The same was already true of the step that straddles the end of the first part.
- A ledger past the budget that has gone quiet for a week still shows its earliest events. The page says so.
- The totals of such an address cover two separate stretches. The page names the stretch between them.
- Every report hash changed, because the report has a new field. A daily copy of an earlier method is not used as a fallback row ([ADR 0025](0025-live-leaderboard.md)).
- The test fixtures gained one recorded response: HLP's events of 13 to 20 December 2026 (825 events).
- The wording (`cappedWithLatest` and `listed` in `src/content/timeline.ts`, the method page's timeline section) is a stand-in for Priyansh's.
