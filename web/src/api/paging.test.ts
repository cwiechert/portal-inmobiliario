import { describe, expect, it } from 'vitest';
import { fetchAllPages } from './paging';
import { ApiError, type Page } from './types';

type Row = { id: string };

const keyOf = (row: unknown) => (row as Row).id;

function rowsFor(total: number, prefix = 'MLC'): Row[] {
  return Array.from({ length: total }, (_, index) => ({
    id: `${prefix}${String(index).padStart(6, '0')}`,
  }));
}

/**
 * A fake server over a table it reads at each call, sorted by id like `.order('id')`.
 * `beforeCall(n)` runs before call n (0-based), to change the table between requests.
 */
function server(table: Row[], beforeCall: (call: number, table: Row[]) => void = () => {}) {
  const calls: Array<string | null> = [];
  const fetchPage = async (afterId: string | null, limit: number): Promise<Page> => {
    beforeCall(calls.length, table);
    calls.push(afterId);
    const sorted = [...table].sort((a, b) => (a.id < b.id ? -1 : 1));
    const start = afterId === null ? 0 : sorted.findIndex((row) => row.id > afterId);
    const rows = start === -1 ? [] : sorted.slice(start, start + limit);
    return { rows, count: afterId === null ? table.length : null };
  };
  return { fetchPage, calls };
}

describe('fetchAllPages', () => {
  it('loads 1,995 rows in two pages, the second starting after the last id of the first', async () => {
    const table = rowsFor(1995);
    const { fetchPage, calls } = server(table);

    const rows = await fetchAllPages(fetchPage, keyOf);

    expect(rows).toEqual(table);
    expect(calls).toEqual([null, 'MLC000999']);
  });

  it('asks for one more page when the last one is exactly full', async () => {
    const { fetchPage, calls } = server(rowsFor(4));
    await fetchAllPages(fetchPage, keyOf, 2);
    expect(calls).toEqual([null, 'MLC000001', 'MLC000003']);
  });

  it('keeps every unchanged row when a sync delists and adds rows during the load', async () => {
    const table = rowsFor(1987);
    const { fetchPage } = server(table, (call, current) => {
      if (call === 1) {
        // One commit between the pages: three rows of page 1 delisted, three new rows added.
        for (const id of ['MLC000010', 'MLC000020', 'MLC000030']) {
          current.splice(
            current.findIndex((row) => row.id === id),
            1,
          );
        }
        current.push(...rowsFor(3, 'MLD'));
      }
    });

    const rows = (await fetchAllPages(fetchPage, keyOf)) as Row[];
    const ids = new Set(rows.map((row) => row.id));

    // With offsets, rows 1000-1002 would shift into page 1 and never be read.
    for (const id of ['MLC001000', 'MLC001001', 'MLC001002', 'MLC001986']) {
      expect(ids.has(id)).toBe(true);
    }
  });

  it('retries once when the rows do not add up to the count', async () => {
    const table = rowsFor(4);
    const { fetchPage, calls } = server(table, (call, current) => {
      if (call === 1) {
        current.pop(); // a row was delisted after the count was taken
      }
    });

    const rows = await fetchAllPages(fetchPage, keyOf, 2);

    expect(rows).toEqual(rowsFor(3));
    // First try: null, then after MLC000001 (1 row back, so it stops). Second try: null, then after MLC000001.
    expect(calls).toEqual([null, 'MLC000001', null, 'MLC000001']);
  });

  it('says after each page how many rows have arrived, and starts again with a second try', async () => {
    const said: [number, number][] = [];
    const { fetchPage } = server(rowsFor(5), (call, current) => {
      if (call === 2) {
        current.pop(); // the last page of the first try comes short of the count
      }
    });

    await fetchAllPages(fetchPage, keyOf, 2, (read, total) => said.push([read, total]));

    expect(said).toEqual([
      [2, 5],
      [4, 5],
      [4, 5],
      [2, 4],
      [4, 4],
      [4, 4],
    ]);
  });

  it('fails after a second mismatch', async () => {
    const table = rowsFor(4);
    // The count says 5, but only 4 rows exist.
    const fetchPage = async (afterId: string | null): Promise<Page> => {
      if (afterId === null) return { rows: table.slice(0, 2), count: 5 };
      return { rows: afterId === 'MLC000001' ? table.slice(2) : [], count: null };
    };

    await expect(fetchAllPages(fetchPage, keyOf, 2)).rejects.toThrow(
      'Expected 5 rows but received 4',
    );
  });

  it('rejects the whole load when one page fails', async () => {
    const table = rowsFor(1995);
    const fetchPage = async (afterId: string | null): Promise<Page> => {
      if (afterId !== null) {
        throw new ApiError('network', 'Failed to fetch');
      }
      return { rows: table.slice(0, 1000), count: table.length };
    };

    await expect(fetchAllPages(fetchPage, keyOf)).rejects.toMatchObject({ code: 'network' });
  });

  it('fails when a page repeats rows instead of moving forward', async () => {
    const table = rowsFor(4);
    const fetchPage = async (): Promise<Page> => ({ rows: table.slice(0, 2), count: 4 });

    await expect(fetchAllPages(fetchPage, keyOf, 2)).rejects.toThrow('repeated rows');
  });

  it('fails when the first page has no count', async () => {
    const fetchPage = async (): Promise<Page> => ({ rows: [], count: null });
    await expect(fetchAllPages(fetchPage, keyOf)).rejects.toBeInstanceOf(ApiError);
  });
});
