import type { MusicLanguage, Track } from '../types/music';
import {
  areArtistNamesEquivalent,
  doesTrackBelongToArtist,
  extractAllArtistCredits,
  normalizeArtistNameKey,
} from './artistProfile';
import { normalizeDiscoverLanguage } from './playerEngine';
import { isJunkTrack } from './tasteTaxonomy';

export interface AiTrackClassification {
  id: string;
  language: MusicLanguage;
  isJunk: boolean;
  artistMatch?: boolean;
  relevance?: number;
  reason?: string;
}

export interface AiTrackMetaEntry {
  language: MusicLanguage;
  isJunk: boolean;
  updatedAt: number;
}

export const AI_TRACK_META_CACHE_KEY = 'musick_ai_track_meta_v2';
const LEGACY_AI_TRACK_META_CACHE_KEY = 'musick_ai_track_meta_v1';
const MAX_LOCAL_CACHE_ENTRIES = 600;
const LOCAL_CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export function buildTrackMetaCacheKey(track: Pick<Track, 'name' | 'artist'>): string {
  const title = String(track.name || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\([^)]*\)|\[[^\]]*\]/g, ' ')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
  const artist = String(track.artist || '')
    .split(/[,&]|feat\.?|ft\.?/i)[0]
    .replace(/\$/g, 's')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
  return `${title}::${artist}`;
}

export function loadAiTrackMetaCache(): Record<string, AiTrackMetaEntry> {
  try {
    if (typeof localStorage === 'undefined') return {};
    try {
      localStorage.removeItem(LEGACY_AI_TRACK_META_CACHE_KEY);
    } catch {
      // Ignore cleanup errors
    }
    const raw = localStorage.getItem(AI_TRACK_META_CACHE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, AiTrackMetaEntry>;
    if (!parsed || typeof parsed !== 'object') return {};
    const now = Date.now();
    const out: Record<string, AiTrackMetaEntry> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (!v || typeof v.updatedAt !== 'number' || now - v.updatedAt > LOCAL_CACHE_TTL_MS) continue;
      if (typeof v.language === 'string' && typeof v.isJunk === 'boolean') {
        out[k] = v;
      }
    }
    return out;
  } catch {
    return {};
  }
}

export function mergeAiTrackMetaCache(
  existing: Record<string, AiTrackMetaEntry>,
  incoming: Array<{ key: string; language: MusicLanguage; isJunk: boolean }>,
  now = Date.now(),
  maxEntries = MAX_LOCAL_CACHE_ENTRIES
): Record<string, AiTrackMetaEntry> {
  const next: Record<string, AiTrackMetaEntry> = { ...existing };
  for (const item of incoming) {
    if (!item.key) continue;
    next[item.key] = {
      language: item.language,
      isJunk: Boolean(item.isJunk),
      updatedAt: now,
    };
  }
  const entries = Object.entries(next);
  if (entries.length > maxEntries) {
    entries.sort((a, b) => b[1].updatedAt - a[1].updatedAt);
    return Object.fromEntries(entries.slice(0, maxEntries));
  }
  return next;
}

export function saveAiTrackMetaCache(cache: Record<string, AiTrackMetaEntry>): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(AI_TRACK_META_CACHE_KEY, JSON.stringify(cache));
  } catch {
    // Ignore storage quota / privacy mode errors.
  }
}

function searchTokens(value: string): string[] {
  return String(value || '')
    .replace(/\$/g, 's')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .split(/\s+/)
    .filter((token) => token.length > 1 || /[^\x00-\x7f]/.test(token));
}

/**
 * Determine whether a free-text query refers to a recording artist (like "Marino",
 * "Future", "AR Rahman", or "KR$NA") rather than a song title. This stops homonym
 * song-title results from burying the real artist's discography.
 */
export function isQueryLikelyArtist(
  query: string,
  candidates: Array<Pick<Track, 'name' | 'artist' | 'albumName'>>,
  knownArtistNames: string[] = []
): boolean {
  const qKey = normalizeArtistNameKey(query);
  if (!qKey) return false;

  if (knownArtistNames.some((name) => areArtistNamesEquivalent(name, query))) {
    return true;
  }

  let exactArtistCount = 0;
  const exactArtistTrackNames = new Set<string>();
  const homonymArtists = new Set<string>();

  for (const track of candidates) {
    const rawCredits = extractAllArtistCredits(track.artist);
    const titleKey = normalizeArtistNameKey(track.name);
    const matchesArtist =
      areArtistNamesEquivalent(track.artist, query) ||
      rawCredits.some((credit) => areArtistNamesEquivalent(credit, query));

    if (matchesArtist) {
      exactArtistCount += 1;
      if (titleKey) exactArtistTrackNames.add(titleKey);
    } else if (titleKey === qKey || titleKey.startsWith(`${qKey} `)) {
      const fullArtist = normalizeArtistNameKey(track.artist);
      if (fullArtist) homonymArtists.add(fullArtist);
    }
  }

  if (exactArtistTrackNames.size >= 1 && exactArtistCount >= 1) return true;

  return false;
}

/**
 * Rank song search candidates while protecting artist searches from homonym
 * song-title hijack across all artists.
 */
export function scoreSearchCandidateSmart(
  track: Pick<Track, 'name' | 'artist' | 'albumName' | 'playCount' | 'streamUrls' | 'previewUrl' | 'sourceAvailability'>,
  query: string,
  options: { preferArtistMatch?: boolean } = {}
): number {
  const { preferArtistMatch = false } = options;
  const q = searchTokens(query);
  const title = searchTokens(track.name);
  const artist = searchTokens(track.artist);
  const album = searchTokens(track.albumName);
  const qText = q.join(' ');
  const titleText = title.join(' ');

  const rawCredits = extractAllArtistCredits(track.artist);
  const primaryCredit = rawCredits[0] || '';
  const isExactFullArtist = areArtistNamesEquivalent(track.artist, query);
  const isExactPrimaryArtist = Boolean(primaryCredit) && areArtistNamesEquivalent(primaryCredit, query);
  const isExactAnyCredit = rawCredits.some((credit) => areArtistNamesEquivalent(credit, query));
  const artistPrefixMatch =
    Boolean(qText) &&
    q.length === 1 &&
    (searchTokens(primaryCredit).join(' ').startsWith(`${qText} `) ||
      rawCredits.some((credit) => searchTokens(credit).join(' ').startsWith(`${qText} `)));
  const isExactTitle = Boolean(qText) && titleText === qText;

  let score = 0;

  if (preferArtistMatch) {
    // Artist intent mode: actual songs BY the artist always outrank unrelated
    // songs that merely happen to be NAMED after the artist.
    if (isExactFullArtist || isExactPrimaryArtist) {
      score += 240;
    } else if (isExactAnyCredit) {
      score += 185;
    } else if (artistPrefixMatch) {
      score += 165;
    } else if (doesTrackBelongToArtist(track, query)) {
      score += 140;
    } else {
      // Homonym title-only match (e.g., "Marino" by Shug da Trappa)
      if (isExactTitle || titleText.startsWith(`${qText} `)) {
        score -= 95;
      }
      score += q.filter((token) => artist.includes(token)).length * 14;
      score += q.filter((token) => title.includes(token)).length * 6;
    }
    score += Math.min(32, Math.log10(Math.max(1, track.playCount || 1)) * 4);
  } else {
    score += isExactTitle
      ? 120
      : titleText.startsWith(qText)
        ? 85
        : q.filter((token) => title.includes(token)).length * 18;
    score += isExactFullArtist || isExactPrimaryArtist
      ? 155
      : isExactAnyCredit
        ? 125
        : artistPrefixMatch
          ? 110
          : q.filter((token) => artist.includes(token)).length * 16;
    score += q.filter((token) => album.includes(token)).length * 4;
    score += Math.min(28, Math.log10(Math.max(1, track.playCount || 1)) * 3.5);
  }

  // Strongly prefer full-length streams over 30s preview-only or metadata-only listings
  const hasFullStream =
    track.sourceAvailability === 'full' || Object.values(track.streamUrls || {}).some(Boolean);
  if (hasFullStream) {
    score += 48;
  } else if (track.sourceAvailability === 'preview') {
    score -= 28;
  } else if (track.sourceAvailability === 'metadata') {
    score -= 42;
  }

  const hay = `${track.name} ${track.albumName}`.toLowerCase();
  if (
    /\b(mashup|remix|sped\s*up|slowed|lo-fi|cover|interlude)\b/.test(hay) &&
    !/\b(mashup|remix|sped|lo-fi|cover|interlude)\b/.test(query.toLowerCase())
  ) {
    score -= 40;
  }

  return score;
}

export function filterTracksStrictlyByArtist(tracks: Track[], artistName: string): Track[] {
  const clean = String(artistName || '').trim();
  if (!clean) return tracks;
  return tracks.filter((track) => doesTrackBelongToArtist(track, clean));
}

export function applyAiTrackClassifications(
  tracks: Track[],
  classifications: Record<string, AiTrackMetaEntry | AiTrackClassification | undefined>,
  options: { dropJunk?: boolean; requireArtistMatch?: boolean; minRelevance?: number } = {}
): Track[] {
  const { dropJunk = true, requireArtistMatch = false, minRelevance = 0 } = options;
  const out: Track[] = [];
  for (const track of tracks) {
    if (dropJunk && isJunkTrack(track)) continue;
    const key = buildTrackMetaCacheKey(track);
    const meta = classifications[track.id] || classifications[key];
    if (!meta) {
      out.push(track);
      continue;
    }
    if (dropJunk && meta.isJunk) continue;
    if (requireArtistMatch && 'artistMatch' in meta && meta.artistMatch === false) continue;
    if (
      minRelevance > 0 &&
      'relevance' in meta &&
      typeof meta.relevance === 'number' &&
      meta.relevance < minRelevance
    ) {
      continue;
    }
    const normalizedLang = normalizeDiscoverLanguage(meta.language);
    out.push({
      ...track,
      language: normalizedLang || track.language,
      aiReason: 'reason' in meta && meta.reason ? meta.reason : track.aiReason,
    });
  }
  return out;
}

export function resolveEffectiveLanguage(
  track: Track,
  aiMetaCache: Record<string, AiTrackMetaEntry | undefined>
): MusicLanguage | 'Other' {
  const cached = aiMetaCache[buildTrackMetaCacheKey(track)];
  if (cached?.language) {
    return normalizeDiscoverLanguage(cached.language) || cached.language;
  }
  return normalizeDiscoverLanguage(track.language) || track.language || 'Other';
}

export function formatArtistFanLabel(fanCount?: number, prefix = 'Artist'): string {
  const count = Number(fanCount || 0);
  if (!Number.isFinite(count) || count < 20) return prefix;
  let formatted = '';
  if (count >= 1_000_000) {
    formatted = `${(count / 1_000_000).toFixed(1).replace(/\.0$/, '')}M fans`;
  } else if (count >= 1_000) {
    formatted = `${Math.round(count / 1_000)}K fans`;
  } else {
    formatted = `${Math.round(count)} fans`;
  }
  return prefix ? `${prefix} · ${formatted}` : formatted;
}

export function getArtistInitials(name: string): string {
  const words = String(name || '')
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return '♪';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0] || ''}${words[words.length - 1][0] || ''}`.toUpperCase();
}

const LANGUAGE_CONFLICT_GENRES = new Set([
  'hindi', 'english', 'punjabi', 'japanese', 'j-pop', 'jpop', 'korean', 'k-pop', 'kpop',
  'tamil', 'telugu', 'malayalam', 'kannada', 'bengali', 'marathi', 'gujarati', 'haryanvi',
  'bhojpuri', 'urdu', 'spanish', 'french', 'italian', 'chinese', 'arabic', 'portuguese',
  'german', 'turkish', 'thai', 'indonesian',
]);

const GENERIC_IGNORED_GENRES = new Set([
  'other', 'unknown', 'music', 'track', 'tracks', 'song', 'songs', 'general',
  'deezer', 'itunes', 'jiosaavn', 'catalog', 'musicbrainz metadata',
]);

export function formatTrackCardMeta(track: Pick<Track, 'language' | 'genre'>): string[] {
  const lang = normalizeDiscoverLanguage(track.language);
  const rawGenre = track.genre ? String(track.genre).split(/[,/&·]/)[0]?.trim() : '';
  const genreLow = rawGenre.toLowerCase();
  const isIgnoredGenre =
    !rawGenre ||
    GENERIC_IGNORED_GENRES.has(genreLow) ||
    LANGUAGE_CONFLICT_GENRES.has(genreLow) ||
    (lang && genreLow === lang.toLowerCase());
  return [lang, isIgnoredGenre ? null : rawGenre].filter((v): v is string => Boolean(v));
}
