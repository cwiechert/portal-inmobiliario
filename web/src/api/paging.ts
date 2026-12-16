import { ApiError, type FetchPage, type Page } from './types';

/** The server returns at most 1,000 rows per request. */
export const PAGE_SIZE = 1000;

type Attempt =
  | { complete: true; rows: unknown[] }
  | { complete: false; count: number; received: number };

/**
 * Loads every row of a query ordered by a unique key, `keyOf(row)`.
 *
 * Pages are read one after another, each starting after the last key of the previous one (keyset
 * paging). Unlike offsets, a row added or removed while the load runs cannot push an unchanged row
 * out of the pages still to come. The first page brings the total count; if the rows do not add up
 * to it (the data changed during the load), everything is fetched once more, and a second mismatch
 * is an error. Any failed page fails the whole load.
 *
 * `onPage` is called after each page with how many rows have arrived, and of how many.
 */
export async function fetchAllPages(
  fetchPage: FetchPage,
  keyOf: (row: unknown) => string,
  pageSize = PAGE_SIZE,
  onPage?: (read: number, total: number) => void,
): Promise<unknown[]> {
  const first = await fetchOnce(fetchPage, keyOf, pageSize, onPage);
  if (first.complete) {
    return first.rows;
  }
  const second = await fetchOnce(fetchPage, keyOf, pageSize, onPage);
  if (second.complete) {
    return second.rows;
  }
  throw new ApiError(
    'unknown',
    `Expected ${second.count} rows but received ${second.received}, twice in a row`,
  );
}

/**
 * Loads a query cut in parts that no row shares, all the parts at once, each as `fetchAllPages`
 * loads it: with its own count and its own second try. Most of a page's time is the way there
 * and back, so a few parts take a fraction of one chain of pages; how many the server bears is
 * said at `ID_PARTS`. The rows come ordered by key, as one chain would give them.
 *
 * A part that fails ends the load: the others ask for no further page and say no more. `onPage`
 * is called once every part has said how many rows it has, with the sums of all of them.
 */
export async function fetchAllParts<Part>(
  parts: readonly Part[],
  fetchPage: (part: Part, ...page: Parameters<FetchPage>) => Promise<Page>,
  keyOf: (row: unknown) => string,
  pageSize = PAGE_SIZE,
  onPage?: (read: number, total: number) => void,
): Promise<unknown[]> {
  const progress = new Map<Part, { read: number; total: number }>();
  let failed = false;

  const load = async (part: Part) => {
    try {
      return await fetchAllPages(
        async (afterId, limit) => {
          if (failed) {
            throw new ApiError('unknown', 'Another part of the load failed');
          }
          return fetchPage(part, afterId, limit);
        },
        keyOf,
        pageSize,
        (read, total) => {
          progress.set(part, { read, total });
          if (!failed && progress.size === parts.length) {
            const all = [...progress.values()];
            onPage?.(
              all.reduce((sum, one) => sum + one.read, 0),
              all.reduce((sum, one) => sum + one.total, 0),
            );
          }
        },
      );
    } catch (error) {
      failed = true;
      throw error;
    }
  };

  const keyed = (await Promise.all(parts.map(load)))
    .flat()
    .map((row) => ({ key: keyOf(row), row }));
  return keyed.sort((a, b) => (a.key < b.key ? -1 : 1)).map(({ row }) => row);
}

async function fetchOnce(
  fetchPage: FetchPage,
  keyOf: (row: unknown) => string,
  pageSize: number,
  onPage?: (read: number, total: number) => void,
): Promise<Attempt> {
  const first = await fetchPage(null, pageSize);
  const count = first.count;
  if (count === null) {
    throw new ApiError('unknown', 'The first page arrived without a row count');
  }

  const byKey = new Map<string, unknown>();
  let page = first.rows;
  for (;;) {
    for (const row of page) {
      byKey.set(keyOf(row), row);
    }
    onPage?.(byKey.size, count);
    const last = page.at(-1);
    if (page.length < pageSize || last === undefined) {
      break;
    }
    page = (await fetchPage(keyOf(last), pageSize)).rows;
    // The server orders by its own collation, so progress is checked by key, not by comparison.
    const next = page[0];
    if (next !== undefined && byKey.has(keyOf(next))) {
      throw new ApiError('unknown', 'A page repeated rows of an earlier page');
    }
  }

  if (byKey.size !== count) {
    return { complete: false, count, received: byKey.size };
  }
  return { complete: true, rows: [...byKey.values()] };
}
