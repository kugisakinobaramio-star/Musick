import type { Express, Request, Response } from 'express';
import { GoogleGenAI } from '@google/genai';
import {
  JIOSAAVN_NATIVE_HEADERS,
  mapNativeSaavnSong,
  type NativeSaavnSongRaw,
  type SaavnNormalizedSong,
} from '../src/utils/jiosaavnNative.ts';
import {
  decodeHtmlEntities,
  scoreAuthenticTrackCandidate,
} from '../src/utils/playerEngine.ts';
import { isJunkTrack } from '../src/utils/tasteTaxonomy.ts';

const SAAVN_BASE = 'https://saavn.sumit.co';
const JIOSAAVN_API_BASE = 'https://www.jiosaavn.com/api.php';
const MAX_JSON_BODY_BYTES = 128 * 1024;
const AI_MODEL = 'gemini-helium';

export interface AiResolvedTrack {
  id: string;
  name: string;
  artist: string;
  albumName: string;
  year?: string;
  duration: number;
  image: string;
  language?: string;
  region?: string;
  genre?: string;
  hasLyrics?: boolean;
  sourceProvider?: string;
  sourceAvailability?: 'full' | 'preview' | 'lookup';
  previewUrl?: string;
  streamUrls?: Record<string, string>;
  aiReason?: string;
}

interface SuggestedTrack {
  title: string;
  artist: string;
  reason?: string;
  language?: string;
}

function getGeminiApiKey(): string {
  const g = globalThis as {
    process?: { env?: Record<string, string | undefined> };
    __MUSICKK_WORKER_ENV__?: { GEMINI_API_KEY?: unknown };
  };
  const fromWorker =
    typeof g.__MUSICKK_WORKER_ENV__?.GEMINI_API_KEY === 'string'
      ? g.__MUSICKK_WORKER_ENV__.GEMINI_API_KEY.trim()
      : '';
  const fromProcess =
    typeof g.process?.env?.GEMINI_API_KEY === 'string'
      ? g.process.env.GEMINI_API_KEY.trim()
      : '';
  return fromWorker || fromProcess;
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    const err = new Error('AI features are not configured yet — GEMINI_API_KEY is missing on the server.');
    (err as Error & { statusCode?: number }).statusCode = 503;
    throw err;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function handleAiError(res: Response, error: unknown): void {
  const errObj = error as { statusCode?: number; status?: number; message?: string };
  const rawStatus = Number(errObj?.statusCode || errObj?.status || 0);
  const message = String(errObj?.message || 'AI request failed. Please try again.');
  if (/API_KEY_INVALID|PERMISSION_DENIED|403/i.test(message) || rawStatus === 403) {
    res.status(403).json({
      ok: false,
      error: 'Gemini API key rejected. Please verify GEMINI_API_KEY in Settings > Secrets.',
    });
    return;
  }
  if (/RESOURCE_EXHAUSTED|quota|429/i.test(message) || rawStatus === 429) {
    res.status(429).json({
      ok: false,
      error: 'AI quota limit reached right now. Please try again shortly or upgrade your key in Settings > Secrets.',
    });
    return;
  }
  if (rawStatus === 503 || /GEMINI_API_KEY is missing/i.test(message)) {
    res.status(503).json({
      ok: false,
      error: 'GEMINI_API_KEY is not configured on the server yet. Add it in Settings > Secrets to enable live AI curation.',
    });
    return;
  }
  res.status(502).json({ ok: false, error: message.slice(0, 260) });
}

async function readJsonBody(req: Request): Promise<Record<string, unknown>> {
  const existingBody = (req as Request & { body?: unknown }).body;
  if (existingBody && typeof existingBody === 'object' && !Array.isArray(existingBody)) {
    return existingBody as Record<string, unknown>;
  }
  return new Promise((resolve, reject) => {
    let total = 0;
    const chunks: Uint8Array[] = [];
    req.on('data', (chunk: Uint8Array | string) => {
      const bytes = typeof chunk === 'string' ? new TextEncoder().encode(chunk) : new Uint8Array(chunk);
      total += bytes.byteLength;
      if (total > MAX_JSON_BODY_BYTES) {
        reject(Object.assign(new Error('Request payload too large.'), { statusCode: 413 }));
        req.destroy();
        return;
      }
      chunks.push(bytes);
    });
    req.on('end', () => {
      const combined = new Uint8Array(total);
      let offset = 0;
      for (const part of chunks) {
        combined.set(part, offset);
        offset += part.byteLength;
      }
      const raw = new TextDecoder().decode(combined).trim();
      if (!raw) {
        resolve({});
        return;
      }
      try {
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          reject(Object.assign(new Error('Invalid JSON object payload.'), { statusCode: 400 }));
          return;
        }
        resolve(parsed as Record<string, unknown>);
      } catch {
        reject(Object.assign(new Error('Malformed JSON request body.'), { statusCode: 400 }));
      }
    });
    req.on('error', reject);
  });
}

function cleanStr(value: unknown, maxLen = 180): string {
  return typeof value === 'string' ? value.trim().slice(0, maxLen) : '';
}

function cleanStrList(value: unknown, maxItems = 12, maxLen = 80): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((entry) => cleanStr(entry, maxLen))
    .filter(Boolean)
    .slice(0, maxItems);
}

async function fetchJsonWithTimeout<T>(
  url: string,
  timeoutMs = 3500,
  headers: Record<string, string> = {}
): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36',
        ...headers,
      },
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function mapNormalizedSaavnToTrack(
  song: SaavnNormalizedSong,
  region: string,
  aiReason?: string,
  fallbackLang?: string
): AiResolvedTrack {
  const streamUrls: Record<string, string> = {};
  for (const dl of song.downloadUrl || []) {
    if (dl.quality && dl.url) streamUrls[dl.quality] = dl.url;
  }
  const bestImage =
    song.image?.find((i) => i.quality === '500x500' && i.url)?.url ||
    song.image?.[song.image.length - 1]?.url ||
    '';
  const primaryArtists = (song.artists?.primary || [])
    .map((a) => decodeHtmlEntities(String(a.name || '').trim()))
    .filter(Boolean)
    .join(', ');
  const lang = song.language
    ? song.language.charAt(0).toUpperCase() + song.language.slice(1).toLowerCase()
    : fallbackLang || 'Other';

  return {
    id: `saavn-${song.id}`,
    name: decodeHtmlEntities(String(song.name || 'Untitled')),
    artist: primaryArtists || 'Unknown Artist',
    albumName: decodeHtmlEntities(String(song.album?.name || 'Single')),
    year: song.year ? String(song.year) : undefined,
    duration: Number(song.duration) || 200,
    image: bestImage,
    language: lang === 'Jpop' || lang === 'J-Pop' ? 'Japanese' : lang,
    region,
    genre: lang === 'Jpop' ? 'Japanese' : lang,
    hasLyrics: true,
    sourceProvider: 'JioSaavn',
    sourceAvailability: Object.keys(streamUrls).length > 0 ? 'full' : 'lookup',
    streamUrls: Object.keys(streamUrls).length > 0 ? streamUrls : undefined,
    aiReason,
  };
}

interface MirrorSongRaw {
  id?: string;
  name?: string;
  year?: string | number;
  duration?: number | string;
  language?: string;
  album?: { name?: string };
  artists?: { primary?: Array<{ name?: string }> };
  image?: Array<{ quality?: string; url?: string }>;
  downloadUrl?: Array<{ quality?: string; url?: string }>;
}

interface DeezerTrackRaw {
  id?: number;
  title?: string;
  title_short?: string;
  duration?: number;
  preview?: string;
  artist?: { name?: string; picture_big?: string; picture_medium?: string };
  album?: { title?: string; cover_big?: string; cover_medium?: string };
}

interface ItunesTrackRaw {
  trackId?: number;
  trackName?: string;
  artistName?: string;
  collectionName?: string;
  releaseDate?: string;
  trackTimeMillis?: number;
  artworkUrl100?: string;
  previewUrl?: string;
  primaryGenreName?: string;
}

async function resolveSuggestedTrack(
  suggestion: SuggestedTrack,
  region: string
): Promise<AiResolvedTrack | null> {
  const query = `${suggestion.title} ${suggestion.artist}`.trim();
  if (!query) return null;

  const [nativeRes, mirrorRes, deezerRes, itunesRes] = await Promise.allSettled([
    fetchJsonWithTimeout<{ results?: NativeSaavnSongRaw[] }>(
      `${JIOSAAVN_API_BASE}?__call=search.getResults&q=${encodeURIComponent(query)}&n=5&p=1&_format=json&_marker=0&api_version=4`,
      3200,
      JIOSAAVN_NATIVE_HEADERS
    ),
    fetchJsonWithTimeout<{ data?: { results?: MirrorSongRaw[] } }>(
      `${SAAVN_BASE}/api/search/songs?query=${encodeURIComponent(query)}&page=0&limit=5`,
      3200
    ),
    fetchJsonWithTimeout<{ data?: DeezerTrackRaw[] }>(
      `https://api.deezer.com/search?q=${encodeURIComponent(query)}&limit=4`,
      3000
    ),
    fetchJsonWithTimeout<{ results?: ItunesTrackRaw[] }>(
      `https://itunes.apple.com/search?term=${encodeURIComponent(query)}&media=music&entity=song&limit=4`,
      3000
    ),
  ]);

  // 1. Prefer full-stream JioSaavn match with strict artist+title scoring
  const saavnCandidates: SaavnNormalizedSong[] = [];
  if (nativeRes.status === 'fulfilled' && nativeRes.value?.results) {
    for (const raw of nativeRes.value.results) {
      const mapped = mapNativeSaavnSong(raw);
      if (mapped) saavnCandidates.push(mapped);
    }
  }
  if (mirrorRes.status === 'fulfilled' && mirrorRes.value?.data?.results) {
    for (const raw of mirrorRes.value.data.results) {
      if (!raw.id || !raw.name) continue;
      saavnCandidates.push({
        id: String(raw.id),
        name: raw.name,
        year: raw.year ? String(raw.year) : undefined,
        duration: Number(raw.duration) || 0,
        language: raw.language,
        album: { name: raw.album?.name },
        artists: { primary: raw.artists?.primary || [] },
        image: (raw.image || []).map((i) => ({ quality: i.quality || '', url: i.url || '' })),
        downloadUrl: (raw.downloadUrl || []).map((d) => ({ quality: d.quality || '', url: d.url || '' })),
      } as SaavnNormalizedSong);
    }
  }

  let bestSaavn: { score: number; song: SaavnNormalizedSong } | null = null;
  for (const song of saavnCandidates) {
    if (!song.downloadUrl?.length) continue;
    const primaryArtists = (song.artists?.primary || [])
      .map((a) => String(a.name || '').trim())
      .filter(Boolean)
      .join(', ');
    const score = scoreAuthenticTrackCandidate({
      itemTitle: String(song.name || ''),
      itemArtist: primaryArtists,
      requestedTitle: suggestion.title,
      requestedArtist: suggestion.artist,
      itemDurationSec: Number(song.duration || 0),
    });
    if (score !== null && (!bestSaavn || score > bestSaavn.score)) {
      bestSaavn = { score, song };
    }
  }
  if (bestSaavn) {
    return mapNormalizedSaavnToTrack(bestSaavn.song, region, suggestion.reason, suggestion.language);
  }

  // 2. Fallback to Deezer
  if (deezerRes.status === 'fulfilled' && deezerRes.value?.data?.length) {
    let bestDz: { score: number; item: DeezerTrackRaw } | null = null;
    for (const item of deezerRes.value.data) {
      const score = scoreAuthenticTrackCandidate({
        itemTitle: item.title_short || item.title || '',
        itemArtist: item.artist?.name || '',
        requestedTitle: suggestion.title,
        requestedArtist: suggestion.artist,
        itemDurationSec: Number(item.duration || 0),
      });
      if (score !== null && (!bestDz || score > bestDz.score)) {
        bestDz = { score, item };
      }
    }
    if (bestDz) {
      const item = bestDz.item;
      return {
        id: `dz-${item.id}`,
        name: item.title_short || item.title || suggestion.title,
        artist: item.artist?.name || suggestion.artist,
        albumName: item.album?.title || 'Single',
        duration: Number(item.duration) || 200,
        image: item.album?.cover_big || item.album?.cover_medium || item.artist?.picture_big || '',
        language: suggestion.language || 'Other',
        region,
        genre: suggestion.language || 'Pop',
        hasLyrics: true,
        previewUrl: item.preview || undefined,
        sourceProvider: 'Deezer',
        sourceAvailability: item.preview ? 'preview' : 'lookup',
        aiReason: suggestion.reason,
      };
    }
  }

  // 3. Fallback to iTunes
  if (itunesRes.status === 'fulfilled' && itunesRes.value?.results?.length) {
    let bestIt: { score: number; item: ItunesTrackRaw } | null = null;
    for (const item of itunesRes.value.results) {
      const score = scoreAuthenticTrackCandidate({
        itemTitle: item.trackName || '',
        itemArtist: item.artistName || '',
        requestedTitle: suggestion.title,
        requestedArtist: suggestion.artist,
        itemDurationSec: item.trackTimeMillis ? Math.round(item.trackTimeMillis / 1000) : 0,
      });
      if (score !== null && (!bestIt || score > bestIt.score)) {
        bestIt = { score, item };
      }
    }
    if (bestIt) {
      const item = bestIt.item;
      return {
        id: `itunes-${item.trackId}`,
        name: item.trackName || suggestion.title,
        artist: item.artistName || suggestion.artist,
        albumName: item.collectionName || 'Single',
        year: item.releaseDate ? item.releaseDate.slice(0, 4) : undefined,
        duration: item.trackTimeMillis ? Math.round(item.trackTimeMillis / 1000) : 200,
        image: (item.artworkUrl100 || '').replace('100x100bb', '300x300bb'),
        language: suggestion.language || 'Other',
        region,
        genre: item.primaryGenreName || suggestion.language || 'Pop',
        hasLyrics: true,
        previewUrl: item.previewUrl || undefined,
        sourceProvider: 'Apple Music',
        sourceAvailability: item.previewUrl ? 'preview' : 'lookup',
        aiReason: suggestion.reason,
      };
    }
  }

  // 4. Last fallback: top Saavn candidate if available with full stream
  const anyPlayableSaavn = saavnCandidates.find((s) => s.downloadUrl?.length);
  if (anyPlayableSaavn) {
    return mapNormalizedSaavnToTrack(anyPlayableSaavn, region, suggestion.reason, suggestion.language);
  }
  return null;
}

async function resolveSuggestionsToTracks(
  suggestions: SuggestedTrack[],
  region: string,
  excludeTitles: Set<string> = new Set()
): Promise<AiResolvedTrack[]> {
  const settled = await Promise.allSettled(
    suggestions.map((item) => resolveSuggestedTrack(item, region))
  );
  const out: AiResolvedTrack[] = [];
  const seenKeys = new Set<string>(excludeTitles);
  for (const res of settled) {
    if (res.status !== 'fulfilled' || !res.value) continue;
    const track = res.value;
    const key = `${track.name.toLowerCase().trim()}::${track.artist.toLowerCase().split(',')[0]?.trim() || ''}`;
    if (seenKeys.has(track.id) || seenKeys.has(key)) continue;
    seenKeys.add(track.id);
    seenKeys.add(key);
    out.push(track);
  }
  return out;
}

async function callGeminiJson<T>(
  systemInstruction: string,
  prompt: string,
  schema: Record<string, unknown>
): Promise<T> {
  const ai = getGeminiClient();
  const interaction = await ai.interactions.create({
    model: AI_MODEL,
    system_instruction: systemInstruction,
    input: prompt,
    store: false,
    generation_config: { thinking_level: 'low' },
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema,
    },
  });
  const text = interaction.output_text?.trim();
  if (!text) {
    throw new Error('AI returned an empty response. Please try again.');
  }
  return JSON.parse(text) as T;
}

const TRACK_SUGGESTIONS_SCHEMA = {
  type: 'array',
  items: {
    type: 'object',
    properties: {
      title: { type: 'string', description: 'Exact official song title.' },
      artist: { type: 'string', description: 'Primary recording artist name.' },
      language: { type: 'string', description: 'Main language (e.g. Hindi, English, J-Pop, Punjabi, Korean).' },
      reason: { type: 'string', description: 'Short 6-12 word reason why this track fits.' },
    },
    required: ['title', 'artist', 'reason'],
  },
};

export function mountAiRoutes(app: Express): void {
  const aiRateLimits = new Map<string, { count: number; resetAt: number }>();

  app.use('/api/ai', (req, res, next) => {
    const now = Date.now();
    const key = req.get('cf-connecting-ip') || req.ip || req.socket.remoteAddress || 'unknown';
    let bucket = aiRateLimits.get(key);
    if (!bucket || bucket.resetAt <= now) {
      bucket = { count: 0, resetAt: now + 60_000 };
      aiRateLimits.set(key, bucket);
    }
    bucket.count += 1;
    if (bucket.count > 30) {
      res.setHeader('Retry-After', String(Math.max(1, Math.ceil((bucket.resetAt - now) / 1000))));
      res.status(429).json({ ok: false, error: 'Too many AI requests. Please wait a moment and try again.' });
      return;
    }
    if (aiRateLimits.size > 5000) {
      for (const [ip, limit] of aiRateLimits) {
        if (limit.resetAt <= now) aiRateLimits.delete(ip);
        if (aiRateLimits.size <= 4000) break;
      }
    }
    next();
  });

  app.get('/api/ai/status', (_req, res) => {
    res.json({ ok: true, configured: Boolean(getGeminiApiKey()), model: AI_MODEL });
  });

  // Natural-language AI Search -> real playable catalog tracks
  app.post('/api/ai/search', async (req, res) => {
    try {
      const body = await readJsonBody(req);
      const query = cleanStr(body.query, 280);
      const region = cleanStr(body.region, 10).toUpperCase() || 'IN';
      const language = cleanStr(body.language, 40);
      if (!query || query.length < 2) {
        res.status(400).json({ ok: false, error: 'Enter a vibe, mood, lyric hint, or song description to search.' });
        return;
      }

      const aiPayload = await callGeminiJson<{
        interpretation: string;
        vibeTags: string[];
        suggestions: SuggestedTrack[];
      }>(
        'You are MusicKK AI Search, a deeply knowledgeable music curator covering Hindi, Punjabi, Bollywood, English, J-Pop, anime OSTs, K-Pop, R&B, indie, rock, hip-hop, and global music. Interpret natural language queries (moods, lyrics themes, movie vibes, eras, activities, "songs like X") and return ONLY real, famous or beloved official studio recordings that exist on streaming platforms. Never invent song titles.',
        `User search: "${query}"\nRegion preference: ${region}\nLanguage filter: ${language || 'Any (open to Hindi, English, J-Pop, global)'}\nReturn 10 distinct real songs that match best, ordered from strongest match to creative discovery.`,
        {
          type: 'object',
          properties: {
            interpretation: { type: 'string', description: 'One concise sentence summarizing what vibe/query was understood.' },
            vibeTags: { type: 'array', items: { type: 'string' }, description: '3 to 4 concise mood/genre tags.' },
            suggestions: TRACK_SUGGESTIONS_SCHEMA,
          },
          required: ['interpretation', 'vibeTags', 'suggestions'],
        }
      );

      const tracks = await resolveSuggestionsToTracks(aiPayload.suggestions || [], region);
      res.setHeader('Cache-Control', 'no-store');
      res.json({
        ok: true,
        interpretation: aiPayload.interpretation,
        vibeTags: (aiPayload.vibeTags || []).slice(0, 5),
        tracks,
      });
    } catch (err) {
      handleAiError(res, err);
    }
  });

  // Personalized / Prompt-driven AI Discover shelf -> real playable tracks
  app.post('/api/ai/discover', async (req, res) => {
    try {
      const body = await readJsonBody(req);
      const prompt = cleanStr(body.prompt, 240);
      const mood = cleanStr(body.mood, 80);
      const region = cleanStr(body.region, 10).toUpperCase() || 'IN';
      const languages = cleanStrList(body.languages, 8, 30);
      const favoriteArtists = cleanStrList(body.favoriteArtists, 10, 60);
      const likedSample = cleanStrList(body.likedSample, 10, 100);
      const recentSample = cleanStrList(body.recentSample, 10, 100);

      const contextLines = [
        prompt ? `Listener prompt: "${prompt}"` : 'Listener prompt: Surprise me with fresh, high-taste picks matching my listening profile.',
        mood ? `Selected mood: ${mood}` : '',
        `Region: ${region}`,
        languages.length ? `Preferred languages: ${languages.join(', ')}` : 'Languages: Mix Hindi, English, J-Pop, or global gems freely.',
        favoriteArtists.length ? `Favorite artists: ${favoriteArtists.join(', ')}` : '',
        likedSample.length ? `Recently liked songs: ${likedSample.join(' | ')}` : '',
        recentSample.length ? `Recently played songs: ${recentSample.join(' | ')}` : '',
      ].filter(Boolean);

      const aiPayload = await callGeminiJson<{
        title: string;
        subtitle: string;
        suggestions: SuggestedTrack[];
      }>(
        'You are MusicKK AI DJ & Discover curator. Build a cohesive, exciting discovery mix with 12 REAL, well-known and hidden-gem studio songs (never invent fake songs). Do not repeat artists more than once. Avoid repeating the exact songs already in the listener\'s liked/recent lists.',
        contextLines.join('\n'),
        {
          type: 'object',
          properties: {
            title: { type: 'string', description: 'Catchy 3-5 word mix title.' },
            subtitle: { type: 'string', description: 'One punchy sentence describing the vibe and journey of this mix.' },
            suggestions: TRACK_SUGGESTIONS_SCHEMA,
          },
          required: ['title', 'subtitle', 'suggestions'],
        }
      );

      const exclude = new Set<string>();
      for (const item of [...likedSample, ...recentSample]) {
        exclude.add(item.toLowerCase().trim());
      }
      const tracks = await resolveSuggestionsToTracks(aiPayload.suggestions || [], region, exclude);
      res.setHeader('Cache-Control', 'no-store');
      res.json({
        ok: true,
        title: aiPayload.title,
        subtitle: aiPayload.subtitle,
        tracks,
      });
    } catch (err) {
      handleAiError(res, err);
    }
  });

  // Infinite AI Radio / Queue Continuation & Prompt Playlist Generator
  app.post('/api/ai/radio', async (req, res) => {
    try {
      const body = await readJsonBody(req);
      const seedTrack = cleanStr(body.seedTrack, 120);
      const seedArtist = cleanStr(body.seedArtist, 80);
      const prompt = cleanStr(body.prompt, 240);
      const region = cleanStr(body.region, 10).toUpperCase() || 'IN';
      const excludeList = cleanStrList(body.exclude, 25, 100);
      const count = Math.min(12, Math.max(4, Number(body.count) || 8));

      if (!seedTrack && !prompt) {
        res.status(400).json({ ok: false, error: 'Provide a seed track or prompt to start AI Radio.' });
        return;
      }

      const aiPayload = await callGeminiJson<{
        stationName: string;
        description: string;
        suggestions: SuggestedTrack[];
      }>(
        'You are MusicKK AI Radio. Generate a seamless next-up sequence of real, official studio songs with smooth energy, mood, and sonic transitions. Never repeat songs from the exclude list, and never invent fake titles.',
        [
          seedTrack ? `Seed track: "${seedTrack}" by ${seedArtist || 'Unknown Artist'}` : '',
          prompt ? `Direction: ${prompt}` : '',
          `Region: ${region}`,
          excludeList.length ? `Do NOT include any of these already-queued/played tracks: ${excludeList.join(' | ')}` : '',
          `Return exactly ${count} real songs that flow smoothly next.`,
        ].filter(Boolean).join('\n'),
        {
          type: 'object',
          properties: {
            stationName: { type: 'string', description: 'Short 2-4 word radio station or playlist name.' },
            description: { type: 'string', description: 'One concise sentence explaining the musical flow.' },
            suggestions: TRACK_SUGGESTIONS_SCHEMA,
          },
          required: ['stationName', 'description', 'suggestions'],
        }
      );

      const exclude = new Set(excludeList.map((e) => e.toLowerCase().trim()));
      const tracks = await resolveSuggestionsToTracks(aiPayload.suggestions || [], region, exclude);
      res.setHeader('Cache-Control', 'no-store');
      res.json({
        ok: true,
        stationName: aiPayload.stationName,
        description: aiPayload.description,
        tracks,
      });
    } catch (err) {
      handleAiError(res, err);
    }
  });

  // AI Track Insights + Similar playable tracks
  app.post('/api/ai/insights', async (req, res) => {
    try {
      const body = await readJsonBody(req);
      const title = cleanStr(body.title, 120);
      const artist = cleanStr(body.artist, 100);
      const album = cleanStr(body.album, 100);
      const region = cleanStr(body.region, 10).toUpperCase() || 'IN';
      if (!title) {
        res.status(400).json({ ok: false, error: 'No active track selected.' });
        return;
      }

      const aiPayload = await callGeminiJson<{
        story: string;
        mood: string;
        energy: string;
        bestMoment: string;
        similar: SuggestedTrack[];
      }>(
        'You are a concise, passionate music journalist for MusicKK. Share accurate, engaging context on a song (keep claims honest—if unsure about exact recording facts, focus on musical feel and emotional tone) and recommend 4 real songs with similar sonic DNA.',
        `Track: "${title}" by ${artist || 'Unknown Artist'}${album ? ` (Album: ${album})` : ''}`,
        {
          type: 'object',
          properties: {
            story: { type: 'string', description: '2 crisp sentences on the song vibe, sonic texture, and appeal.' },
            mood: { type: 'string', description: '2-3 word mood description.' },
            energy: { type: 'string', description: 'Short energy label like Low · Dreamy, Mid · Groovy, or High · Anthem.' },
            bestMoment: { type: 'string', description: 'Best listening scenario in 4-8 words.' },
            similar: TRACK_SUGGESTIONS_SCHEMA,
          },
          required: ['story', 'mood', 'energy', 'bestMoment', 'similar'],
        }
      );

      const similarTracks = await resolveSuggestionsToTracks((aiPayload.similar || []).slice(0, 4), region, new Set([`${title.toLowerCase()}::${artist.toLowerCase().split(',')[0]?.trim() || ''}`]));
      res.setHeader('Cache-Control', 'no-store');
      res.json({
        ok: true,
        story: aiPayload.story,
        mood: aiPayload.mood,
        energy: aiPayload.energy,
        bestMoment: aiPayload.bestMoment,
        similarTracks,
      });
    } catch (err) {
      handleAiError(res, err);
    }
  });

  // Bounded server-side LRU cache for AI track metadata classifications so
  // language verification, junk detection, and artist matching are instant after
  // the first lookup and conserve Gemini API quota.
  interface CachedTrackMeta {
    language: string;
    isJunk: boolean;
    updatedAt: number;
  }
  const aiTrackMetaCache = new Map<string, CachedTrackMeta>();
  const MAX_AI_META_CACHE = 2000;
  const AI_META_TTL_MS = 7 * 24 * 60 * 60 * 1000;

  const normalizeMetaKey = (title: string, artist: string): string => {
    const t = String(title || '')
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/\([^)]*\)|\[[^\]]*\]/g, ' ')
      .replace(/[^\p{L}\p{N}]+/gu, ' ')
      .trim();
    const a = String(artist || '')
      .split(/[,&]|feat\.?|ft\.?/i)[0]
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^\p{L}\p{N}]+/gu, ' ')
      .trim();
    return `${t}::${a}`;
  };

  const setCachedMeta = (key: string, entry: CachedTrackMeta) => {
    if (aiTrackMetaCache.has(key)) aiTrackMetaCache.delete(key);
    aiTrackMetaCache.set(key, entry);
    if (aiTrackMetaCache.size > MAX_AI_META_CACHE) {
      const oldest = aiTrackMetaCache.keys().next().value;
      if (oldest) aiTrackMetaCache.delete(oldest);
    }
  };

  const SUPPORTED_AI_LANGS = new Set([
    'Hindi', 'Punjabi', 'Haryanvi', 'Marathi', 'Bengali', 'Tamil', 'Telugu',
    'Kannada', 'Malayalam', 'Gujarati', 'Bhojpuri', 'Urdu', 'English', 'French',
    'Spanish', 'Korean', 'Japanese', 'Chinese', 'Arabic', 'Portuguese', 'German',
    'Italian', 'Turkish', 'Thai', 'Indonesian', 'Other',
  ]);

  const normalizeAiLang = (raw: unknown): string => {
    const s = cleanStr(raw, 40);
    if (!s) return 'Other';
    const low = s.toLowerCase();
    if (low === 'j-pop' || low === 'jpop' || low.includes('japanese')) return 'Japanese';
    if (low === 'k-pop' || low === 'kpop' || low.includes('korean')) return 'Korean';
    if (low.includes('hindi') || low.includes('bollywood')) return 'Hindi';
    if (low.includes('punjabi')) return 'Punjabi';
    if (low.includes('english')) return 'English';
    const titled = s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
    return SUPPORTED_AI_LANGS.has(titled) ? titled : 'Other';
  };

  let aiFilterCooldownUntil = 0;

  // AI-powered track language classifier, junk filter, artist-intent verifier & relevance scorer
  app.post('/api/ai/filter', async (req, res) => {
    const body = await readJsonBody(req);
    const rawTracks = Array.isArray(body.tracks) ? body.tracks : [];
    const targetLanguage = cleanStr(body.targetLanguage, 40);
    const targetArtist = cleanStr(body.targetArtist, 80);
    const favoriteArtists = cleanStrList(body.favoriteArtists, 12, 60);
    const preferredLanguages = cleanStrList(body.preferredLanguages, 8, 30);
    const recentSample = cleanStrList(body.recentSample, 10, 100);
    const requireRelevance = Boolean(body.requireRelevance);

    const tracks = rawTracks
      .slice(0, 45)
      .map((entry) => {
        const obj = entry && typeof entry === 'object' ? (entry as Record<string, unknown>) : {};
        const id = cleanStr(obj.id, 120);
        const name = cleanStr(obj.name, 140);
        const artist = cleanStr(obj.artist, 140);
        const album = cleanStr(obj.albumName, 120);
        const rawLanguage = cleanStr(obj.language, 40);
        if (!id || !name || !artist) return null;
        return { id, name, artist, album, rawLanguage };
      })
      .filter((t): t is NonNullable<typeof t> => Boolean(t));

    if (!tracks.length) {
      res.json({ ok: true, results: [], model: AI_MODEL, cachedCount: 0 });
      return;
    }

    const now = Date.now();
    const cachedMap = new Map<string, CachedTrackMeta>();
    const uncached: typeof tracks = [];

    for (const track of tracks) {
      const key = normalizeMetaKey(track.name, track.artist);
      const hit = aiTrackMetaCache.get(key);
      if (!requireRelevance && hit && now - hit.updatedAt < AI_META_TTL_MS) {
        cachedMap.set(track.id, hit);
      } else {
        uncached.push(track);
      }
    }

    const freshResults = new Map<
      string,
      { language: string; isJunk: boolean; artistMatch?: boolean; relevance?: number }
    >();

    const buildFallbackResponse = (fallbackReason?: string) => {
      const results = tracks.map((t) => {
        const deterministicJunk = isJunkTrack({
          id: t.id,
          name: t.name,
          artist: t.artist,
          albumName: t.album,
        });
        const fresh = freshResults.get(t.id);
        if (fresh) {
          return { id: t.id, ...fresh, isJunk: fresh.isJunk || deterministicJunk };
        }
        const cached = cachedMap.get(t.id);
        if (cached) {
          return { id: t.id, language: cached.language, isJunk: cached.isJunk || deterministicJunk };
        }
        return {
          id: t.id,
          language: normalizeAiLang(t.rawLanguage),
          isJunk: deterministicJunk,
        };
      });
      res.setHeader('Cache-Control', 'no-store');
      res.json({
        ok: true,
        model: AI_MODEL,
        cachedCount: cachedMap.size,
        fallback: Boolean(fallbackReason),
        results,
      });
    };

    try {
      if (uncached.length > 0 && now >= aiFilterCooldownUntil && getGeminiApiKey()) {
        const ai = getGeminiClient();
        const promptLines = [
          targetLanguage ? `Target language filter: ${targetLanguage}` : '',
          targetArtist
            ? `Target ARTIST entity: "${targetArtist}" (artistMatch is TRUE ONLY if the track is actually performed/credited by this artist, NEVER if another artist merely named a song "${targetArtist}").`
            : '',
          preferredLanguages.length ? `Listener preferred languages: ${preferredLanguages.join(', ')}` : '',
          favoriteArtists.length ? `Listener favorite artists: ${favoriteArtists.join(', ')}` : '',
          recentSample.length ? `Listener recent songs: ${recentSample.join(' | ')}` : '',
          '',
          'Classify every track below accurately using your music knowledge (override wrong catalog language tags — e.g. romanized Hindi songs wrongly tagged English MUST be labeled Hindi; real English songs tagged Other MUST be labeled English).',
          'Set isJunk=true for spam, rips, karaoke, tributes, generic echo/filler titles (like "Indie Pop Song", "English Summer", "English Demo", DJ mixes, non-music).',
          'Tracks (index | title | artist | album | currentTag):',
          ...uncached.map(
            (t, idx) =>
              `${idx} | ${t.name.replace(/\|/g, '/')} | ${t.artist.replace(/\|/g, '/')} | ${(t.album || 'Single').replace(/\|/g, '/')} | ${t.rawLanguage || 'Other'}`
          ),
        ].filter(Boolean);

        const interaction = await ai.interactions.create({
          model: AI_MODEL,
          system_instruction:
            'You are MusicKK AI Catalog Verifier. Classify each track index accurately by its real sung/spoken language, whether it is junk/filler/spam, whether it genuinely belongs to targetArtist (if provided), and a 0-100 relevance score to the listener taste/filters. Be strict and truthful. Return every index exactly once.',
          input: promptLines.join('\n'),
          store: false,
          generation_config: { thinking_level: 'minimal' },
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                items: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      idx: { type: 'integer', description: 'Zero-based track index from input.' },
                      language: {
                        type: 'string',
                        description:
                          'Canonical sung language: Hindi, English, Punjabi, Japanese, Korean, Tamil, Telugu, Malayalam, Kannada, Bengali, Marathi, Gujarati, Haryanvi, Bhojpuri, Urdu, Spanish, French, Italian, Chinese, Arabic, Portuguese, German, Turkish, Thai, Indonesian, or Other.',
                      },
                      isJunk: {
                        type: 'boolean',
                        description: 'True for filler/spam/karaoke/rip/medley/tribute/unrelated echo uploads.',
                      },
                      artistMatch: {
                        type: 'boolean',
                        description: 'When targetArtist is given, true ONLY if performed by targetArtist.',
                      },
                      relevance: {
                        type: 'integer',
                        description: '0 to 100 taste & filter relevance score.',
                      },
                    },
                    required: ['idx', 'language', 'isJunk'],
                  },
                },
              },
              required: ['items'],
            },
          },
        });

        const text = interaction.output_text?.trim();
        if (text) {
          const parsed = JSON.parse(text) as {
            items?: Array<{
              idx?: number;
              language?: string;
              isJunk?: boolean;
              artistMatch?: boolean;
              relevance?: number;
            }>;
          };

          for (const item of parsed.items || []) {
            const i = Number(item.idx);
            if (!Number.isInteger(i) || i < 0 || i >= uncached.length) continue;
            const track = uncached[i];
            const language = normalizeAiLang(item.language);
            const isJunk = Boolean(item.isJunk);
            freshResults.set(track.id, {
              language,
              isJunk,
              artistMatch: typeof item.artistMatch === 'boolean' ? item.artistMatch : undefined,
              relevance:
                typeof item.relevance === 'number' && Number.isFinite(item.relevance)
                  ? Math.max(0, Math.min(100, Math.round(item.relevance)))
                  : undefined,
            });
            setCachedMeta(normalizeMetaKey(track.name, track.artist), {
              language,
              isJunk,
              updatedAt: now,
            });
          }
        }
      }

      buildFallbackResponse(now < aiFilterCooldownUntil ? 'cooldown' : undefined);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err || '');
      if (/RESOURCE_EXHAUSTED|quota|429/i.test(msg)) {
        aiFilterCooldownUntil = Date.now() + 60_000;
        buildFallbackResponse('quota');
        return;
      }
      handleAiError(res, err);
    }
  });
}
