import { beforeEach, describe, expect, it, vi } from 'vitest';
import { supabaseApi } from './supabaseApi';
import { ApiError } from './types';

// The Supabase client is replaced by one that records what the storage server is asked: no
// request leaves the machine, and no environment value is read.
const storage = vi.hoisted(() => ({ from: vi.fn(), createSignedUrls: vi.fn() }));
vi.mock('@/lib/supabase', () => ({
  supabase: { storage: { from: storage.from } },
  isAuthApiError: () => false,
  isAuthRetryableFetchError: () => false,
}));

type Answer = {
  data: { path: string; signedUrl: string; error: string | null }[] | null;
  error: { message: string; status?: number } | null;
};

/** What the server answers for a chunk: every path signed, but those named in `failed`. */
function signedAnswer(paths: string[], failed: string[] = []): Answer {
  return {
    data: paths.map((path) =>
      failed.includes(path)
        ? { path, signedUrl: '', error: 'Object not found' }
        : { path, signedUrl: `https://example.test/${path}?token=t`, error: null },
    ),
    error: null,
  };
}

/** The requests made so far, each with the function that answers it. */
function pendingRequests() {
  const requests: { paths: string[]; answer: (answer: Answer) => void }[] = [];
  storage.createSignedUrls.mockImplementation(
    (paths: string[]) =>
      new Promise<Answer>((resolve) => {
        requests.push({ paths, answer: resolve });
      }),
  );
  return requests;
}

const pathsOf = (count: number) =>
  Array.from({ length: count }, (_, index) => `MLC${index}/00.webp`);

beforeEach(() => {
  storage.createSignedUrls.mockReset();
  storage.from.mockReset();
  storage.from.mockReturnValue({ createSignedUrls: storage.createSignedUrls });
});

describe('signCoverUrls', () => {
  it('asks for every chunk of 500 paths at the same time', async () => {
    const requests = pendingRequests();
    const paths = pathsOf(1_200);

    const signing = supabaseApi.signCoverUrls(paths, 3_600);
    // Nothing has been answered yet, and all three requests are already out.
    expect(requests.map((request) => request.paths.length)).toEqual([500, 500, 200]);
    expect(storage.from).toHaveBeenCalledWith('property-pictures');
    expect(storage.createSignedUrls).toHaveBeenCalledWith(paths.slice(0, 500), 3_600);

    for (const request of requests) {
      request.answer(signedAnswer(request.paths));
    }
    expect(await signing).toHaveLength(1_200);
  });

  it('keeps the order of the paths, whichever chunk is answered first', async () => {
    const requests = pendingRequests();
    const paths = pathsOf(1_200);

    const signing = supabaseApi.signCoverUrls(paths, 3_600);
    for (const request of [...requests].reverse()) {
      request.answer(signedAnswer(request.paths));
      await Promise.resolve();
    }
    const signed = await signing;
    expect(signed.map((item) => item.path)).toEqual(paths);
    expect(signed[0]).toEqual({ path: paths[0], url: `https://example.test/${paths[0]}?token=t` });
    expect(signed[1_199]?.url).toBe(`https://example.test/${paths[1_199]}?token=t`);
  });

  it('gives no URL for a path the server could not sign', async () => {
    storage.createSignedUrls.mockImplementation(async (paths: string[]) =>
      signedAnswer(paths, ['MLC1/00.webp']),
    );
    expect(await supabaseApi.signCoverUrls(pathsOf(3), 60)).toEqual([
      { path: 'MLC0/00.webp', url: 'https://example.test/MLC0/00.webp?token=t' },
      { path: 'MLC1/00.webp', url: null },
      { path: 'MLC2/00.webp', url: 'https://example.test/MLC2/00.webp?token=t' },
    ]);
  });

  it('fails as a whole when one chunk fails, with the kind of the error', async () => {
    const answers: Answer[] = [
      signedAnswer(pathsOf(500)),
      { data: null, error: { message: 'new row violates row-level security', status: 403 } },
    ];
    storage.createSignedUrls.mockImplementation(async () => answers.shift());
    const refused = await supabaseApi.signCoverUrls(pathsOf(700), 60).catch((error) => error);
    expect(refused).toBeInstanceOf(ApiError);
    expect(refused.code).toBe('forbidden');

    // No status: the request never got an answer.
    storage.createSignedUrls.mockImplementation(async () => ({
      data: null,
      error: { message: 'Failed to fetch' },
    }));
    await expect(supabaseApi.signCoverUrls(pathsOf(700), 60)).rejects.toMatchObject({
      name: 'ApiError',
      code: 'network',
    });
  });

  it('asks for nothing when there is no path', async () => {
    expect(await supabaseApi.signCoverUrls([], 60)).toEqual([]);
    expect(storage.createSignedUrls).not.toHaveBeenCalled();
  });
});
