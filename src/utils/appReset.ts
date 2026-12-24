export interface KeyValueStorageLike {
  length?: number;
  key?(index: number): string | null;
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export const DISCOVERY_CACHE_KEY_PREFIXES = [
  'musick_discovery_cache_',
  'musick_playable_discovery_',
  'musick_ai_track_meta_',
  'musick_recent_searches_',
  'musick_hidden_discover_',
] as const;

export const KNOWN_DISCOVERY_CACHE_KEYS = [
  'musick_ai_track_meta_v1',
  'musick_ai_track_meta_v2',
  'musick_recent_searches_v1',
  'musick_hidden_discover_v1',
] as const;

export const ALL_APP_STORAGE_KEY_PREFIXES = [
  'musick_',
  'musickk_',
  'musickk-',
  'harmonia_',
] as const;

export const KNOWN_APP_STORAGE_KEYS = [
  'harmonia_spotify_state_v2',
  'musick_guest_snapshot_v1',
  'musick_local_backups_v1',
  'musick_last_uid_v1',
  'musick_mood_setup_complete_v1',
  'musick_strict_junk_v1',
  'musick_hidden_discover_v1',
  'musick_recent_searches_v1',
  'musick_ai_track_meta_v1',
  'musick_ai_track_meta_v2',
  'musick_playback_speed_v1',
  'musick_preserves_pitch_v1',
  'musick_crossfade_sec_v1',
  'musickk_auto_radio_v1',
  'musickk-theme-prefs',
] as const;

export const PENDING_CLOUD_RESET_PREFIX = 'musick_pending_cloud_reset_v1:';

export function collectStorageKeys(storage: KeyValueStorageLike | null | undefined): string[] {
  if (!storage) return [];
  const keys = new Set<string>();
  try {
    if (typeof storage.length === 'number' && typeof storage.key === 'function') {
      for (let i = 0; i < storage.length; i += 1) {
        const k = storage.key(i);
        if (typeof k === 'string' && k.length > 0) keys.add(k);
      }
    } else {
      for (const k of Object.keys(storage)) {
        if (typeof k === 'string' && k.length > 0) keys.add(k);
      }
    }
  } catch {
    // Ignore restricted storage iteration errors
  }
  return [...keys];
}

function removeKeysByPrefix(
  storage: KeyValueStorageLike | null | undefined,
  prefixes: readonly string[],
  knownKeys: readonly string[] = []
): number {
  if (!storage) return 0;
  const candidates = new Set<string>(collectStorageKeys(storage));
  for (const key of knownKeys) {
    candidates.add(key);
  }
  const regions = ['IN', 'JP', 'US', 'GB', 'GLOBAL'];
  for (const prefix of prefixes) {
    if (prefix.includes('discovery')) {
      for (const version of ['v1', 'v2', 'v3', 'v4']) {
        for (const region of regions) {
          candidates.add(`${prefix}${version}:${region}`);
        }
      }
    }
  }

  let removed = 0;
  for (const key of candidates) {
    if (!prefixes.some((prefix) => key.startsWith(prefix))) continue;
    try {
      const existed = storage.getItem(key) !== null;
      storage.removeItem(key);
      if (existed) removed += 1;
    } catch {
      // Ignore individual key removal errors
    }
  }
  return removed;
}

export function clearDiscoveryAndSearchCaches(storage: KeyValueStorageLike | null | undefined): number {
  return removeKeysByPrefix(storage, DISCOVERY_CACHE_KEY_PREFIXES, KNOWN_DISCOVERY_CACHE_KEYS);
}

export function clearAllAppStorage(storage: KeyValueStorageLike | null | undefined): number {
  return removeKeysByPrefix(storage, ALL_APP_STORAGE_KEY_PREFIXES, KNOWN_APP_STORAGE_KEYS);
}

export function hasPendingCloudReset(
  storage: KeyValueStorageLike | null | undefined,
  uid: string
): boolean {
  if (!storage || !uid) return false;
  try {
    return storage.getItem(`${PENDING_CLOUD_RESET_PREFIX}${uid}`) === '1';
  } catch {
    return false;
  }
}

export function setPendingCloudReset(
  storage: KeyValueStorageLike | null | undefined,
  uid: string,
  pending: boolean
): void {
  if (!storage || !uid) return;
  try {
    const key = `${PENDING_CLOUD_RESET_PREFIX}${uid}`;
    if (pending) storage.setItem(key, '1');
    else storage.removeItem(key);
  } catch {
    // Ignore restricted storage errors
  }
}
