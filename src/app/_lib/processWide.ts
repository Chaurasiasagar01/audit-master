/**
 * One value for the whole server process.
 *
 * A plain module-level `const` is not that: Next bundles pages and route
 * handlers apart, so each gets its own copy of every module and of whatever
 * the module holds. Measured on 2026-12-21: a visitor refused by /api/audit
 * was served by /a/<address>, each with its own count. State that must be
 * shared by every route is kept on `globalThis` under a registered symbol.
 */
export function processWide<T>(name: string, create: () => T): T {
  const store = globalThis as unknown as Record<symbol, T | undefined>;
  const key = Symbol.for(`agent-audit.${name}`);
  return (store[key] ??= create());
}
