import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { cacheKey, diskCache, diskCacheFileName, memoryCache, noCache } from "@/hyperliquid/cache";

const temporary: string[] = [];
afterEach(async () => {
  await Promise.all(temporary.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

describe("cache", () => {
  it("gives the same key whatever the order of the request's fields", () => {
    const a = cacheKey({ type: "candleSnapshot", req: { coin: "BTC", interval: "1d" } });
    const b = cacheKey({ req: { interval: "1d", coin: "BTC" }, type: "candleSnapshot" });
    expect(a).toBe(b);
    expect(a).toBe('{"req":{"coin":"BTC","interval":"1d"},"type":"candleSnapshot"}');
  });

  it("gives different keys for different requests", () => {
    expect(cacheKey({ type: "userFillsByTime", user: "0xa", startTime: 0 })).not.toBe(
      cacheKey({ type: "userFillsByTime", user: "0xa", startTime: 1 }),
    );
  });

  it("memory cache round-trips and noCache stores nothing", async () => {
    const memory = memoryCache();
    await memory.set("k", { a: 1 });
    expect(await memory.get("k")).toEqual({ a: 1 });
    expect(await memory.get("other")).toBeUndefined();
    await noCache.set("k", 1);
    expect(await noCache.get("k")).toBeUndefined();
  });

  it("disk cache round-trips, survives a new instance and stores the request beside the response", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "hl-cache-"));
    temporary.push(dir);
    const key = cacheKey({ type: "portfolio", user: "0xabc" });
    expect(await diskCache(dir).get(key)).toBeUndefined();
    await diskCache(dir).set(key, [["day", { vlm: "0.0" }]]);
    expect(await diskCache(dir).get(key)).toEqual([["day", { vlm: "0.0" }]]);

    const files = await readdir(dir);
    expect(files).toEqual([diskCacheFileName(key)]);
    expect(files[0]).toMatch(/^portfolio-[0-9a-f]{24}\.json$/);
    const stored = JSON.parse(await readFile(path.join(dir, files[0]!), "utf8")) as {
      request: unknown;
    };
    expect(stored.request).toEqual({ type: "portfolio", user: "0xabc" });
  });
});
