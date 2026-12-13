import { describe, expect, it } from 'vitest';
import { memoryStore, removeSavedCoverUrls } from './storage';

// It goes in the release after milestone 13.1, with the function.
describe('removeSavedCoverUrls', () => {
  it('removes the saved URLs of every account and mode, and nothing else', () => {
    const store = memoryStore();
    store.set('pi:cover-urls:v1:production:user-1', '{"a.webp":{"url":"u","expiresAt":1}}');
    store.set('pi:cover-urls:v1:mock:user-2', '{}');
    // The session of the signed-in user is kept in the same storage: it must stay.
    store.set('sb-project-auth-token', 'session');
    store.set('pi:cover-urls', 'not one of them');

    removeSavedCoverUrls(store);

    expect(store.keys()).toEqual(['sb-project-auth-token', 'pi:cover-urls']);
    expect(store.get('sb-project-auth-token')).toBe('session');
  });

  it('leaves a browser that has none as it is', () => {
    const store = memoryStore();
    store.set('other', 'kept');

    removeSavedCoverUrls(store);

    expect(store.keys()).toEqual(['other']);
  });
});
