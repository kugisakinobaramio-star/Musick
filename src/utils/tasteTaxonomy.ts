import type { MusicLanguage, MusicRegion, Track } from '../types/music';
import {
  isInstrumentalOrLowValueTrack,
  isPlausibleSongDuration,
  hasFullAudioStream,
  normalizeDiscoverLanguage,
} from './playerEngine';

// ---------------------------------------------------------------------------
// 1. Separate, Clean Taxonomies: Genres vs Moods vs Languages
// ---------------------------------------------------------------------------

export type GenreId =
  | 'Bollywood'
  | 'Pop'
  | 'Indie'
  | 'R&B & Soul'
  | 'Hip-Hop'
  | 'Rock'
  | 'J-Pop'
  | 'K-Pop'
  | 'Electronic'
  | 'Acoustic'
  | 'Folk'
  | 'Dance';

export type MoodId =
  | 'Romantic'
  | 'Late Night'
  | 'Chill'
  | 'Focus'
  | 'Energy'
  | 'Feel Good'
  | 'Heartbreak'
  | 'Road Trip';

export interface GenreDefinition {
  id: GenreId;
  label: string;
  description: string;
  matchGenreRe: RegExp;
  matchMoodRe?: RegExp;
  /** Verified, clean artist/catalog search queries (never bare generic buzzwords). */
  seedQueries: string[];
  accentDot: string;
}

export interface MoodDefinition {
  id: MoodId;
  label: string;
  description: string;
  matchTagRe: RegExp;
  matchGenreRe?: RegExp;
  bpmRange?: [number, number];
  energyRange?: [number, number];
  /** Clean artist-anchored queries for when no genre/artist history exists yet. */
  seedQueries: string[];
}

export interface LanguageGroup {
  id: 'primary' | 'indian' | 'international';
  label: string;
  languages: MusicLanguage[];
}

export const MUSIC_GENRES: readonly GenreDefinition[] = [
  {
    id: 'Bollywood',
    label: 'Bollywood',
    description: 'Hindi film soundtracks & melodies',
    matchGenreRe: /bollywood|filmi|hindi\s+(?:romantic|pop|soul|acoustic|film)/i,
    matchMoodRe: /bollywood/i,
    seedQueries: ['Arijit Singh Pritam', 'Shreya Ghoshal', 'Sachin-Jigar'],
    accentDot: '#f97316',
  },
  {
    id: 'Pop',
    label: 'Pop',
    description: 'Modern chart hits & hooks',
    matchGenreRe: /\bpop\b|electropop|synth.?pop|disco.?pop|dark.?pop/i,
    seedQueries: ['Dua Lipa', 'The Weeknd', 'Taylor Swift'],
    accentDot: '#a855f7',
  },
  {
    id: 'Indie',
    label: 'Indie',
    description: 'Alternative & bedroom artists',
    matchGenreRe: /\bindie\b|alternative|dream.?pop|shoegaze/i,
    matchMoodRe: /\bindie\b|alternative/i,
    seedQueries: ['Anuv Jain', 'Glass Animals', 'Prateek Kuhad'],
    accentDot: '#14b8a6',
  },
  {
    id: 'R&B & Soul',
    label: 'R&B & Soul',
    description: 'Warm vocals & smooth grooves',
    matchGenreRe: /\br\s*&?\s*b\b|\bsoul\b|neo.?soul/i,
    matchMoodRe: /\br\s*&?\s*b\b|\bsoul\b/i,
    seedQueries: ['Frank Ocean', 'SZA', 'Daniel Caesar'],
    accentDot: '#8b5cf6',
  },
  {
    id: 'Hip-Hop',
    label: 'Hip-Hop',
    description: 'Rap, trap & rhythmic beats',
    matchGenreRe: /hip.?hop|\brap\b|\btrap\b|desi\s+hip/i,
    matchMoodRe: /hip.?hop|\brap\b/i,
    seedQueries: ['Kendrick Lamar', 'Seedhe Maut', 'AP Dhillon'],
    accentDot: '#eab308',
  },
  {
    id: 'Rock',
    label: 'Rock',
    description: 'Guitars, soft rock & anthems',
    matchGenreRe: /\brock\b|alt.?rock|soft.?rock|grunge|punk/i,
    matchMoodRe: /\brock\b/i,
    seedQueries: ['Arctic Monkeys', 'Coldplay', 'Official HIGE DANdism'],
    accentDot: '#ef4444',
  },
  {
    id: 'J-Pop',
    label: 'J-Pop',
    description: 'Japanese pop & anime themes',
    matchGenreRe: /j[\s-]?pop|anime|city.?pop|j[\s-]?rock/i,
    matchMoodRe: /anime|j[\s-]?pop/i,
    seedQueries: ['YOASOBI', 'Kenshi Yonezu', 'Fujii Kaze'],
    accentDot: '#ec4899',
  },
  {
    id: 'K-Pop',
    label: 'K-Pop',
    description: 'Korean pop & vocal groups',
    matchGenreRe: /k[\s-]?pop|korean\s+pop/i,
    matchMoodRe: /k[\s-]?pop/i,
    seedQueries: ['NewJeans', 'BTS', 'Jungkook'],
    accentDot: '#06b6d4',
  },
  {
    id: 'Electronic',
    label: 'Electronic',
    description: 'Synthwave, house & electro',
    matchGenreRe: /electronic|synthwave|electro|house|\bedm\b|techno/i,
    matchMoodRe: /electronic|synthwave/i,
    seedQueries: ['Kavinsky', 'Daft Punk', 'Fred again'],
    accentDot: '#3b82f6',
  },
  {
    id: 'Acoustic',
    label: 'Acoustic',
    description: 'Stripped vocals & live strings',
    matchGenreRe: /acoustic|unplugged|singer.?songwriter/i,
    matchMoodRe: /acoustic|unplugged/i,
    seedQueries: ['Ed Sheeran', 'Prateek Kuhad', 'O Maahi Arijit Singh'],
    accentDot: '#10b981',
  },
  {
    id: 'Folk',
    label: 'Folk',
    description: 'Regional roots & storytelling',
    matchGenreRe: /\bfolk\b|sufi|ghazal|coke\s+studio/i,
    matchMoodRe: /\bfolk\b|sufi/i,
    seedQueries: ['Ali Sethi Pasoori', 'Kailash Kher', 'Amit Trivedi'],
    accentDot: '#d97706',
  },
  {
    id: 'Dance',
    label: 'Dance',
    description: 'Disco, club & upbeat rhythms',
    matchGenreRe: /\bdance\b|disco|nu.?disco|funk/i,
    matchMoodRe: /\bdance\b|party/i,
    seedQueries: ['Dua Lipa Levitating', 'Diljit Dosanjh', 'Calvin Harris'],
    accentDot: '#f43f5e',
  },
];

export const MUSIC_MOODS: readonly MoodDefinition[] = [
  {
    id: 'Romantic',
    label: 'Romantic',
    description: 'Love songs & tender ballads',
    matchTagRe: /romantic|love|ballad|affection|heartfelt/i,
    matchGenreRe: /romantic|ballad/i,
    bpmRange: [65, 118],
    energyRange: [0.15, 0.65],
    seedQueries: ['Arijit Singh Kesariya', 'Apna Bana Le', 'Kenshi Yonezu Lemon'],
  },
  {
    id: 'Late Night',
    label: 'Late Night',
    description: 'Nocturnal, moody & atmospheric',
    matchTagRe: /late.?night|dark|nocturnal|moody|midnight|after.?hours|downtempo/i,
    matchGenreRe: /dark.?pop|synthwave|alt\s*r&b|neo.?soul|downtempo|electro/i,
    bpmRange: [70, 122],
    energyRange: [0.1, 0.68],
    seedQueries: ['The Weeknd After Hours', 'Kavinsky Nightcall', 'Frank Ocean Pink + White'],
  },
  {
    id: 'Chill',
    label: 'Chill',
    description: 'Calm, mellow & easy listening',
    matchTagRe: /chill|calm|mellow|relax|peaceful|soft|dreamy|ambient/i,
    matchGenreRe: /acoustic|neo.?soul|indie|ambient|soft.?rock/i,
    bpmRange: [60, 108],
    energyRange: [0.05, 0.56],
    seedQueries: ['Frank Ocean', 'Anuv Jain', 'Billie Eilish'],
  },
  {
    id: 'Focus',
    label: 'Focus',
    description: 'Steady rhythm, low distraction',
    matchTagRe: /focus|study|steady|minimal|flow/i,
    matchGenreRe: /synthwave|ambient|indie|acoustic|electro/i,
    bpmRange: [78, 126],
    energyRange: [0.2, 0.66],
    seedQueries: ['Glass Animals Heat Waves', 'Kavinsky Nightcall', 'Fujii Kaze'],
  },
  {
    id: 'Energy',
    label: 'Energy',
    description: 'High tempo for workouts & momentum',
    matchTagRe: /energy|energetic|workout|gym|hype|pump|power|upbeat/i,
    matchGenreRe: /dance|edm|electronic|electropop|anime\s*pop|disco|hip.?hop/i,
    bpmRange: [122, 200],
    energyRange: [0.68, 1.0],
    seedQueries: ['YOASOBI Idol', 'The Weeknd Blinding Lights', 'Starboy'],
  },
  {
    id: 'Feel Good',
    label: 'Feel Good',
    description: 'Bright, uplifting & joyful',
    matchTagRe: /feel.?good|happy|uplifting|bright|joy|summer|groove/i,
    matchGenreRe: /disco|dance|pop|folk\s*pop/i,
    bpmRange: [95, 145],
    energyRange: [0.55, 1.0],
    seedQueries: ['Dua Lipa Levitating', 'Chaleya', 'Diljit Dosanjh'],
  },
  {
    id: 'Heartbreak',
    label: 'Heartbreak',
    description: 'Emotional, nostalgic & reflective',
    matchTagRe: /sad|heartbreak|melanchol|nostalg|emotional|breakup|lonely/i,
    matchGenreRe: /ballad|soft.?rock|acoustic/i,
    bpmRange: [58, 102],
    energyRange: [0.05, 0.52],
    seedQueries: ['Kenshi Yonezu Lemon', 'Official HIGE DANdism Pretender', 'Arijit Singh'],
  },
  {
    id: 'Road Trip',
    label: 'Road Trip',
    description: 'Cruising anthems & sing-alongs',
    matchTagRe: /road.?trip|drive|cruis|anthem|travel|night\s+drive/i,
    matchGenreRe: /synthwave|pop|rock|indie\s*pop|disco|alt/i,
    bpmRange: [88, 175],
    energyRange: [0.45, 0.95],
    seedQueries: ['The Weeknd Blinding Lights', 'YOASOBI Yoru ni Kakeru', 'Glass Animals'],
  },
];

export const LANGUAGE_GROUPS: readonly LanguageGroup[] = [
  {
    id: 'primary',
    label: 'Popular',
    languages: ['Hindi', 'English', 'Japanese', 'Punjabi', 'Korean'],
  },
  {
    id: 'indian',
    label: 'Indian Regional',
    languages: ['Tamil', 'Telugu', 'Marathi', 'Bengali', 'Malayalam', 'Kannada', 'Gujarati', 'Haryanvi', 'Bhojpuri', 'Urdu'],
  },
  {
    id: 'international',
    label: 'International',
    languages: ['Spanish', 'French', 'Chinese', 'Arabic', 'Portuguese', 'German', 'Italian', 'Turkish', 'Thai', 'Indonesian'],
  },
];

export const ALL_CLEAN_LANGUAGES: readonly MusicLanguage[] = LANGUAGE_GROUPS.flatMap(
  (group) => group.languages
);

export const CLEAN_ARTISTS_BY_LANGUAGE: Record<string, string[]> = {
  Hindi: ['Arijit Singh', 'Shreya Ghoshal', 'Pritam', 'Anuv Jain', 'Prateek Kuhad', 'A.R. Rahman'],
  English: ['The Weeknd', 'Dua Lipa', 'Frank Ocean', 'Glass Animals', 'Billie Eilish', 'Taylor Swift'],
  Japanese: ['YOASOBI', 'Kenshi Yonezu', 'Fujii Kaze', 'Ado', 'Official HIGE DANdism', 'LiSA'],
  Punjabi: ['Diljit Dosanjh', 'AP Dhillon', 'Karan Aujla', 'Shubh'],
  Korean: ['BTS', 'NewJeans', 'IU', 'Jungkook'],
  Tamil: ['Anirudh Ravichander', 'A.R. Rahman', 'Sid Sriram'],
  Telugu: ['Sid Sriram', 'Devi Sri Prasad', 'Anirudh Ravichander'],
  Spanish: ['Bad Bunny', 'Rosalía', 'Shakira'],
  French: ['Kavinsky', 'Stromae', 'Daft Punk'],
  GLOBAL: ['The Weeknd', 'Arijit Singh', 'YOASOBI', 'Dua Lipa', 'Frank Ocean', 'Diljit Dosanjh'],
};

const GENRE_ID_SET = new Set<string>(MUSIC_GENRES.map((g) => g.id));
const MOOD_ID_SET = new Set<string>(MUSIC_MOODS.map((m) => m.id));
const GENRE_BY_ID = new Map<GenreId, GenreDefinition>(MUSIC_GENRES.map((g) => [g.id, g]));
const MOOD_BY_ID = new Map<MoodId, MoodDefinition>(MUSIC_MOODS.map((m) => [m.id, m]));

// Map legacy conflated labels to clean separated Genre + Mood IDs (zero user data loss).
const LEGACY_PREFERENCE_MAP: Record<string, { genres?: GenreId[]; moods?: MoodId[] }> = {
  'bollywood romantic': { genres: ['Bollywood'], moods: ['Romantic'] },
  'anime & j-pop': { genres: ['J-Pop'] },
  'anime': { genres: ['J-Pop'] },
  'late night dark': { moods: ['Late Night'] },
  'acoustic unplugged': { genres: ['Acoustic'] },
  'workout energy': { moods: ['Energy'] },
  'indie & r&b': { genres: ['Indie', 'R&B & Soul'] },
  'lofi': { moods: ['Chill'] },
  'lo-fi': { moods: ['Chill'] },
};

export function partitionPreferences(rawPreferences: string[] = []): {
  genres: GenreId[];
  moods: MoodId[];
} {
  const genres = new Set<GenreId>();
  const moods = new Set<MoodId>();

  for (const item of rawPreferences) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim();
    if (!trimmed) continue;

    if (GENRE_ID_SET.has(trimmed)) {
      genres.add(trimmed as GenreId);
      continue;
    }
    if (MOOD_ID_SET.has(trimmed)) {
      moods.add(trimmed as MoodId);
      continue;
    }

    const legacy = LEGACY_PREFERENCE_MAP[trimmed.toLowerCase()];
    if (legacy) {
      legacy.genres?.forEach((g) => genres.add(g));
      legacy.moods?.forEach((m) => moods.add(m));
      continue;
    }

    // Fuzzy fallback for custom user-saved labels
    const low = trimmed.toLowerCase();
    for (const g of MUSIC_GENRES) {
      if (g.label.toLowerCase() === low) genres.add(g.id);
    }
    for (const m of MUSIC_MOODS) {
      if (m.label.toLowerCase() === low) moods.add(m.id);
    }
  }

  return { genres: [...genres], moods: [...moods] };
}

export function combinePreferences(genres: GenreId[], moods: MoodId[]): string[] {
  return [...new Set([...genres, ...moods])];
}

export function sanitizeLanguageSelection(langs: Array<MusicLanguage | string> = []): MusicLanguage[] {
  const out: MusicLanguage[] = [];
  const seen = new Set<MusicLanguage>();
  for (const raw of langs) {
    const normalized = normalizeDiscoverLanguage(raw);
    if (normalized && !seen.has(normalized)) {
      seen.add(normalized);
      out.push(normalized);
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// 2. Strict Junk Detection for Discover & Recommendations
// ---------------------------------------------------------------------------

const JUNK_TITLE_PATTERNS: RegExp[] = [
  /\b(?:dj\s+mix|non[\s-]?stop|jukebox|megamix|back\s+to\s+back|mashup|medley)\b/i,
  /\b(?:audio|video)\s+jukebox\b/i,
  /\b(?:best\s+of|top\s+\d{1,3}|compilation|greatest\s+hits\s+mix|1\s*hour|loop\s+version)\b/i,
  /\b(?:full\s*(?:video|audio|mp3)?\s*song|full\s+album|lyrical\s*(?:video|song)|status\s*video)\b/i,
  /\b(?:whatsapp\s+status|caller\s*tune|ringtone|instagram\s+reels?|yt\s+shorts?)\b/i,
  /\b(?:teaser|trailer|dialogue|promo|making\s+of|behind\s+the\s+scenes|interview|podcast|reaction)\b/i,
  /\b(?:mp3[_\s-]*\d{2,3}k?|\d{2,3}\s*kbps|pagalworld|pagalnew|djpunjab|mr[\s-]?jatt|pendujatt|songs?\.pk|raagsong|wapking)\b/i,
  /\b(?:8d\s*(?:audio|music|sound|version)?|bass\s*boost(?:ed)?|slowed\s*(?:\+|&|n|and)?\s*reverb|reverb\s*slowed|sped\s*up|speed\s*up|nightcore|karaoke|off\s+vocal|type\s+beat|minus\s+one)\b/i,
  /\b(?:white\s+noise|rain\s+sound|sleep\s+music|meditation\s+music|study\s+beats)\b/i,
  /\b(?:english|hindi|punjabi|tamil|telugu|korean|japanese)\s*(?:[-–:]\s*)?(?:songs?|music|hits?|tracks?|beats?|pop\s+songs?|mix|playlist|collection|jukebox|special|summer|sommer|summers|sommers|winter|winters|spring|autumn|monsoon|demo|girl|type\s+beat|beats?)\b/i,
  /\b(?:summer|sommer|summers|sommers|winter|winters|spring|autumn|monsoon|rainy)\s*(?:[-–:]\s*)?(?:english|hindi|punjabi|tamil|telugu|korean|japanese)\b/i,
  /\b(?:indie\s*pop|pop|rock|jazz|hip[\s-]*hop|lofi|lo[\s-]*fi|ambient|r&b|rnb|edm|acoustic)\s+(?:song|track|music|girl|swing|beat|vibe|tune|type|playlist)s?\b/i,
  /^(?:r&b|rnb|indie\s*pop|hip[\s-]*hop|electronic|alternative\s*rock|afrobeats|latin\s*pop|punjabi\s*pop|j[\s-]*pop|english\s*pop|english\s*songs?|hindi\s*songs?|punjabi\s*songs?)$/i,
  /\bfull\s+song\b|__+/i,
  /\(\s*(?:lyrics?|official\s*(?:audio|video)|lyric\s*video|slowed|8d)\s*\)|\[\s*(?:lyrics?|official\s*(?:audio|video)|lyric\s*video|slowed|8d)\s*\]/i,
  /\.(?:mp3|flac|wav|m4a|aac|ogg)$/i,
  /^_+/,
];

const JUNK_ARTIST_PATTERNS: RegExp[] = [
  /^various\s+artists?$/i,
  /^unknown(?:\s+artist)?$/i,
  /\bkaraoke\b/i,
  /\bringtone\b/i,
  /\btribute\b/i,
  /\bpagalworld|pagalnew|djpunjab|mr[\s-]?jatt|pendujatt\b/i,
  /^(?:t[\s-]?series|zee\s*music(?:\s*company)?|sony\s*music(?:\s*india)?|saregama|tips\s*official|yrf)$/i,
  /[\u{1F300}-\u{1FAFF}\u2600-\u27BF]/u,
];

export function isJunkTrack(track: Partial<Track> | null | undefined): boolean {
  if (!track?.id) return true;
  const title = String(track.name || '').trim();
  const artist = String(track.artist || '').trim();
  if (!title || !artist) return true;

  // Excessive raw slug / credit-dump titles (e.g. >95 chars with multiple delimiters or actor cast dumps)
  if (title.length > 95 && (title.includes('|') || title.includes('_') || (title.match(/,/g) || []).length >= 2)) {
    return true;
  }

  // Raw leading underscores indicate scraped/ripped filenames
  if (/^_+/.test(title)) return true;

  // Replace underscores and hyphens with spaces so \b detects tokens like "_pagalworld_320kbps"
  const titleNormalized = title.replace(/[_-]+/g, ' ');
  const artistNormalized = artist.replace(/[_-]+/g, ' ');

  for (const pat of JUNK_TITLE_PATTERNS) {
    if (pat.test(title) || pat.test(titleNormalized)) return true;
  }
  for (const pat of JUNK_ARTIST_PATTERNS) {
    if (pat.test(artist) || pat.test(artistNormalized)) return true;
  }

  // Filter tracks with DJ prefixes on artist unless clearly not a random mix
  if (/^dj\s+/i.test(artistNormalized) && /\b(mix|remix|rmx|club|bass|drop|20\d{2})\b/i.test(titleNormalized)) {
    return true;
  }

  if (isInstrumentalOrLowValueTrack(track as Track)) {
    return true;
  }

  return false;
}

export function isCleanDiscoverTrack(
  track: Track,
  options: { requireFullStream?: boolean } = {}
): boolean {
  const { requireFullStream = true } = options;
  if (isJunkTrack(track)) return false;
  if (track.metadataOnly || track.sourceAvailability === 'metadata' || track.sourceAvailability === 'preview') {
    return false;
  }
  if (!isPlausibleSongDuration(track.duration)) return false;
  if (requireFullStream && !hasFullAudioStream(track)) return false;
  return true;
}

/**
 * Discovery eligibility that allows full-stream tracks AND preview-stream tracks
 * (e.g. Deezer / Apple Music English/Japanese/Korean tracks whose full stream
 * is dynamically resolved on playback), while still blocking junk, karaoke,
 * implausible durations, and metadata-only placeholders.
 */
export function isDiscoverPlayableTrack(
  track: Track,
  options: { strictJunkFilter?: boolean } = {}
): boolean {
  const { strictJunkFilter = true } = options;
  if (!track?.id) return false;
  if (strictJunkFilter && isJunkTrack(track)) return false;
  if (!strictJunkFilter && isInstrumentalOrLowValueTrack(track)) return false;
  if (track.metadataOnly || track.sourceAvailability === 'metadata') return false;
  if (!isPlausibleSongDuration(track.duration)) return false;
  return hasFullAudioStream(track) || Boolean(track.previewUrl);
}

// ---------------------------------------------------------------------------
// 3. Strict Genre, Mood, Language Matching (Metadata First — Never Title Words)
// ---------------------------------------------------------------------------

export function trackMatchesGenre(track: Track, genreId: GenreId): boolean {
  const def = GENRE_BY_ID.get(genreId);
  if (!def) return false;
  const genre = String(track.genre || '').toLowerCase();
  const tags = (track.moods || []).map((t) => String(t).toLowerCase());
  const synth = track.synthMood;

  if (genre && def.matchGenreRe.test(genre)) return true;
  if (def.matchMoodRe && tags.some((tag) => def.matchMoodRe!.test(tag))) return true;

  // Careful structural fallbacks only from non-title metadata
  if (genreId === 'J-Pop' && synth === 'jpop') return true;
  if (genreId === 'Bollywood' && synth === 'hindi' && normalizeDiscoverLanguage(track.language) === 'Hindi' && /bollywood|film|romantic/.test(genre)) {
    return true;
  }
  if (genreId === 'Electronic' && synth === 'synthwave') return true;
  if (genreId === 'Pop' && synth === 'pop' && /\bpop\b/.test(genre)) return true;

  return false;
}

export function trackMatchesMood(track: Track, moodId: MoodId): boolean {
  const def = MOOD_BY_ID.get(moodId);
  if (!def) return false;
  const genre = String(track.genre || '').toLowerCase();
  const tags = (track.moods || []).map((t) => String(t).toLowerCase());
  const bpm = typeof track.bpm === 'number' && Number.isFinite(track.bpm) && track.bpm > 0 ? track.bpm : null;
  const energy = typeof track.energy === 'number' && Number.isFinite(track.energy) ? track.energy : null;

  if (tags.some((tag) => def.matchTagRe.test(tag))) return true;
  if (def.matchGenreRe && genre && def.matchGenreRe.test(genre)) return true;

  // Use BPM + energy together when both are supplied by the catalog
  if (def.bpmRange && def.energyRange && bpm !== null && energy !== null) {
    if (
      bpm >= def.bpmRange[0] &&
      bpm <= def.bpmRange[1] &&
      energy >= def.energyRange[0] &&
      energy <= def.energyRange[1]
    ) {
      return true;
    }
  }

  // Respect explicit synthMood hints only on catalog tracks lacking richer tags
  if (moodId === 'Late Night' && (track.synthMood === 'ambient' || track.synthMood === 'lofi' || track.synthMood === 'synthwave')) {
    return true;
  }
  if (moodId === 'Chill' && (track.synthMood === 'lofi' || track.synthMood === 'ambient')) {
    return true;
  }
  if (moodId === 'Energy' && track.synthMood === 'energetic') {
    return true;
  }

  return false;
}

export function trackMatchesLanguage(track: Track, target: MusicLanguage | 'All'): boolean {
  if (target === 'All') return true;
  const normalizedTarget = normalizeDiscoverLanguage(target) || target;
  const normalizedTrack = normalizeDiscoverLanguage(track.language);
  return normalizedTrack === normalizedTarget;
}

export interface DiscoverFilterOptions {
  language?: MusicLanguage | 'All';
  genre?: GenreId | 'All';
  mood?: MoodId | 'All';
  hiddenTrackIds?: Set<string> | string[];
  strictJunkFilter?: boolean;
  requireFullStream?: boolean;
}

export function filterDiscoverTracks(
  tracks: Track[],
  options: DiscoverFilterOptions = {}
): Track[] {
  const {
    language = 'All',
    genre = 'All',
    mood = 'All',
    hiddenTrackIds,
    strictJunkFilter = true,
    requireFullStream = true,
  } = options;

  const hidden = hiddenTrackIds instanceof Set
    ? hiddenTrackIds
    : new Set(Array.isArray(hiddenTrackIds) ? hiddenTrackIds : []);

  return tracks.filter((track) => {
    if (!track?.id || hidden.has(track.id)) return false;
    if (strictJunkFilter && isJunkTrack(track)) return false;
    if (requireFullStream && !hasFullAudioStream(track)) return false;
    if (language !== 'All' && !trackMatchesLanguage(track, language)) return false;
    if (genre !== 'All' && !trackMatchesGenre(track, genre)) return false;
    if (mood !== 'All' && !trackMatchesMood(track, mood)) return false;
    return true;
  });
}

// ---------------------------------------------------------------------------
// 4. Clean Discovery Query Builder (Zero Raw Mood/Language Spam Searches!)
// ---------------------------------------------------------------------------

export interface CleanQueryBuilderInput {
  region: MusicRegion;
  preferredLanguages?: MusicLanguage[];
  favoriteArtists?: string[];
  preferredGenres?: GenreId[];
  preferredMoods?: MoodId[];
  artistAffinity?: Record<string, number>;
  maxQueries?: number;
}

/**
 * Generates specific, high-signal artist/catalog queries instead of dumping
 * bare words like "Hindi" or "Late Night Dark" into provider search endpoints
 * (which causes DJ mixes, spam rips, and unrelated compilation junk).
 */
export function buildCleanDiscoveryQueries({
  region,
  preferredLanguages = [],
  favoriteArtists = [],
  preferredGenres = [],
  preferredMoods = [],
  artistAffinity = {},
  maxQueries = 8,
}: CleanQueryBuilderInput): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  const add = (raw?: string) => {
    const clean = String(raw || '').trim();
    if (!clean || clean.length < 2) return;
    const key = clean.toLowerCase();
    // Never allow bare language names or generic spammy labels as raw search terms
    if (seen.has(key)) return;
    if (ALL_CLEAN_LANGUAGES.some((lang) => lang.toLowerCase() === key)) return;
    seen.add(key);
    out.push(clean);
  };

  // 1. User's explicit favorite artists (highest signal)
  for (const artist of favoriteArtists.slice(0, 3)) {
    add(artist);
  }

  // 2. Top listened artists from real playback history
  const topHistoryArtists = Object.entries(artistAffinity)
    .filter(([, weight]) => Number.isFinite(weight) && weight > 0)
    .sort((a, b) => b[1] - a[1])
    .map(([name]) => name)
    .slice(0, 3);
  for (const artist of topHistoryArtists) {
    add(artist);
  }

  // 3. Verified artists matching preferred genres
  for (const genreId of preferredGenres.slice(0, 3)) {
    const def = GENRE_BY_ID.get(genreId);
    if (def?.seedQueries[0]) add(def.seedQueries[0]);
  }

  // 4. Verified artists matching preferred languages (never raw language word!)
  const cleanLangs = sanitizeLanguageSelection(preferredLanguages);
  for (const lang of cleanLangs.slice(0, 2)) {
    const curated = CLEAN_ARTISTS_BY_LANGUAGE[lang];
    if (curated?.[0]) add(curated[0]);
    if (curated?.[1] && out.length < maxQueries - 1) add(curated[1]);
  }

  // 5. Curated mood anchor songs/artists (never raw mood words!)
  for (const moodId of preferredMoods.slice(0, 2)) {
    const def = MOOD_BY_ID.get(moodId);
    if (def?.seedQueries[0]) add(def.seedQueries[0]);
  }

  // 6. Regional clean anchor fallback when user hasn't picked anything yet
  if (out.length < 3) {
    const regionalKey = region === 'IN' ? 'Hindi' : region === 'JP' ? 'Japanese' : region === 'US' || region === 'GB' ? 'English' : 'GLOBAL';
    for (const artist of CLEAN_ARTISTS_BY_LANGUAGE[regionalKey] || CLEAN_ARTISTS_BY_LANGUAGE.GLOBAL) {
      add(artist);
      if (out.length >= Math.min(maxQueries, 4)) break;
    }
  }

  return out.slice(0, maxQueries);
}

/** Build the ordered language bar putting user preferences first, deduplicated. */
export function buildOrderedLanguageFilter(preferredLanguages: MusicLanguage[] = []): MusicLanguage[] {
  const normalizedPref = sanitizeLanguageSelection(preferredLanguages);
  const defaults: MusicLanguage[] = ['Hindi', 'English', 'Japanese', 'Punjabi', 'Korean', 'Tamil', 'Telugu', 'Spanish', 'French'];
  return [...new Set([...normalizedPref, ...defaults])];
}

/**
 * Spread out tracks that share the same album cover image or primary artist
 * so shelves look visually varied instead of stacking duplicate covers together.
 */
export function diversifyDiscoverTracks(tracks: Track[], maxPerCover = 1): Track[] {
  if (tracks.length <= 2) return tracks;
  const remaining = [...tracks];
  const result: Track[] = [];
  const coverCounts = new Map<string, number>();

  const getPrimaryArtist = (artist?: string) =>
    String(artist || '')
      .split(/[,&]|feat\.?|ft\.?/i)[0]
      .trim()
      .toLowerCase();

  const getCoverKey = (img?: string) => {
    const clean = String(img || '').trim().toLowerCase();
    return clean ? clean.split('?')[0] : '';
  };

  while (remaining.length > 0) {
    const prev = result[result.length - 1];
    const prevArtist = prev ? getPrimaryArtist(prev.artist) : '';
    const prevCover = prev ? getCoverKey(prev.image) : '';

    // 1st preference: unseen cover (below maxPerCover) AND different artist from previous
    let pickIdx = remaining.findIndex((cand) => {
      const ck = getCoverKey(cand.image);
      const ak = getPrimaryArtist(cand.artist);
      const coverOk = !ck || (coverCounts.get(ck) || 0) < maxPerCover;
      return coverOk && (!ak || ak !== prevArtist) && (!ck || ck !== prevCover);
    });

    // 2nd preference: different cover & different artist from immediate predecessor
    if (pickIdx === -1) {
      pickIdx = remaining.findIndex((cand) => {
        const ck = getCoverKey(cand.image);
        const ak = getPrimaryArtist(cand.artist);
        return (!ck || ck !== prevCover) && (!ak || ak !== prevArtist);
      });
    }

    // 3rd preference: different cover from immediate predecessor
    if (pickIdx === -1) {
      pickIdx = remaining.findIndex((cand) => {
        const ck = getCoverKey(cand.image);
        return !ck || ck !== prevCover;
      });
    }

    if (pickIdx === -1) pickIdx = 0;
    const [picked] = remaining.splice(pickIdx, 1);
    const ck = getCoverKey(picked.image);
    if (ck) coverCounts.set(ck, (coverCounts.get(ck) || 0) + 1);
    result.push(picked);
  }

  return result;
}
