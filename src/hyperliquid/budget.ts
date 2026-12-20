/**
 * Hyperliquid's documented limit for info requests: this much weight a
 * minute for one IP address (spec 02). [Plan: "1,200 weight per minute"]
 */
export const RATE_LIMIT_WEIGHT_PER_MINUTE = 1_200;

/**
 * One allowance of rate-limit weight, shared by every client that is given
 * it (ADR 0027). A full allowance can be spent at once; it then comes back
 * evenly over a minute.
 */
export type WeightBudget = {
  /**
   * Takes `weight` for a request about to be sent. Returns how long the
   * caller must wait before sending it: 0 when the allowance covers it,
   * otherwise the time until it does. Callers are served in the order they
   * ask. Returns null, and takes nothing, when that wait is longer than
   * `maxWaitMs`.
   */
  take(weight: number, maxWaitMs: number): number | null;
  /** Takes weight that was only known once the answer arrived. Never waits. */
  charge(weight: number): void;
  /** Hyperliquid answered 429: whatever was left is gone, so everyone slows down. */
  drain(): void;
  /** What is left now. Negative while callers are waiting. */
  available(): number;
};

export function createWeightBudget(options: {
  perMinute: number;
  now?: () => number;
}): WeightBudget {
  const { perMinute } = options;
  const now = options.now ?? Date.now;
  const perMs = perMinute / 60_000;
  let left = perMinute;
  let at = now();

  function refill(): void {
    const time = now();
    if (time > at) left = Math.min(perMinute, left + (time - at) * perMs);
    at = time;
  }

  return {
    take(weight, maxWaitMs) {
      refill();
      const after = left - weight;
      const wait = after >= 0 ? 0 : Math.ceil(-after / perMs);
      if (wait > maxWaitMs) return null;
      left = after;
      return wait;
    },
    charge(weight) {
      refill();
      left -= weight;
    },
    drain() {
      refill();
      left = Math.min(left, 0);
    },
    available() {
      refill();
      return left;
    },
  };
}
