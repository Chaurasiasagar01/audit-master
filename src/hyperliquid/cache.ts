import { createHash } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import type { InfoRequest } from "./client";

/**
 * A cache of validated Hyperliquid responses, keyed by request (ADR 0008).
 * The two callers of the fetch layer differ only in the cache they pass in:
 * the snapshot script uses the disk cache; the live route uses the platform
 * cache (added with the web app).
 */
export type ResponseCache = {
  get(key: string): Promise<unknown | undefined>;
  set(key: string, value: unknown): Promise<void>;
};

/** Stable key for a request: its JSON with keys sorted at every level. */
export function cacheKey(request: InfoRequest): string {
  return stableStringify(request);
}

function stableStringify(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  if (value !== null && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stableStringify(v)}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

/** Caches nothing. */
export const noCache: ResponseCache = {
  get: async () => undefined,
  set: async () => {},
};

export function memoryCache(): ResponseCache & { readonly size: number } {
  const store = new Map<string, unknown>();
  return {
    get: async (key) => store.get(key),
    set: async (key, value) => {
      store.set(key, value);
    },
    get size() {
      return store.size;
    },
  };
}

type DiskEntry = { request: unknown; response: unknown };

/** File name for a cached request: readable prefix plus a hash of the full key. */
export function diskCacheFileName(key: string): string {
  const digest = createHash("sha256").update(key).digest("hex").slice(0, 24);
  let prefix = "request";
  try {
    const parsed = JSON.parse(key) as { type?: unknown };
    if (typeof parsed.type === "string") prefix = parsed.type.replace(/[^A-Za-z0-9]/g, "");
  } catch {
    // Keys are always JSON in practice; fall back to the generic prefix.
  }
  return `${prefix}-${digest}.json`;
}

/**
 * Permanent cache on disk, one file per request, holding the request beside
 * its response so the files are readable on their own. Used by the snapshot
 * script, the reconcile script and the recorded test fixtures.
 */
export function diskCache(directory: string): ResponseCache {
  return {
    async get(key) {
      let text: string;
      try {
        text = await readFile(path.join(directory, diskCacheFileName(key)), "utf8");
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === "ENOENT") return undefined;
        throw error;
      }
      const entry = JSON.parse(text) as DiskEntry;
      return entry.response;
    },
    async set(key, value) {
      await mkdir(directory, { recursive: true });
      const file = path.join(directory, diskCacheFileName(key));
      const entry: DiskEntry = { request: JSON.parse(key) as unknown, response: value };
      const temporary = `${file}.${process.pid}.tmp`;
      await writeFile(temporary, `${JSON.stringify(entry)}\n`, "utf8");
      await rename(temporary, file);
    },
  };
}
