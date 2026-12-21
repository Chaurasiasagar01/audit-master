/**
 * The per-visitor limit on new audits (ADR 0028, open question 5).
 *
 * A visitor is an IP address. Only an audit that has to be computed is
 * taken from the allowance: a report read back from the cache costs
 * Hyperliquid nothing.
 *
 * No I/O here, so the rule can be tested alone.
 */

/** [Proposed] How many new audits one visitor may start at once. */
export const VISITOR_AUDITS_BURST = 5;
/** [Proposed] One more becomes available this often, up to the burst. */
export const VISITOR_AUDIT_REFILL_SECONDS = 60;
/** Visitors remembered at once, so the table cannot grow without end. */
export const VISITORS_REMEMBERED_MAX = 10_000;

/** Requests whose address cannot be read share this one allowance. */
export const UNKNOWN_VISITOR = "unknown";

/**
 * Milliseconds on a clock that only this process reads. Not the date: the
 * limit is consulted while a page renders, where Next refuses `Date.now()`
 * because a rendered date can go stale, and elapsed time is all it needs.
 */
const monotonicNow = (): number => performance.now();

export type VisitorLimiter = {
  /**
   * How many milliseconds until the visitor may start a new audit: 0 when
   * one is available now. Takes nothing.
   */
  waitMs(visitor: string): number;
  /**
   * Takes one audit from the visitor's allowance, because one ran for them.
   * Never refuses: an audit that ran without one left is owed, and delays
   * the visitor's next by that much.
   */
  charge(visitor: string): void;
  /** How many visitors are remembered now. */
  size(): number;
};

export function createVisitorLimiter(
  options: {
    burst?: number;
    refillSeconds?: number;
    maxVisitors?: number;
    now?: () => number;
  } = {},
): VisitorLimiter {
  const burst = options.burst ?? VISITOR_AUDITS_BURST;
  const refillMs = (options.refillSeconds ?? VISITOR_AUDIT_REFILL_SECONDS) * 1_000;
  const maxVisitors = options.maxVisitors ?? VISITORS_REMEMBERED_MAX;
  const now = options.now ?? monotonicNow;
  /** What each visitor had left, and when that was true. Oldest entry first. */
  const visitors = new Map<string, { left: number; at: number }>();

  function leftNow(visitor: string, time: number): number {
    const entry = visitors.get(visitor);
    if (entry === undefined) return burst;
    return Math.min(burst, entry.left + Math.max(0, time - entry.at) / refillMs);
  }

  function forgetSome(time: number): void {
    // A visitor whose allowance is full again is the same as one never seen.
    for (const visitor of visitors.keys()) {
      if (leftNow(visitor, time) >= burst) visitors.delete(visitor);
    }
    // Still too many: the ones who came first go first.
    for (const visitor of visitors.keys()) {
      if (visitors.size < maxVisitors) break;
      visitors.delete(visitor);
    }
  }

  return {
    waitMs(visitor) {
      const left = leftNow(visitor, now());
      return left >= 1 ? 0 : Math.ceil((1 - left) * refillMs);
    },
    charge(visitor) {
      const time = now();
      const left = leftNow(visitor, time);
      if (!visitors.has(visitor) && visitors.size >= maxVisitors) forgetSome(time);
      visitors.set(visitor, { left: left - 1, at: time });
    },
    size: () => visitors.size,
  };
}

/**
 * The addresses this server process has just seen an answer for, and until
 * when that answer is kept. A visitor with nothing left may still open
 * these: they are read back from the cache and cost nothing.
 *
 * It is a hint, not the cache: an answer cached by another process is not
 * known here, and one named here may have just expired.
 */
export type WarmAddresses = {
  mark(address: string, seconds: number): void;
  has(address: string): boolean;
  size(): number;
};

export function createWarmAddresses(
  options: { max?: number; now?: () => number } = {},
): WarmAddresses {
  const max = options.max ?? VISITORS_REMEMBERED_MAX;
  const now = options.now ?? monotonicNow;
  const until = new Map<string, number>();
  return {
    mark(address, seconds) {
      const time = now();
      if (!until.has(address) && until.size >= max) {
        for (const [known, end] of until) if (end <= time) until.delete(known);
        for (const known of until.keys()) {
          if (until.size < max) break;
          until.delete(known);
        }
      }
      until.set(address, Math.max(until.get(address) ?? 0, time + seconds * 1_000));
    },
    has: (address) => (until.get(address) ?? 0) > now(),
    size: () => until.size,
  };
}

/** The eight groups of an IPv6 address as numbers, or null when it is not one. */
function ipv6Groups(address: string): number[] | null {
  const halves = address.split("::");
  if (halves.length > 2) return null;
  const parse = (part: string): number[] | null => {
    if (part === "") return [];
    const groups = part
      .split(":")
      .map((group) => (/^[0-9a-f]{1,4}$/.test(group) ? parseInt(group, 16) : NaN));
    return groups.some(Number.isNaN) ? null : groups;
  };
  const head = parse(halves[0]!);
  const tail = halves.length === 2 ? parse(halves[1]!) : [];
  if (head === null || tail === null) return null;
  if (halves.length === 1) return head.length === 8 ? head : null;
  const gap = 8 - head.length - tail.length;
  return gap < 1 ? null : [...head, ...Array<number>(gap).fill(0), ...tail];
}

/**
 * The visitor a request comes from: its IP address as the host reports it.
 *
 * `x-real-ip`, then the first entry of `x-forwarded-for`. The host must set
 * these itself for the limit to mean anything (Vercel does); behind nothing,
 * a caller could write its own. An IPv6 address counts by its /64, because
 * one subscriber holds a whole /64. Anything unreadable is one shared visitor.
 */
export function visitorKey(header: (name: string) => string | null): string {
  const raw = (header("x-real-ip") ?? header("x-forwarded-for")?.split(",")[0] ?? "")
    .trim()
    .toLowerCase();
  if (raw === "") return UNKNOWN_VISITOR;
  // An IPv4 address carried inside an IPv6 one.
  const mapped = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/.exec(raw);
  if (mapped) return mapped[1]!;
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(raw)) return raw;
  const groups = ipv6Groups(raw);
  if (groups === null) return UNKNOWN_VISITOR;
  return `${groups
    .slice(0, 4)
    .map((group) => group.toString(16))
    .join(":")}::/64`;
}
