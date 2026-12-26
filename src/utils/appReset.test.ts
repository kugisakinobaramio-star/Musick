import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clearAllAppStorage,
  clearBrowserRuntimeCaches,
  clearDiscoveryAndSearchCaches,
  clearDiscoveryAndSearchCachesDetailed,
  clearSessionAppStorage,
  formatCacheBytes,
  formatClearCacheSummary,
  hasPendingCloudReset,
  measureCacheSnapshot,
  setPendingCloudReset,
  type CacheStorageLike,
  type KeyValueStorageLike,
} from './appReset';

function createMemoryStorage(initial: Record<string, string> = {}): KeyValueStorageLike {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    get length() {
      return map.size;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null;
    },
    setItem(key: string, value: string) {
      map.set(key, String(value));
    },
    removeItem(key: string) {
      map.delete(key);
    },
  };
}

function createFakeCaches(
  buckets: Record<string, Array<{ url: string; contentLength?: number }>>
): CacheStorageLike {
  const store = new Map(Object.entries(buckets));
  return {
    async keys() {
      return [...store.keys()];
    },
    async open(name: string) {
      const items = store.get(name) || [];
      return {
        async keys() {
          return items.map((i) => ({ url: i.url } as Request));
        },
        async match(reqUrl: string) {
          const hit = items.find((i) => i.url === reqUrl);
          if (!hit) return undefined;
          return {
            headers: {
              get(headerName: string) {
                if (headerName.toLowerCase() === 'content-length' && hit.contentLength) {
                  return String(hit.contentLength);
                }
                return null;
              },
            },
          };
        },
      };
    },
    async delete(name: string) {
      return store.delete(name);
    },
  };
}

test('clearDiscoveryAndSearchCaches wipes discovery, AI meta, recent searches and hidden tracks while preserving library state', () => {
  const storage = createMemoryStorage({
    'musick_playable_discovery_v4:IN': '{"tracks":[]}',
    'musick_playable_discovery_v3:GLOBAL': '{"tracks":[]}',
    'musick_discovery_cache_v3:IN': '{"tracks":[]}',
    'musick_ai_track_meta_v2': '{"song::artist":{}}',
    'musick_recent_searches_v1': '["English"]',
    'musick_hidden_discover_v1': '["track-1"]',
    'harmonia_spotify_state_v2': '{"playlists":[{"id":"p1"}]}',
    'musickk-theme-prefs': '{"surface":"oled"}',
    'unrelated_key': 'keep-me',
  });

  const removed = clearDiscoveryAndSearchCaches(storage);
  assert.equal(removed, 6);
  assert.equal(storage.getItem('musick_playable_discovery_v4:IN'), null);
  assert.equal(storage.getItem('musick_discovery_cache_v3:IN'), null);
  assert.equal(storage.getItem('musick_ai_track_meta_v2'), null);
  assert.equal(storage.getItem('musick_recent_searches_v1'), '[]');
  assert.equal(storage.getItem('musick_hidden_discover_v1'), null);
  assert.equal(storage.getItem('harmonia_spotify_state_v2'), '{"playlists":[{"id":"p1"}]}');
  assert.equal(storage.getItem('musickk-theme-prefs'), '{"surface":"oled"}');
  assert.equal(storage.getItem('unrelated_key'), 'keep-me');
});

test('clearDiscoveryAndSearchCachesDetailed respects includeHidden and includeRecentSearches options', () => {
  const storage = createMemoryStorage({
    'musick_playable_discovery_v4:IN': '{"tracks":[1,2,3]}',
    'musick_ai_track_meta_v2': '{"a::b":{}}',
    'musick_recent_searches_v1': '["Arijit"]',
    'musick_hidden_discover_v1': '["bad-track"]',
  });

  const stats = clearDiscoveryAndSearchCachesDetailed(storage, {
    includeHidden: false,
    includeRecentSearches: false,
  });
  assert.equal(stats.count, 2);
  assert.ok(stats.bytes > 0);
  assert.equal(storage.getItem('musick_playable_discovery_v4:IN'), null);
  assert.equal(storage.getItem('musick_ai_track_meta_v2'), null);
  assert.equal(storage.getItem('musick_recent_searches_v1'), '["Arijit"]');
  assert.equal(storage.getItem('musick_hidden_discover_v1'), '["bad-track"]');
});

test('clearSessionAppStorage removes only app-prefixed session keys', () => {
  const session = createMemoryStorage({
    'musick_temp_state': '123',
    'harmonia_session': 'abc',
    'other_site_tab': 'keep',
  });
  const res = clearSessionAppStorage(session);
  assert.equal(res.count, 2);
  assert.equal(session.getItem('musick_temp_state'), null);
  assert.equal(session.getItem('harmonia_session'), null);
  assert.equal(session.getItem('other_site_tab'), 'keep');
});

test('clearBrowserRuntimeCaches deletes album art and font caches while preserving workbox precache', async () => {
  const cachesObj = createFakeCaches({
    'musickk-album-art': [
      { url: '/api/music/image?url=1', contentLength: 2048 },
      { url: '/api/music/image?url=2', contentLength: 4096 },
    ],
    'google-fonts-cache': [{ url: 'https://fonts.googleapis.com/css2?family=Inter' }],
    'workbox-precache-v2-http://localhost:3000/': [{ url: '/index.html', contentLength: 1000 }],
  });

  const res = await clearBrowserRuntimeCaches(cachesObj);
  assert.equal(res.deletedCaches, 2);
  assert.equal(res.deletedEntries, 3);
  assert.equal(res.freedBytes, 6144);
  const remaining = await cachesObj.keys();
  assert.deepEqual(remaining, ['workbox-precache-v2-http://localhost:3000/']);
});

test('measureCacheSnapshot and formatClearCacheSummary report accurate counts and bytes', async () => {
  const local = createMemoryStorage({
    'musick_playable_discovery_v4:IN': 'x'.repeat(500),
    'musick_ai_track_meta_v2': 'y'.repeat(100),
    'musick_recent_searches_v1': '["lofi"]',
    'musick_hidden_discover_v1': '["h1"]',
  });
  const session = createMemoryStorage({ 'musickk_tmp': 'ok' });
  const cachesObj = createFakeCaches({
    'musickk-album-art': [{ url: '/api/music/image?url=a', contentLength: 10_240 }],
  });
  const snapshot = await measureCacheSnapshot({
    localStorage: local,
    sessionStorage: session,
    cachesObj,
    memory: { resolvedStreams: 3, failedBlocks: 1, inflightRequests: 0 },
  });
  assert.equal(snapshot.discovery.count, 1);
  assert.equal(snapshot.aiMeta.count, 1);
  assert.equal(snapshot.searchHistory.count, 1);
  assert.equal(snapshot.hiddenTracks.count, 1);
  assert.equal(snapshot.browser.entries, 1);
  assert.equal(snapshot.browser.bytes, 10_240);
  // 1 discovery + 1 aiMeta + 1 searchHistory + 1 session + 4 memory + 1 browser = 9 (hiddenTracks excluded).
  assert.equal(snapshot.totalEntries, 9);
  assert.ok(snapshot.totalBytes > 10_240);

  const emptySearchSnap = await measureCacheSnapshot({
    localStorage: createMemoryStorage({ 'musick_recent_searches_v1': '[]' }),
  });
  assert.equal(emptySearchSnap.searchHistory.count, 0);
  assert.equal(emptySearchSnap.searchHistory.bytes, 0);
  assert.equal(emptySearchSnap.totalEntries, 0);
  assert.equal(formatCacheBytes(0), '0 B');
  assert.equal(formatCacheBytes(2048), '2.0 KB');
  assert.equal(formatCacheBytes(2 * 1024 * 1024), '2.0 MB');

  assert.equal(
    formatClearCacheSummary({
      removedStorageKeys: 0,
      removedSessionKeys: 0,
      removedMemoryEntries: 0,
      removedBrowserCaches: 0,
      removedBrowserEntries: 0,
      freedBytes: 0,
      clearedHidden: false,
      clearedRecentSearches: true,
      refreshedDiscovery: true,
    }),
    'Cache was already clean — refreshed fresh mixes.'
  );
  assert.match(
    formatClearCacheSummary({
      removedStorageKeys: 3,
      removedSessionKeys: 1,
      removedMemoryEntries: 2,
      removedBrowserCaches: 1,
      removedBrowserEntries: 5,
      freedBytes: 20_480,
      clearedHidden: false,
      clearedRecentSearches: true,
      refreshedDiscovery: true,
    }),
    /Cleared 3 storage keys, 1 session item, 2 stream caches, 5 art\/font entries \(20 KB freed\)/
  );
});

test('clearAllAppStorage clears library, taste, backups, queues, theme, and caches without touching unrelated keys', () => {
  const storage = createMemoryStorage({
    'harmonia_spotify_state_v2': '{"likedMap":{"1":{}}}',
    'musick_guest_snapshot_v1': '{}',
    'musick_account_cache_v1:uid-1': '{}',
    'musick_migrated_v1:uid-1': '1',
    'musick_local_backups_v1': '[]',
    'musick_sync_queue_v1:uid-1': '[]',
    'musick_last_uid_v1': 'uid-1',
    'musick_playable_discovery_v4:GLOBAL': '{}',
    'musick_ai_track_meta_v2': '{}',
    'musickk_auto_radio_v1': 'false',
    'musickk-theme-prefs': '{"surface":"oled"}',
    'external_site_key': 'stay',
  });

  const removed = clearAllAppStorage(storage);
  assert.equal(removed, 11);
  assert.equal(storage.getItem('harmonia_spotify_state_v2'), null);
  assert.equal(storage.getItem('musick_account_cache_v1:uid-1'), null);
  assert.equal(storage.getItem('musickk-theme-prefs'), null);
  assert.equal(storage.getItem('external_site_key'), 'stay');
});

test('pending cloud reset flag persists per uid and clears cleanly', () => {
  const storage = createMemoryStorage();
  assert.equal(hasPendingCloudReset(storage, 'user-1'), false);
  setPendingCloudReset(storage, 'user-1', true);
  assert.equal(hasPendingCloudReset(storage, 'user-1'), true);
  assert.equal(hasPendingCloudReset(storage, 'user-2'), false);
  setPendingCloudReset(storage, 'user-1', false);
  assert.equal(hasPendingCloudReset(storage, 'user-1'), false);
});
