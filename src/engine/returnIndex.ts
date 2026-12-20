import { parseDecimal } from "./round";
import type { Reading } from "./stitch";

export type ReturnIndex = {
  /** The record: readings from the first one with a positive account value. */
  readings: Reading[];
  /** Index value at each record reading; `index[0]` is 1. */
  index: number[];
  /**
   * Step return into each reading; `steps[0]` is null (no step), and a
   * skipped step is null. A floored step holds −1.
   */
  steps: Array<number | null>;
  /** Steps skipped because the previous account value was zero or negative. */
  skippedZeroValue: number;
  /** Steps whose return was below −100% and was floored at −100%. */
  floored: number;
};

/**
 * The return index (spec 03.2, ADR 0003):
 *
 *   r_t = (PnL_t − PnL_{t−1}) / AccountValue_{t−1},   I_0 = 1,   I_t = I_{t−1} × (1 + r_t)
 *
 * - The record starts at the first reading with a positive account value.
 * - A step whose previous account value is zero or negative is skipped.
 * - A step return below −1 is floored at −1; the index reaches 0 and stays there.
 *
 * Returns null when no reading has a positive account value.
 */
export function buildReturnIndex(stitched: Reading[]): ReturnIndex | null {
  const start = stitched.findIndex((reading) => parseDecimal(reading.accountValue) > 0);
  if (start < 0) return null;

  const readings = stitched.slice(start);
  const index: number[] = [1];
  const steps: Array<number | null> = [null];
  let skippedZeroValue = 0;
  let floored = 0;

  for (let i = 1; i < readings.length; i += 1) {
    const previous = readings[i - 1]!;
    const previousValue = parseDecimal(previous.accountValue);
    const previousIndex = index[i - 1]!;
    if (previousValue <= 0) {
      skippedZeroValue += 1;
      steps.push(null);
      index.push(previousIndex);
      continue;
    }
    let stepReturn = (readings[i]!.pnl - previous.pnl) / previousValue;
    if (stepReturn < -1) {
      stepReturn = -1;
      floored += 1;
    }
    steps.push(stepReturn);
    index.push(previousIndex * (1 + stepReturn));
  }

  return { readings, index, steps, skippedZeroValue, floored };
}
