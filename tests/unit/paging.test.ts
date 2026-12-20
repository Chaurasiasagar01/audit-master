import { describe, expect, it } from "vitest";
import { pageForward } from "@/hyperliquid/paging";

type Item = { time: number; id: string };
const item = (time: number, id = String(time)): Item => ({ time, id });

/** A fake endpoint: returns the first `pageSize` items at or after startTime. */
function endpoint(all: Item[], pageSize: number) {
  const starts: number[] = [];
  const fetchPage = async (startTime: number) => {
    starts.push(startTime);
    return all.filter((i) => i.time >= startTime).slice(0, pageSize);
  };
  return { fetchPage, starts };
}

const base = { timeOf: (i: Item) => i.time, identityOf: (i: Item) => i.id, startTime: 0 };

describe("pageForward", () => {
  it("stops on a page shorter than the page size", async () => {
    const { fetchPage, starts } = endpoint([item(1), item(2)], 3);
    const result = await pageForward({ ...base, fetchPage, pageSize: 3, maxPages: 5 });
    expect(result.items.map((i) => i.time)).toEqual([1, 2]);
    expect(result.complete).toBe(true);
    expect(starts).toEqual([0]);
  });

  it("stops on an empty page", async () => {
    const { fetchPage } = endpoint([], 3);
    expect(await pageForward({ ...base, fetchPage, pageSize: 3, maxPages: 5 })).toEqual({
      items: [],
      complete: true,
      pages: 1,
    });
  });

  it("uses the last timestamp as the next startTime and drops the repeated boundary item", async () => {
    const all = [1, 2, 3, 4, 5, 6, 7].map((t) => item(t));
    const { fetchPage, starts } = endpoint(all, 3);
    const result = await pageForward({ ...base, fetchPage, pageSize: 3, maxPages: 10 });
    expect(result.items.map((i) => i.time)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(starts).toEqual([0, 3, 5, 7]);
    expect(result.complete).toBe(true);
  });

  it("keeps distinct items that share a timestamp across a page boundary", async () => {
    const all = [item(1), item(2, "2a"), item(2, "2b"), item(2, "2c"), item(3)];
    const { fetchPage } = endpoint(all, 2);
    const result = await pageForward({ ...base, fetchPage, pageSize: 2, maxPages: 10 });
    // 2c sits beyond a full page of timestamp 2, so it cannot be reached: a known limit of
    // paging by time. Nothing is duplicated and paging still ends.
    expect(result.items.map((i) => i.id)).toEqual(["1", "2a", "2b", "3"]);
    expect(result.complete).toBe(true);
  });

  it("advances by 1 ms when a full page holds nothing new", async () => {
    const all = [item(5, "a"), item(5, "b"), item(9)];
    const { fetchPage, starts } = endpoint(all, 2);
    const result = await pageForward({ ...base, fetchPage, pageSize: 2, maxPages: 10 });
    expect(starts).toEqual([0, 5, 6]);
    expect(result.items.map((i) => i.id)).toEqual(["a", "b", "9"]);
  });

  it("reports an incomplete result when the page budget runs out", async () => {
    const all = Array.from({ length: 50 }, (_, i) => item(i + 1));
    const { fetchPage } = endpoint(all, 3);
    const result = await pageForward({ ...base, fetchPage, pageSize: 3, maxPages: 2 });
    expect(result.complete).toBe(false);
    expect(result.pages).toBe(2);
    expect(result.items.map((i) => i.time)).toEqual([1, 2, 3, 4, 5]);
  });
});
