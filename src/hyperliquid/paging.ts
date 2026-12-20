/**
 * Forward paging for time-range endpoints (spec 02, fetch rule 1).
 *
 * - The last returned timestamp is the next `startTime` [Plan].
 * - That boundary is inclusive, so repeats are dropped by identity [Proposed].
 * - If a page returns nothing new, `startTime` advances by 1 ms [Proposed].
 * - Paging stops on an empty page or a page shorter than the page size [Proposed].
 */
export type PageForwardOptions<T> = {
  fetchPage: (startTime: number) => Promise<T[]>;
  timeOf: (item: T) => number;
  identityOf: (item: T) => string;
  pageSize: number;
  maxPages: number;
  startTime: number;
};

export type PageForwardResult<T> = {
  items: T[];
  /** True when the end of the data was reached within the page budget. */
  complete: boolean;
  pages: number;
};

export async function pageForward<T>(
  options: PageForwardOptions<T>,
): Promise<PageForwardResult<T>> {
  const { fetchPage, timeOf, identityOf, pageSize, maxPages } = options;
  const items: T[] = [];
  const seen = new Set<string>();
  let startTime = options.startTime;
  let pages = 0;

  while (pages < maxPages) {
    const page = await fetchPage(startTime);
    pages += 1;
    if (page.length === 0) return { items, complete: true, pages };

    let added = 0;
    let lastTime = startTime;
    for (const item of page) {
      const time = timeOf(item);
      if (time > lastTime) lastTime = time;
      const identity = identityOf(item);
      if (seen.has(identity)) continue;
      seen.add(identity);
      items.push(item);
      added += 1;
    }

    if (page.length < pageSize) return { items, complete: true, pages };
    startTime = added === 0 ? startTime + 1 : lastTime;
  }

  return { items, complete: false, pages };
}
