import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clearAllAppStorage,
  clearDiscoveryAndSearchCaches,
  hasPendingCloudReset,
  setPendingCloudReset,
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
  assert.equal(storage.getItem('musick_recent_searches_v1'), null);
  assert.equal(storage.getItem('musick_hidden_discover_v1'), null);
  assert.equal(storage.getItem('harmonia_spotify_state_v2'), '{"playlists":[{"id":"p1"}]}');
  assert.equal(storage.getItem('musickk-theme-prefs'), '{"surface":"oled"}');
  assert.equal(storage.getItem('unrelated_key'), 'keep-me');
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
