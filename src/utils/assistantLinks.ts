import type { EqPreset } from '../types/music';

export type AssistantOpenTarget =
  | 'home'
  | 'discover'
  | 'search'
  | 'library'
  | 'downloads'
  | 'lyrics'
  | 'profile'
  | 'settings'
  | 'personalise'
  | 'liked'
  | 'recent'
  | 'videos'
  | 'queue'
  | 'player';

export type AssistantMediaCommand =
  | 'play'
  | 'pause'
  | 'toggle'
  | 'next'
  | 'previous'
  | 'shuffle_on'
  | 'shuffle_off'
  | 'repeat_all'
  | 'repeat_one'
  | 'repeat_off'
  | 'radio_on';

export type AssistantIntent =
  | { type: 'play_liked'; shuffle?: boolean }
  | { type: 'play_recent'; shuffle?: boolean }
  | { type: 'play_playlist'; name: string; shuffle?: boolean }
  | { type: 'play_artist'; name: string; shuffle?: boolean }
  | { type: 'play_query'; query: string; shuffle?: boolean }
  | { type: 'search'; query: string }
  | { type: 'open'; target: AssistantOpenTarget; query?: string }
  | { type: 'control'; command: AssistantMediaCommand }
  | { type: 'eq'; preset: EqPreset }
  | { type: 'sleep'; minutes: number | null };

export interface AssistantShortcutPreset {
  id: string;
  title: string;
  phrase: string;
  deepLink: string;
  webQuery: string;
  intent: AssistantIntent;
}

const VALID_TARGETS: readonly AssistantOpenTarget[] = [
  'home',
  'discover',
  'search',
  'library',
  'downloads',
  'lyrics',
  'profile',
  'settings',
  'personalise',
  'liked',
  'recent',
  'videos',
  'queue',
  'player',
];

const TARGET_ALIASES: Record<string, AssistantOpenTarget> = {
  liked_songs: 'liked',
  'liked songs': 'liked',
  favorites: 'liked',
  favourites: 'liked',
  favourite: 'liked',
  favorite: 'liked',
  history: 'recent',
  recently_played: 'recent',
  'recently played': 'recent',
  offline: 'downloads',
  downloaded: 'downloads',
  personalize: 'personalise',
  preferences: 'personalise',
  up_next: 'queue',
  'up next': 'queue',
  nowplaying: 'player',
  'now playing': 'player',
  expanded_player: 'player',
  music_videos: 'videos',
  video: 'videos',
};

const VALID_COMMANDS: readonly AssistantMediaCommand[] = [
  'play',
  'pause',
  'toggle',
  'next',
  'previous',
  'shuffle_on',
  'shuffle_off',
  'repeat_all',
  'repeat_one',
  'repeat_off',
  'radio_on',
];

export function normalizeOpenTarget(raw: string | null | undefined): AssistantOpenTarget | null {
  if (!raw) return null;
  const cleaned = raw.trim().toLowerCase().replace(/-/g, '_');
  const mapped = TARGET_ALIASES[cleaned] || cleaned;
  return VALID_TARGETS.includes(mapped as AssistantOpenTarget)
    ? (mapped as AssistantOpenTarget)
    : null;
}

export function normalizeEq(raw: string | null | undefined): EqPreset | null {
  if (!raw) return null;
  const cleaned = raw.trim().toLowerCase().replace(/[\s_-]+/g, '');
  if (cleaned === 'flat' || cleaned === 'normal' || cleaned === 'default') return 'flat';
  if (cleaned === 'bass' || cleaned === 'bassboost') return 'bass';
  if (cleaned === 'vocal' || cleaned === 'vocalclarity' || cleaned === 'voice') return 'vocal';
  if (cleaned === 'latenight' || cleaned === 'night') return 'latenight';
  return null;
}

function isTruthyFlag(value: string | null | undefined): boolean {
  if (!value) return false;
  return /^(1|true|yes|on)$/i.test(value.trim());
}

/**
 * Deterministic, zero-API-cost parser for Android MEDIA_PLAY_FROM_SEARCH queries
 * and natural voice phrases handed over by Google Assistant / Gemini.
 */
export function parseVoiceQuery(rawQuery: string, extras?: { focus?: string; artist?: string; title?: string; playlist?: string }): AssistantIntent | null {
  const focus = (extras?.focus || '').toLowerCase();
  const extraArtist = (extras?.artist || '').trim();
  const extraTitle = (extras?.title || '').trim();
  const extraPlaylist = (extras?.playlist || '').trim();

  if (extraPlaylist) {
    return { type: 'play_playlist', name: extraPlaylist, shuffle: /\bshuffle\b/i.test(rawQuery) };
  }
  if (focus.includes('artist') && (extraArtist || rawQuery.trim())) {
    return { type: 'play_artist', name: extraArtist || rawQuery.trim() };
  }
  if (extraTitle && extraArtist) {
    return { type: 'play_query', query: `${extraTitle} ${extraArtist}`.trim() };
  }

  let text = rawQuery
    .trim()
    .replace(/\b(on|in|with|using)\s+musick+k?\b/gi, '')
    .replace(/^(hey\s+)?(google|gemini|ok\s+google)[,\s]+/i, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!text) return null;

  const lower = text.toLowerCase();
  const wantsShuffle = /\bshuffle\b/.test(lower);

  // Playback controls
  if (/^(pause|stop)(\s+(music|playback|song|track))?$/.test(lower)) {
    return { type: 'control', command: 'pause' };
  }
  if (/^(resume|unpause|continue)(\s+(music|playback|song|track))?$/.test(lower)) {
    return { type: 'control', command: 'play' };
  }
  if (/^(next|skip)(\s+(song|track))?$/.test(lower)) {
    return { type: 'control', command: 'next' };
  }
  if (/^(previous|prev|last|back)(\s+(song|track))?$/.test(lower)) {
    return { type: 'control', command: 'previous' };
  }
  if (/^(turn on |enable )?shuffle( on)?$/.test(lower)) {
    return { type: 'control', command: 'shuffle_on' };
  }
  if (/^(turn off |disable )?shuffle off?$/.test(lower)) {
    return { type: 'control', command: 'shuffle_off' };
  }
  if (/^(repeat one|loop this song|loop one)$/.test(lower)) {
    return { type: 'control', command: 'repeat_one' };
  }
  if (/^(repeat all|repeat on|enable repeat)$/.test(lower)) {
    return { type: 'control', command: 'repeat_all' };
  }
  if (/^(repeat off|disable repeat|stop repeating)$/.test(lower)) {
    return { type: 'control', command: 'repeat_off' };
  }
  if (/^(start|turn on|enable)\s+(auto\s+)?radio$/.test(lower)) {
    return { type: 'control', command: 'radio_on' };
  }

  // EQ presets
  const eqMatch = lower.match(/\b(bass\s*boost|vocal\s*clarity|late\s*night|flat)\b(?:\s+(?:eq|equalizer|mode|preset))?/);
  if (eqMatch && /\b(eq|equalizer|boost|clarity|set|turn|switch|enable|mode)\b/.test(lower)) {
    const preset = normalizeEq(eqMatch[1]);
    if (preset) return { type: 'eq', preset };
  }

  // Sleep timer
  if (/\bsleep\s*timer\b/.test(lower)) {
    if (/\b(off|cancel|stop|disable|clear)\b/.test(lower)) {
      return { type: 'sleep', minutes: null };
    }
    const minMatch = lower.match(/(\d+)\s*(?:m|min|mins|minute|minutes)?/);
    if (minMatch) {
      const mins = Math.max(1, Math.min(180, Number(minMatch[1])));
      return { type: 'sleep', minutes: mins };
    }
  }

  // Open views directly ("open lyrics", "show my liked songs", "go to downloads")
  const openMatch = text.match(/^(?:open|show|go\s+to|view)\s+(?:my\s+)?(.+)$/i);
  if (openMatch) {
    const targetPhrase = openMatch[1].trim().toLowerCase();
    const openTarget = normalizeOpenTarget(targetPhrase);
    if (openTarget) {
      return { type: 'open', target: openTarget };
    }
  }

  // Liked / Favorites
  if (/\b(liked|favourites?|favorites?|saved\s+songs|loved\s+songs|heart(?:ed)?\s+songs)\b/i.test(lower)) {
    if (/^(open|show|go\s+to|view)\b/i.test(lower)) {
      return { type: 'open', target: 'liked' };
    }
    return { type: 'play_liked', shuffle: wantsShuffle || undefined };
  }

  // Recently played / History
  if (/\b(recently\s+played|recent\s+songs|listening\s+history|my\s+history)\b/i.test(lower)) {
    if (/^(open|show|go\s+to|view)\b/i.test(lower)) {
      return { type: 'open', target: 'recent' };
    }
    return { type: 'play_recent', shuffle: wantsShuffle || undefined };
  }

  // Strip leading verb ("play", "shuffle", "search for", "find")
  const searchMatch = text.match(/^(?:search(?:\s+for)?|find|look\s+up)\s+(.+)$/i);
  if (searchMatch) {
    return { type: 'search', query: searchMatch[1].trim() };
  }

  text = text.replace(/^(?:play|shuffle|start|put\s+on)\s+(?:some\s+)?(?:music\s+)?/i, '').trim();
  if (!text) {
    return { type: 'control', command: wantsShuffle ? 'shuffle_on' : 'play' };
  }

  // Playlist match ("my Daily Mix 1 playlist" or "playlist Daily Mix 1")
  const plLeading = text.match(/^(?:my\s+)?playlist\s+(.+)$/i);
  if (plLeading) {
    return { type: 'play_playlist', name: plLeading[1].trim(), shuffle: wantsShuffle || undefined };
  }
  const plTrailing = text.match(/^(?:my\s+)?(.+?)\s+playlist$/i);
  if (plTrailing) {
    return { type: 'play_playlist', name: plTrailing[1].trim(), shuffle: wantsShuffle || undefined };
  }

  // Artist match ("songs by Arijit Singh" or "music by YOASOBI")
  const artistMatch = text.match(/^(?:songs|music|tracks|hits|top\s+songs)?\s*(?:by|from)\s+(.+)$/i);
  if (artistMatch && artistMatch[1].trim().length >= 2) {
    return { type: 'play_artist', name: artistMatch[1].trim(), shuffle: wantsShuffle || undefined };
  }

  return { type: 'play_query', query: text, shuffle: wantsShuffle || undefined };
}

/**
 * Parses `musickk://...` deep links or standard web URLs with `?action=...` params.
 */
export function parseAssistantUrl(rawUrl: string): AssistantIntent | null {
  if (!rawUrl || typeof rawUrl !== 'string') return null;

  let url: URL;
  try {
    url = new URL(rawUrl, 'https://musickk.local');
  } catch {
    return null;
  }

  const params = url.searchParams;
  const isCustomScheme = url.protocol === 'musickk:';

  // 1) Custom scheme: musickk://<action>/<subpath>?...
  if (isCustomScheme) {
    const host = url.hostname.toLowerCase();
    const pathParts = url.pathname
      .split('/')
      .map((s) => decodeURIComponent(s).trim())
      .filter(Boolean);
    const sub = (pathParts[0] || '').toLowerCase();
    const shuffle = isTruthyFlag(params.get('shuffle'));

    if (host === 'play') {
      if (sub === 'liked' || sub === 'favorites' || sub === 'favourites') {
        return { type: 'play_liked', shuffle: shuffle || undefined };
      }
      if (sub === 'recent' || sub === 'history') {
        return { type: 'play_recent', shuffle: shuffle || undefined };
      }
      if (sub === 'playlist') {
        const name = (params.get('name') || pathParts[1] || '').trim();
        return name ? { type: 'play_playlist', name, shuffle: shuffle || undefined } : { type: 'open', target: 'library' };
      }
      if (sub === 'artist') {
        const name = (params.get('name') || pathParts[1] || '').trim();
        return name ? { type: 'play_artist', name, shuffle: shuffle || undefined } : null;
      }
      const q = (params.get('q') || params.get('query') || pathParts.join(' ')).trim();
      if (q) {
        return parseVoiceQuery(q, {
          focus: params.get('focus') || undefined,
          artist: params.get('artist') || undefined,
          title: params.get('title') || undefined,
          playlist: params.get('playlist') || undefined,
        });
      }
      return { type: 'control', command: 'play' };
    }

    if (host === 'open') {
      const target = normalizeOpenTarget(sub || params.get('target') || params.get('feature'));
      if (!target) return null;
      const q = (params.get('q') || params.get('query') || '').trim();
      return { type: 'open', target, query: q || undefined };
    }

    if (host === 'search') {
      const q = (params.get('q') || params.get('query') || pathParts.join(' ')).trim();
      return q ? { type: 'search', query: q } : { type: 'open', target: 'search' };
    }

    if (host === 'control') {
      const cmd = (sub || params.get('cmd') || params.get('command') || '').toLowerCase();
      if (VALID_COMMANDS.includes(cmd as AssistantMediaCommand)) {
        return { type: 'control', command: cmd as AssistantMediaCommand };
      }
      return null;
    }

    if (host === 'eq') {
      const preset = normalizeEq(sub || params.get('preset'));
      return preset ? { type: 'eq', preset } : null;
    }

    if (host === 'sleep') {
      const rawMins = sub || params.get('minutes') || params.get('mins') || '';
      if (!rawMins || rawMins === 'off' || rawMins === '0') {
        return { type: 'sleep', minutes: null };
      }
      const n = Number(rawMins);
      return Number.isFinite(n) ? { type: 'sleep', minutes: Math.max(1, Math.min(180, Math.round(n))) } : null;
    }
  }

  // 2) Web URL query parameters: /?action=...
  const action = (params.get('action') || '').trim().toLowerCase();
  if (!action) {
    // Also support direct ?play=... shorthand
    const directPlay = params.get('play');
    if (directPlay) return parseVoiceQuery(directPlay);
    return null;
  }

  const shuffle = isTruthyFlag(params.get('shuffle'));
  const q = (params.get('q') || params.get('query') || '').trim();
  const name = (params.get('name') || '').trim();

  switch (action) {
    case 'play_liked':
    case 'liked':
      return { type: 'play_liked', shuffle: shuffle || undefined };
    case 'play_recent':
    case 'recent':
      return { type: 'play_recent', shuffle: shuffle || undefined };
    case 'play_playlist':
      return name ? { type: 'play_playlist', name, shuffle: shuffle || undefined } : { type: 'open', target: 'library' };
    case 'play_artist':
      return name ? { type: 'play_artist', name, shuffle: shuffle || undefined } : null;
    case 'play':
      return q ? parseVoiceQuery(q) : { type: 'control', command: 'play' };
    case 'search':
      return q ? { type: 'search', query: q } : { type: 'open', target: 'search' };
    case 'open': {
      const target = normalizeOpenTarget(params.get('target') || params.get('view') || params.get('feature'));
      return target ? { type: 'open', target, query: q || undefined } : null;
    }
    case 'control': {
      const cmd = (params.get('cmd') || params.get('command') || '').toLowerCase();
      return VALID_COMMANDS.includes(cmd as AssistantMediaCommand)
        ? { type: 'control', command: cmd as AssistantMediaCommand }
        : null;
    }
    case 'eq': {
      const preset = normalizeEq(params.get('preset'));
      return preset ? { type: 'eq', preset } : null;
    }
    case 'sleep': {
      const rawMins = params.get('minutes') || params.get('mins') || '';
      if (!rawMins || rawMins === 'off' || rawMins === '0') return { type: 'sleep', minutes: null };
      const n = Number(rawMins);
      return Number.isFinite(n) ? { type: 'sleep', minutes: Math.max(1, Math.min(180, Math.round(n))) } : null;
    }
    default:
      return null;
  }
}

export const ASSISTANT_SHORTCUT_PRESETS: AssistantShortcutPreset[] = [
  {
    id: 'play-liked',
    title: 'Play Liked Songs',
    phrase: 'Hey Google, play my liked songs on MusicKK',
    deepLink: 'musickk://play/liked',
    webQuery: '?action=play_liked',
    intent: { type: 'play_liked' },
  },
  {
    id: 'shuffle-liked',
    title: 'Shuffle Liked Songs',
    phrase: 'Shuffle my liked songs on MusicKK',
    deepLink: 'musickk://play/liked?shuffle=1',
    webQuery: '?action=play_liked&shuffle=1',
    intent: { type: 'play_liked', shuffle: true },
  },
  {
    id: 'play-recent',
    title: 'Play Recently Played',
    phrase: 'Play my recently played songs on MusicKK',
    deepLink: 'musickk://play/recent',
    webQuery: '?action=play_recent',
    intent: { type: 'play_recent' },
  },
  {
    id: 'open-lyrics',
    title: 'Open Lyrics',
    phrase: 'Open lyrics on MusicKK',
    deepLink: 'musickk://open/lyrics',
    webQuery: '?action=open&target=lyrics',
    intent: { type: 'open', target: 'lyrics' },
  },
  {
    id: 'open-downloads',
    title: 'Open Offline Downloads',
    phrase: 'Open downloads on MusicKK',
    deepLink: 'musickk://open/downloads',
    webQuery: '?action=open&target=downloads',
    intent: { type: 'open', target: 'downloads' },
  },
  {
    id: 'sleep-30',
    title: 'Set 30m Sleep Timer',
    phrase: 'Set sleep timer 30 minutes on MusicKK',
    deepLink: 'musickk://sleep/30',
    webQuery: '?action=sleep&minutes=30',
    intent: { type: 'sleep', minutes: 30 },
  },
];
