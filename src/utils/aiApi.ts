import type { MusicLanguage, MusicRegion, Track } from '../types/music';
import { apiUrl } from './apiUrl';

export interface AiSearchResponse {
  interpretation: string;
  vibeTags: string[];
  tracks: Track[];
}

export interface AiDiscoverResponse {
  title: string;
  subtitle: string;
  tracks: Track[];
}

export interface AiRadioResponse {
  stationName: string;
  description: string;
  tracks: Track[];
}

export interface AiInsightsResponse {
  story: string;
  mood: string;
  energy: string;
  bestMoment: string;
  similarTracks: Track[];
}

async function postAiJson<T>(path: string, payload: Record<string, unknown>): Promise<T> {
  const response = await fetch(apiUrl(path), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = (await response.json().catch(() => ({}))) as T & { ok?: boolean; error?: string };
  if (!response.ok || data.ok === false) {
    throw new Error(data.error || `AI request failed (${response.status})`);
  }
  return data;
}

export function fetchAiSearch(params: {
  query: string;
  region: MusicRegion;
  language?: MusicLanguage | 'All';
  silent?: boolean;
}): Promise<AiSearchResponse> {
  return postAiJson<AiSearchResponse>('/api/ai/search', {
    query: params.query,
    region: params.region,
    language: params.language && params.language !== 'All' ? params.language : '',
    silent: Boolean(params.silent),
  });
}

export function fetchAiDiscover(params: {
  prompt?: string;
  mood?: string;
  region: MusicRegion;
  languages?: MusicLanguage[];
  favoriteArtists?: string[];
  likedSample?: Track[];
  recentSample?: Track[];
  refresh?: boolean;
  silent?: boolean;
}): Promise<AiDiscoverResponse> {
  return postAiJson<AiDiscoverResponse>('/api/ai/discover', {
    prompt: params.prompt || '',
    mood: params.mood || '',
    region: params.region,
    languages: params.languages || [],
    favoriteArtists: (params.favoriteArtists || []).slice(0, 8),
    likedSample: (params.likedSample || []).slice(0, 8).map((t) => `${t.name} - ${t.artist}`),
    recentSample: (params.recentSample || []).slice(0, 8).map((t) => `${t.name} - ${t.artist}`),
    refresh: Boolean(params.refresh),
    silent: Boolean(params.silent),
  });
}

export function fetchAiRadio(params: {
  seedTrack?: Track | null;
  prompt?: string;
  region: MusicRegion;
  exclude?: Track[];
  count?: number;
}): Promise<AiRadioResponse> {
  return postAiJson<AiRadioResponse>('/api/ai/radio', {
    seedTrack: params.seedTrack?.name || '',
    seedArtist: params.seedTrack?.artist || '',
    prompt: params.prompt || '',
    region: params.region,
    exclude: (params.exclude || []).slice(-20).map((t) => `${t.name}::${t.artist.split(',')[0]?.trim() || ''}`),
    count: params.count || 8,
  });
}

export interface AiFilterItem {
  id: string;
  language: MusicLanguage;
  isJunk: boolean;
  artistMatch?: boolean;
  relevance?: number;
}

export interface AiFilterResponse {
  model: string;
  cachedCount: number;
  fallback?: boolean;
  results: AiFilterItem[];
}

export function filterTracksWithAi(params: {
  tracks: Track[];
  targetLanguage?: MusicLanguage | 'All';
  targetArtist?: string;
  preferredLanguages?: MusicLanguage[];
  favoriteArtists?: string[];
  recentSample?: Track[];
  requireRelevance?: boolean;
}): Promise<AiFilterResponse> {
  return postAiJson<AiFilterResponse>('/api/ai/filter', {
    tracks: params.tracks.slice(0, 45).map((t) => ({
      id: t.id,
      name: t.name,
      artist: t.artist,
      albumName: t.albumName || 'Single',
      language: t.language || 'Other',
    })),
    targetLanguage: params.targetLanguage && params.targetLanguage !== 'All' ? params.targetLanguage : '',
    targetArtist: params.targetArtist || '',
    preferredLanguages: params.preferredLanguages || [],
    favoriteArtists: (params.favoriteArtists || []).slice(0, 12),
    recentSample: (params.recentSample || []).slice(0, 10).map((t) => `${t.name} - ${t.artist}`),
    requireRelevance: Boolean(params.requireRelevance),
  });
}

export function fetchAiTrackInsights(
  track: Track,
  region: MusicRegion,
  options?: { silent?: boolean }
): Promise<AiInsightsResponse> {
  return postAiJson<AiInsightsResponse>('/api/ai/insights', {
    title: track.name,
    artist: track.artist,
    album: track.albumName,
    region,
    silent: Boolean(options?.silent),
  });
}
