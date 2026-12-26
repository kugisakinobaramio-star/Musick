export interface KeyValueStorageLike {
  length?: number;
  key?(index: number): string | null;
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface CacheStorageLike {
  keys(): Promise<string[]>;
  open(name: string): Promise<{
    keys(): Promise<readonly Request[]>;
    match(req: string): Promise<{ headers: { get(name: string): string | null } } | undefined>;
  }>;
  delete(name: string): Promise<boolean>;
}

export const CACHE_CLEARED_EVENT = 'musickk-cache-cleared';

export interface CacheClearedEventDetail {
  includeHidden: boolean;
  includeRecentSearches: boolean;
}

export const VOLATILE_DISCOVERY_CACHE_PREFIXES = [
  'musick_discovery_cache_',
  'musick_playable_discovery_',
] as const;

export const AI_META_CACHE_PREFIXES = ['musick_ai_track_meta_'] as const;

export const SEARCH_HISTORY_PREFIXES = ['musick_recent_searches_'] as const;

export const HIDDEN_TRACKS_PREFIXES = ['musick_hidden_discover_'] as const;

export const DISCOVERY_CACHE_KEY_PREFIXES = [
  ...VOLATILE_DISCOVERY_CACHE_PREFIXES,
  ...AI_META_CACHE_PREFIXES,
  ...SEARCH_HISTORY_PREFIXES,
  ...HIDDEN_TRACKS_PREFIXES,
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

export interface StorageGroupStats {
  count: number;
  bytes: number;
}

export interface MemoryCacheStats {
  resolvedStreams: number;
  failedBlocks: number;
  inflightRequests: number;
}

export interface BrowserCacheStats {
  cacheNames: string[];
  entries: number;
  bytes: number;
  hasOpaqueEntries: boolean;
}

export interface CacheSnapshot {
  discovery: StorageGroupStats;
  aiMeta: StorageGroupStats;
  searchHistory: StorageGroupStats;
  hiddenTracks: StorageGroupStats;
  session: StorageGroupStats;
  memory: MemoryCacheStats;
  browser: BrowserCacheStats;
  totalBytes: number;
  totalEntries: number;
}

export interface ClearCacheOptions {
  includeHidden?: boolean;
  includeRecentSearches?: boolean;
  includeBrowserCaches?: boolean;
  includeSessionStorage?: boolean;
}

export interface ClearCacheSummary {
  removedStorageKeys: number;
  removedSessionKeys: number;
  removedMemoryEntries: number;
  removedBrowserCaches: number;
  removedBrowserEntries: number;
  freedBytes: number;
  clearedHidden: boolean;
  clearedRecentSearches: boolean;
  refreshedDiscovery: boolean;
}

export function formatCacheBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb < 10 ? kb.toFixed(1) : Math.round(kb)} KB`;
  const mb = kb / 1024;
  return `${mb < 10 ? mb.toFixed(1) : Math.round(mb)} MB`;
}

export function isRuntimeBrowserCacheName(name: string): boolean {
  const lower = String(name || '').toLowerCase();
  if (!lower) return false;
  // Preserve Workbox app-shell precache so offline launch keeps working immediately.
  if (lower.includes('workbox-precache') || lower.includes('precache')) return false;
  return (
    lower.includes('musickk') ||
    lower.includes('musick') ||
    lower.includes('harmonia') ||
    lower.includes('album-art') ||
    lower.includes('google-fonts') ||
    lower.includes('gstatic-fonts') ||
    lower.includes('runtime')
  );
}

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

export function measureStorageGroup(
  storage: KeyValueStorageLike | null | undefined,
  prefixes: readonly string[],
  knownKeys: readonly string[] = []
): StorageGroupStats {
  if (!storage) return { count: 0, bytes: 0 };
  const candidates = new Set<string>(collectStorageKeys(storage));
  for (const key of knownKeys) candidates.add(key);

  let count = 0;
  let bytes = 0;
  for (const key of candidates) {
    if (!prefixes.some((prefix) => key.startsWith(prefix))) continue;
    try {
      const value = storage.getItem(key);
      if (value === null) continue;
      count += 1;
      // JS strings are UTF-16 code units (2 bytes each in typical browser storage quotas).
      bytes += (key.length + value.length) * 2;
    } catch {
      // Ignore individual unreadable keys
    }
  }
  return { count, bytes };
}

function removeKeysByPrefixDetailed(
  storage: KeyValueStorageLike | null | undefined,
  prefixes: readonly string[],
  knownKeys: readonly string[] = []
): StorageGroupStats {
  if (!storage) return { count: 0, bytes: 0 };
  const candidates = new Set<string>(collectStorageKeys(storage));
  for (const key of knownKeys) {
    candidates.add(key);
  }
  const regions = ['IN', 'JP', 'US', 'GB', 'GLOBAL'];
  for (const prefix of prefixes) {
    if (prefix.includes('discovery')) {
      for (const version of ['v1', 'v2', 'v3', 'v4', 'v5']) {
        for (const region of regions) {
          candidates.add(`${prefix}${version}:${region}`);
        }
      }
    }
  }

  let count = 0;
  let bytes = 0;
  for (const key of candidates) {
    if (!prefixes.some((prefix) => key.startsWith(prefix))) continue;
    try {
      const existing = storage.getItem(key);
      storage.removeItem(key);
      if (existing !== null) {
        count += 1;
        bytes += (key.length + existing.length) * 2;
      }
    } catch {
      // Ignore individual key removal errors
    }
  }
  return { count, bytes };
}

function removeKeysByPrefix(
  storage: KeyValueStorageLike | null | undefined,
  prefixes: readonly string[],
  knownKeys: readonly string[] = []
): number {
  return removeKeysByPrefixDetailed(storage, prefixes, knownKeys).count;
}

export function clearDiscoveryAndSearchCaches(
  storage: KeyValueStorageLike | null | undefined,
  options: Pick<ClearCacheOptions, 'includeHidden' | 'includeRecentSearches'> = {}
): number {
  return clearDiscoveryAndSearchCachesDetailed(storage, options).count;
}

export function clearDiscoveryAndSearchCachesDetailed(
  storage: KeyValueStorageLike | null | undefined,
  options: Pick<ClearCacheOptions, 'includeHidden' | 'includeRecentSearches'> = {}
): StorageGroupStats {
  const includeHidden = options.includeHidden ?? true;
  const includeRecentSearches = options.includeRecentSearches ?? true;
  const prefixes: string[] = [
    ...VOLATILE_DISCOVERY_CACHE_PREFIXES,
    ...AI_META_CACHE_PREFIXES,
  ];
  const knownKeys: string[] = ['musick_ai_track_meta_v1', 'musick_ai_track_meta_v2'];
  if (includeRecentSearches) {
    prefixes.push(...SEARCH_HISTORY_PREFIXES);
    knownKeys.push('musick_recent_searches_v1');
  }
  if (includeHidden) {
    prefixes.push(...HIDDEN_TRACKS_PREFIXES);
    knownKeys.push('musick_hidden_discover_v1');
  }
  const result = removeKeysByPrefixDetailed(storage, prefixes, knownKeys);
  if (includeRecentSearches && storage) {
    // Persist an explicit empty array so SearchView does not resurrect starter chips on reload.
    try {
      storage.setItem('musick_recent_searches_v1', '[]');
    } catch {
      // Ignore storage write errors
    }
  }
  return result;
}

export function clearSessionAppStorage(
  storage: KeyValueStorageLike | null | undefined
): StorageGroupStats {
  return removeKeysByPrefixDetailed(storage, ALL_APP_STORAGE_KEY_PREFIXES);
}

export async function measureBrowserCaches(
  cachesObj: CacheStorageLike | null | undefined
): Promise<BrowserCacheStats> {
  if (!cachesObj) {
    return { cacheNames: [], entries: 0, bytes: 0, hasOpaqueEntries: false };
  }
  const cacheNames: string[] = [];
  let entries = 0;
  let bytes = 0;
  let hasOpaqueEntries = false;
  try {
    const names = await cachesObj.keys();
    for (const name of names) {
      if (!isRuntimeBrowserCacheName(name)) continue;
      cacheNames.push(name);
      try {
        const cache = await cachesObj.open(name);
        const requests = await cache.keys();
        entries += requests.length;
        for (const req of requests) {
          try {
            const matched = await cache.match(req.url);
            const lenHeader = matched?.headers?.get('content-length');
            const parsedLen = lenHeader ? Number(lenHeader) : 0;
            if (Number.isFinite(parsedLen) && parsedLen > 0) {
              bytes += parsedLen;
            } else {
              hasOpaqueEntries = true;
            }
          } catch {
            hasOpaqueEntries = true;
          }
        }
      } catch {
        // Ignore inaccessible cache buckets
      }
    }
  } catch {
    // Ignore restricted Cache Storage API environments
  }
  return { cacheNames, entries, bytes, hasOpaqueEntries };
}

export async function clearBrowserRuntimeCaches(
  cachesObj: CacheStorageLike | null | undefined
): Promise<{ deletedCaches: number; deletedEntries: number; freedBytes: number }> {
  if (!cachesObj) {
    return { deletedCaches: 0, deletedEntries: 0, freedBytes: 0 };
  }
  const before = await measureBrowserCaches(cachesObj);
  let deletedCaches = 0;
  for (const name of before.cacheNames) {
    try {
      const ok = await cachesObj.delete(name);
      if (ok) deletedCaches += 1;
    } catch {
      // Ignore individual delete failures
    }
  }
  return {
    deletedCaches,
    deletedEntries: before.entries,
    freedBytes: before.bytes,
  };
}

function measureJsonArrayStorageGroup(
  storage: KeyValueStorageLike | null | undefined,
  prefixes: readonly string[],
  knownKeys: readonly string[] = []
): StorageGroupStats {
  if (!storage) return { count: 0, bytes: 0 };
  const candidates = new Set<string>(collectStorageKeys(storage));
  for (const key of knownKeys) candidates.add(key);

  let count = 0;
  let bytes = 0;
  for (const key of candidates) {
    if (!prefixes.some((prefix) => key.startsWith(prefix))) continue;
    try {
      const value = storage.getItem(key);
      if (value === null) continue;
      const parsed = JSON.parse(value);
      if (Array.isArray(parsed)) {
        if (parsed.length === 0) continue;
        count += parsed.length;
        bytes += (key.length + value.length) * 2;
      } else {
        count += 1;
        bytes += (key.length + value.length) * 2;
      }
    } catch {
      // Ignore unreadable/corrupt keys
    }
  }
  return { count, bytes };
}

export async function measureCacheSnapshot(params: {
  localStorage?: KeyValueStorageLike | null;
  sessionStorage?: KeyValueStorageLike | null;
  cachesObj?: CacheStorageLike | null;
  memory?: MemoryCacheStats;
}): Promise<CacheSnapshot> {
  const discovery = measureStorageGroup(params.localStorage, VOLATILE_DISCOVERY_CACHE_PREFIXES);
  const aiMeta = measureStorageGroup(
    params.localStorage,
    AI_META_CACHE_PREFIXES,
    ['musick_ai_track_meta_v1', 'musick_ai_track_meta_v2']
  );
  const searchHistory = measureJsonArrayStorageGroup(
    params.localStorage,
    SEARCH_HISTORY_PREFIXES,
    ['musick_recent_searches_v1']
  );
  const hiddenTracks = measureJsonArrayStorageGroup(
    params.localStorage,
    HIDDEN_TRACKS_PREFIXES,
    ['musick_hidden_discover_v1']
  );
  const session = measureStorageGroup(params.sessionStorage, ALL_APP_STORAGE_KEY_PREFIXES);
  const memory: MemoryCacheStats = params.memory || {
    resolvedStreams: 0,
    failedBlocks: 0,
    inflightRequests: 0,
  };
  const browser = await measureBrowserCaches(params.cachesObj);

  const totalBytes =
    discovery.bytes +
    aiMeta.bytes +
    searchHistory.bytes +
    session.bytes +
    browser.bytes;
  const totalEntries =
    discovery.count +
    aiMeta.count +
    searchHistory.count +
    session.count +
    memory.resolvedStreams +
    memory.failedBlocks +
    browser.entries;

  return {
    discovery,
    aiMeta,
    searchHistory,
    hiddenTracks,
    session,
    memory,
    browser,
    totalBytes,
    totalEntries,
  };
}

export function formatClearCacheSummary(summary: ClearCacheSummary): string {
  const parts: string[] = [];
  if (summary.removedStorageKeys > 0) {
    parts.push(`${summary.removedStorageKeys} storage ${summary.removedStorageKeys === 1 ? 'key' : 'keys'}`);
  }
  if (summary.removedSessionKeys > 0) {
    parts.push(`${summary.removedSessionKeys} session ${summary.removedSessionKeys === 1 ? 'item' : 'items'}`);
  }
  if (summary.removedMemoryEntries > 0) {
    parts.push(`${summary.removedMemoryEntries} stream ${summary.removedMemoryEntries === 1 ? 'cache' : 'caches'}`);
  }
  if (summary.removedBrowserEntries > 0) {
    parts.push(`${summary.removedBrowserEntries} art/font ${summary.removedBrowserEntries === 1 ? 'entry' : 'entries'}`);
  } else if (summary.removedBrowserCaches > 0) {
    parts.push(`${summary.removedBrowserCaches} browser ${summary.removedBrowserCaches === 1 ? 'cache' : 'caches'}`);
  }

  if (parts.length === 0) {
    return summary.refreshedDiscovery
      ? 'Cache was already clean — refreshed fresh mixes.'
      : 'Cache was already clean.';
  }

  const sizeLabel = summary.freedBytes > 0 ? ` (${formatCacheBytes(summary.freedBytes)} freed)` : '';
  const suffix = summary.refreshedDiscovery ? ' — fresh mixes loaded.' : '.';
  return `Cleared ${parts.join(', ')}${sizeLabel}${suffix}`;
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
