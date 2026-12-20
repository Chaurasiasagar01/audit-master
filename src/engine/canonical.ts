/**
 * Canonical JSON (spec 04.1 rule 5): UTF-8, object keys sorted by code
 * point, no insignificant whitespace, arrays in their given order, numbers
 * and strings as JSON.stringify prints them. `undefined` properties are
 * omitted. Non-finite numbers are refused rather than written as null.
 */
export function canonicalJson(value: unknown): string {
  if (value === null) return "null";
  switch (typeof value) {
    case "number":
      if (!Number.isFinite(value))
        throw new Error("Canonical JSON cannot hold a non-finite number.");
      return JSON.stringify(value === 0 ? 0 : value);
    case "string":
    case "boolean":
      return JSON.stringify(value);
    case "object": {
      if (Array.isArray(value)) {
        return `[${value.map((item) => canonicalJson(item === undefined ? null : item)).join(",")}]`;
      }
      const record = value as Record<string, unknown>;
      const keys = Object.keys(record)
        .filter((key) => record[key] !== undefined)
        .sort(compareCodePoints);
      return `{${keys.map((key) => `${JSON.stringify(key)}:${canonicalJson(record[key])}`).join(",")}}`;
    }
    default:
      throw new Error(`Canonical JSON cannot hold a ${typeof value}.`);
  }
}

/** Orders strings by Unicode code point (not by UTF-16 unit, not by locale). */
export function compareCodePoints(a: string, b: string): number {
  const left = Array.from(a);
  const right = Array.from(b);
  const shared = left.length < right.length ? left.length : right.length;
  for (let i = 0; i < shared; i += 1) {
    const difference = left[i]!.codePointAt(0)! - right[i]!.codePointAt(0)!;
    if (difference !== 0) return difference;
  }
  return left.length - right.length;
}
