// A small key-value store over localStorage. Code receives it as an argument, so unit tests and
// browsers that block storage use memory instead.

export type KeyValueStore = {
  get(key: string): string | null;
  set(key: string, value: string): void;
  remove(key: string): void;
  keys(): string[];
};

export function memoryStore(): KeyValueStore {
  const values = new Map<string, string>();
  return {
    get: (key) => values.get(key) ?? null,
    set: (key, value) => {
      values.set(key, value);
    },
    remove: (key) => {
      values.delete(key);
    },
    keys: () => [...values.keys()],
  };
}

/**
 * localStorage when it works. It throws when the browser blocks it or when it is full; a value
 * that could not be saved is kept in memory until the page reloads.
 */
export function browserStore(): KeyValueStore {
  const memory = memoryStore();
  return {
    get(key) {
      const kept = memory.get(key);
      if (kept !== null) {
        return kept;
      }
      try {
        return localStorage.getItem(key);
      } catch {
        return null;
      }
    },
    set(key, value) {
      try {
        localStorage.setItem(key, value);
        memory.remove(key);
      } catch {
        memory.set(key, value);
      }
    },
    remove(key) {
      memory.remove(key);
      try {
        localStorage.removeItem(key);
      } catch {
        // Nothing was stored there.
      }
    },
    keys() {
      const keys = new Set(memory.keys());
      try {
        for (let index = 0; index < localStorage.length; index += 1) {
          const key = localStorage.key(index);
          if (key !== null) {
            keys.add(key);
          }
        }
      } catch {
        // Only the values kept in memory.
      }
      return [...keys];
    },
  };
}

/** How the keys start under which the app saved the signed URLs of the stored covers. */
const SAVED_COVER_URLS_PREFIX = 'pi:cover-urls:v1:';

/**
 * Removes the signed URLs of covers that the app saved in the browser while it showed the
 * stored pictures: each opens one of them for up to 7 days, and nothing reads or writes them
 * any more (the pictures come from the portal). Called when the app starts, in main.tsx. For
 * one release only: it goes, with that call and its test, in the release after milestone 13.1.
 */
export function removeSavedCoverUrls(store: KeyValueStore = browserStore()) {
  for (const key of store.keys()) {
    if (key.startsWith(SAVED_COVER_URLS_PREFIX)) {
      store.remove(key);
    }
  }
}
