import type { ArtistTarget, CollectionTarget, Track, ViewName } from '../types/music';

export type BottomNavTab = 'home' | 'discover' | 'search' | 'library' | 'profile';

export interface NavEntry {
  view: ViewName;
  collection: CollectionTarget | null;
  artist: ArtistTarget | null;
}

export interface NavHistoryState {
  entries: NavEntry[];
  index: number;
}

export const INITIAL_NAV_STATE: NavHistoryState = {
  entries: [{ view: 'home', collection: null, artist: null }],
  index: 0,
};

const MAX_HISTORY_ENTRIES = 60;

export function isSameNavEntry(a: NavEntry | undefined, b: NavEntry): boolean {
  if (!a) return false;
  return (
    a.view === b.view &&
    a.collection?.id === b.collection?.id &&
    a.artist?.id === b.artist?.id &&
    a.artist?.name === b.artist?.name
  );
}

/**
 * Atomic history push that keeps entries and index strictly in sync.
 * Fixes the bug where re-tapping Home/Logo incremented navIndex without pushing a new entry,
 * leaving navHistory[navIndex] undefined and trapping the user on Home.
 */
export function pushNavEntry(state: NavHistoryState, next: NavEntry): {
  state: NavHistoryState;
  changed: boolean;
} {
  const safeIndex =
    state.entries.length === 0
      ? 0
      : Math.max(0, Math.min(state.index, state.entries.length - 1));
  const current = state.entries[safeIndex];

  if (isSameNavEntry(current, next)) {
    return {
      state: safeIndex === state.index ? state : { ...state, index: safeIndex },
      changed: false,
    };
  }

  let entries = [...state.entries.slice(0, safeIndex + 1), next];
  if (entries.length > MAX_HISTORY_ENTRIES) {
    entries = entries.slice(entries.length - MAX_HISTORY_ENTRIES);
  }

  return {
    state: {
      entries,
      index: entries.length - 1,
    },
    changed: true,
  };
}

export function stepNavBack(state: NavHistoryState): NavHistoryState {
  if (state.entries.length <= 1 || state.index <= 0) return state;
  return {
    ...state,
    index: Math.max(0, Math.min(state.index - 1, state.entries.length - 1)),
  };
}

export function stepNavForward(state: NavHistoryState): NavHistoryState {
  if (state.entries.length <= 1 || state.index >= state.entries.length - 1) return state;
  return {
    ...state,
    index: Math.max(0, Math.min(state.index + 1, state.entries.length - 1)),
  };
}

export function getCurrentNavEntry(state: NavHistoryState): NavEntry {
  const safeIndex = Math.max(0, Math.min(state.index, state.entries.length - 1));
  return state.entries[safeIndex] || { view: 'home', collection: null, artist: null };
}

/**
 * Single source of truth for which tab is active in the 5-tab mobile bottom nav.
 * Exactly one tab is returned for every ViewName.
 */
export function getActiveBottomNavTab(view: ViewName): BottomNavTab {
  switch (view) {
    case 'discover':
      return 'discover';
    case 'search':
      return 'search';
    case 'library':
    case 'collection':
    case 'artist':
    case 'downloads':
      return 'library';
    case 'profile':
    case 'settings':
    case 'personalise':
      return 'profile';
    case 'home':
    case 'lyrics':
    default:
      return 'home';
  }
}

export const BOTTOM_NAV_TAB_IDS: readonly BottomNavTab[] = [
  'home',
  'discover',
  'search',
  'library',
  'profile',
] as const;

export function getBottomNavTabStates(view: ViewName): Record<BottomNavTab, boolean> {
  const active = getActiveBottomNavTab(view);
  return {
    home: active === 'home',
    discover: active === 'discover',
    search: active === 'search',
    library: active === 'library',
    profile: active === 'profile',
  };
}

/**
 * Hide the floating mobile mini-player card when nothing is loaded so mobile feeds
 * get full vertical space instead of displaying a dead "Nothing playing" bar.
 */
export function shouldShowMobileMiniPlayer(
  currentTrack: Pick<Track, 'id'> | null | undefined,
  queueLength = 0
): boolean {
  return Boolean(currentTrack?.id) || queueLength > 0;
}
