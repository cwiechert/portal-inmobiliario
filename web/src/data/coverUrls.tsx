// Signed URLs of the cover pictures. The bucket is private: a picture is reached through a URL
// the server signs, valid for 7 days. Every cover is signed once, in batches, and the URLs are
// kept in the browser, so a reload inside that week asks the server only for the new listings.
import {
  keepPreviousData,
  type QueryClient,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { createContext, type ReactNode, use, useCallback, useMemo, useRef } from 'react';
import { z } from 'zod';
import { useApi } from '@/api';
import type { Api, SignedUrl } from '@/api/types';
import { useSession } from '@/auth/AuthProvider';
import { browserStore, type KeyValueStore } from '@/lib/storage';
import { HOUR } from './queryClient';
import type { ListingRow } from './schema';

/** A signed URL gives 7 days of access to one picture of the private bucket. */
export const COVER_URL_SECONDS = 7 * 24 * 60 * 60;
/** A URL this close to its end is signed again, so it does not expire while the app is open. */
const RENEW_BEFORE_MS = 12 * HOUR;
const STORAGE_PREFIX = 'pi:cover-urls:v1:';

const CoverUrlsSchema = z.record(z.string(), z.object({ url: z.string(), expiresAt: z.number() }));
/** Signed URL by storage path. `expiresAt` is a browser timestamp in milliseconds. */
export type CoverUrls = z.infer<typeof CoverUrlsSchema>;

/** The mode keeps mock and real data apart on the same origin; the user id, two accounts. */
export function coverUrlsKey(userId: string): string {
  return `${STORAGE_PREFIX}${import.meta.env.MODE}:${userId}`;
}

/** The saved URLs, or none when there is nothing usable. */
export function readCoverUrls(store: KeyValueStore, key: string): CoverUrls {
  try {
    return CoverUrlsSchema.parse(JSON.parse(store.get(key) ?? '{}'));
  } catch {
    return {};
  }
}

/** The saved URLs still worth using: of a wanted picture and not about to expire. */
export function usableCoverUrls(
  saved: CoverUrls,
  wanted: readonly string[],
  now: number,
): CoverUrls {
  const usable: CoverUrls = {};
  for (const path of wanted) {
    const entry = saved[path];
    if (entry && entry.expiresAt - now > RENEW_BEFORE_MS) {
      usable[path] = entry;
    }
  }
  return usable;
}

/** What the server signed, as cache entries. A path it could not sign is left out. */
export function toCoverUrls(signed: readonly SignedUrl[], now: number): CoverUrls {
  const urls: CoverUrls = {};
  for (const { path, url } of signed) {
    if (url !== null) {
      urls[path] = { url, expiresAt: now + COVER_URL_SECONDS * 1000 };
    }
  }
  return urls;
}

/**
 * Removes every saved URL. Each one opens a private picture for up to 7 days, so they go when
 * the session ends.
 */
export function clearCoverUrls(store: KeyValueStore = browserStore()) {
  for (const key of store.keys()) {
    if (key.startsWith(STORAGE_PREFIX)) {
      store.remove(key);
    }
  }
}

/**
 * The query behind CoverUrlsProvider: the URL of every cover of `rows`. It asks the server only
 * for the covers without a usable saved URL, and saves the result.
 */
export function coverUrlsQuery(options: {
  api: Pick<Api, 'signCoverUrls'>;
  queryClient: QueryClient;
  store: KeyValueStore;
  userId: string;
  /** When the listings arrived: a new load checks the covers again. */
  loadedAt: number;
  rows: readonly Pick<ListingRow, 'cover_path'>[];
}) {
  const { api, queryClient, store, userId, loadedAt, rows } = options;
  const queryKey = ['cover-urls', userId, loadedAt];
  return {
    queryKey,
    queryFn: async (): Promise<CoverUrls> => {
      const wanted = [...new Set(rows.flatMap((row) => row.cover_path ?? []))];
      // The browser clock only decides when to sign again; a wrong clock costs a request.
      const now = Date.now();
      const kept = usableCoverUrls(readCoverUrls(store, coverUrlsKey(userId)), wanted, now);
      const missing = wanted.filter((path) => !(path in kept));
      let urls = kept;
      if (missing.length > 0) {
        // The saved pictures show at once, and stay if signing the others fails.
        queryClient.setQueryData(queryKey, kept);
        const signed = await api.signCoverUrls(missing, COVER_URL_SECONDS);
        if (!queryClient.getQueryState(queryKey)) {
          // Signed out meanwhile: AuthProvider removed this query and the saved URLs. Each URL
          // opens a private picture, so they are not put back.
          return kept;
        }
        urls = { ...kept, ...toCoverUrls(signed, now) };
      }
      store.set(coverUrlsKey(userId), JSON.stringify(urls));
      return urls;
    },
    staleTime: Number.POSITIVE_INFINITY,
  };
}

type CoverUrlsContextValue = {
  /** Null until the saved URLs have been read. */
  urls: CoverUrls | null;
  /** True while the server is signing: a cover without a URL may still get one. */
  signing: boolean;
  /** Signs one path again after its picture failed to load. Does it once per path. */
  renew: (path: string) => void;
};

const CoverUrlsContext = createContext<CoverUrlsContextValue | null>(null);

/**
 * Signs the covers of `rows` and offers them to useCoverUrl(). `loadedAt` is when the listings
 * arrived: a new load checks the covers again.
 */
export function CoverUrlsProvider(props: {
  rows: readonly ListingRow[];
  loadedAt: number;
  children: ReactNode;
}) {
  const { rows, loadedAt, children } = props;
  const api = useApi();
  const { userId } = useSession();
  const queryClient = useQueryClient();
  const store = useMemo(() => browserStore(), []);
  const query = useMemo(
    () => coverUrlsQuery({ api, queryClient, store, userId, loadedAt, rows }),
    [api, queryClient, store, userId, loadedAt, rows],
  );
  const { queryKey } = query;
  const { data, isFetching } = useQuery({ ...query, placeholderData: keepPreviousData });

  const renewed = useRef(new Set<string>());
  const renew = useCallback(
    (path: string) => {
      if (renewed.current.has(path)) {
        return;
      }
      renewed.current.add(path);
      api.signCoverUrls([path], COVER_URL_SECONDS).then(
        (signed) => {
          const fresh = toCoverUrls(signed, Date.now());
          // After a sign-out the query is gone: nothing is updated and nothing is saved.
          const urls = queryClient.setQueryData<CoverUrls>(queryKey, (current) => {
            if (!current) {
              return current;
            }
            // Without a new URL the dead one goes too, and the next load asks for it again.
            const { [path]: _dead, ...others } = current;
            return { ...others, ...fresh };
          });
          if (urls) {
            store.set(coverUrlsKey(userId), JSON.stringify(urls));
          }
        },
        () => {
          // The picture keeps its placeholder.
        },
      );
    },
    [api, queryClient, queryKey, store, userId],
  );

  const value = useMemo(
    () => ({ urls: data ?? null, signing: isFetching, renew }),
    [data, isFetching, renew],
  );
  return <CoverUrlsContext value={value}>{children}</CoverUrlsContext>;
}

export type CoverUrl = {
  /** Null while `pending`, and when the listing has no cover or it could not be signed. */
  url: string | null;
  /** True while the URL may still arrive. */
  pending: boolean;
  /** Call when the picture fails to load: its URL is signed again, once. */
  renew: () => void;
};

export function useCoverUrl(path: string | null): CoverUrl {
  const context = use(CoverUrlsContext);
  if (!context) {
    throw new Error('useCoverUrl() needs a <CoverUrlsProvider> above it');
  }
  const { urls, signing, renew } = context;
  const url = path === null ? null : (urls?.[path]?.url ?? null);
  return {
    url,
    pending: path !== null && url === null && (urls === null || signing),
    renew: () => {
      if (path !== null) {
        renew(path);
      }
    },
  };
}
