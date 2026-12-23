/**
 * When each listed address is due for a new audit (ADR 0025). Pure
 * arithmetic with no imports, so the browser can count down to it too.
 */

/** [Plan, handover of 2026-12-20] "Refresh every 3 hours." */
export const BOARD_REFRESH_MS = 3 * 60 * 60 * 1000;

const slotOffset = (index: number, count: number, periodMs: number): number =>
  count > 0 ? Math.floor((index * periodMs) / count) : 0;

/**
 * The slot an address is in at a time. A new slot number means the address
 * is due for a new audit. Address `index` of `count` changes slot
 * `index / count` of a period after address 0, so the list never falls due
 * all at once.
 */
export function refreshSlot(
  nowMs: number,
  index: number,
  count: number,
  periodMs: number = BOARD_REFRESH_MS,
): number {
  return Math.floor((nowMs + slotOffset(index, count, periodMs)) / periodMs);
}

/** When address `index` next changes slot, strictly after `nowMs`. */
export function nextSlotStart(
  nowMs: number,
  index: number,
  count: number,
  periodMs: number = BOARD_REFRESH_MS,
): number {
  const offset = slotOffset(index, count, periodMs);
  return (refreshSlot(nowMs, index, count, periodMs) + 1) * periodMs - offset;
}

/**
 * When the next address of the list falls due, strictly after `nowMs`: the
 * leaderboard's "next update". Null for an empty list.
 */
export function nextRefreshAt(
  nowMs: number,
  count: number,
  periodMs: number = BOARD_REFRESH_MS,
): number | null {
  let next: number | null = null;
  for (let index = 0; index < count; index += 1) {
    const due = nextSlotStart(nowMs, index, count, periodMs);
    if (next === null || due < next) next = due;
  }
  return next;
}
