import type { Track } from '../types/music';

const NOISE_TAG_RE =
  /\b(?:\d{2,3}\s*kbps|\d{2,3}k|flac|mp3|wav|m4a|aac|ogg|opus|web[\s-]?dl|webrip|hq|hd|uhd|4k|1080p|720p|320|128|192|256|lossless|mastered|pagalworld|pagalnew|mr[\s-]?jatt|djpunjab|songs?\.pk|dj\s*youngster|downloadming|wapking|jiosaavn|pendujatt|raagsong|masstamilan|naasongs|starmusiq|ringtone|full\s*audio|full\s*song|full\s*video|official\s*(?:music\s*)?(?:video|audio|lyric(?:al|s)?\s*video|visualizer|track)|lyric(?:al|s)?\s*video|video\s*song|audio\s*song|music\s*video|status\s*video|coke\s*studio(?:\s+[a-z0-9]+)*|mtv\s*unplugged(?:\s+[a-z0-9]+)*|tiny\s*desk(?:\s+concert)?|colors\s*show|[a-z0-9-]{3,}\.(?:com|in|net|org|fm|co|is|info|pk|me|cc|xyz|club|live|pro|site|online))\b/i;

const MEANINGFUL_PAREN_RE =
  /\b(?:acoustic|unplugged|live|slowed|reverb|lofi|lo-fi|instrumental|remix|reprise|duet|version|ver\.?|edit|extended|radio\s*edit|mashup|cover|sped\s*up|nightcore|remaster(?:ed)?|feat\.?|ft\.?)\b/i;

const TRAILING_NOISE_DASH_RE =
  /\s*[-–—|]+\s*(?:(?:from|feat\.?|ft\.?)\s+["'“”]?[^-–—|]+|(?:\d{2,3}\s*kbps|\d{2,3}k|mp3|flac|hq|hd|full\s*(?:song|audio|video)|official\s*(?:music\s*)?(?:video|audio|lyric(?:al)?)|lyric(?:s|al)?(?:\s*video)?|audio|video|pagalworld|pagalnew|mrjatt|djpunjab|jiosaavn|coke\s*studio(?:\s+\w+)*|mtv\s*unplugged(?:\s+\w+)*|tiny\s*desk|colors\s*show|t[\s-]?series|sony\s*music(?:\s*india)?|zee\s*music(?:\s*company)?|saregama|yrf|tips\s*official|speed\s*records|universal\s*music|warner\s*music|columbia\s*records|vevo).*|[^-–—|]{1,32}\s+(?:audio|records|studios?|entertainment|productions|label|music\s+india|music\s+company))$/i;

const LABEL_SEGMENT_RE =
  /^(?:t[\s-]?series|sony\s*music(?:\s*india)?|zee\s*music(?:\s*company)?|saregama|yrf|tips(?:\s*official)?|speed\s*records|ishtar(?:\s+\w+)?|punjabi\s*songs?|hindi\s*songs?|bollywood\s*songs?|universal\s*music|warner\s*music|columbia\s*records|vevo|pagalworld|pagalnew|mr[\s-]?jatt|djpunjab|pendujatt|raagsong|songspk|coke\s*studio(?:\s+[a-z0-9]+)*|mtv\s*unplugged(?:\s+[a-z0-9]+)*|tiny\s*desk(?:\s+concert)?|colors\s*show|official\s*(?:video|audio|lyric(?:s|al)?(?:\s*video)?)|full\s*(?:song|audio|video)|lyric(?:s|al)?(?:\s*video)?|mp3|flac|\d{2,3}\s*kbps|\d{2,3}k|hq|hd|audio|video|music\s*video|[\w\s'.&]{1,28}\s+(?:audio|records|studios?|entertainment|productions))$/i;

const KNOWN_ARTIST_CREDITS = new Set([
  'arijit singh',
  'diljit dosanjh',
  'shreya ghoshal',
  'sunidhi chauhan',
  'salim sulaiman',
  'shraddha pandit',
  'sonu nigam',
  'neha kakkar',
  'badshah',
  'anuv jain',
  'atif aslam',
  'ap dhillon',
  'shubh',
  'karan aujla',
  'sidhu moose wala',
  'pritam',
  'vishal shekhar',
  'sachin jigar',
  'sachin-jigar',
  'a r rahman',
  'a.r. rahman',
  'ar rahman',
  'tanishk bagchi',
  'jubin nautiyal',
  'darshan raval',
  'b praak',
  'mohit chauhan',
  'amitabh bhattacharya',
  'javed ali',
  'mika singh',
  'saad lamjarred',
  'jennifer winget',
  'anshul garg',
  'gurmoh',
  'intense',
  'chani nattan',
  'rahat fateh ali khan',
  'kailash kher',
  'udit narayan',
  'alka yagnik',
  'kumar sanu',
  'shilpa rao',
  'ali sethi',
  'shae gill',
  'aditya rikhari',
  'irshad kamil',
]);

const KEEP_UPPER_WORDS = new Set([
  'DJ', 'MC', 'OST', 'TV', 'VIP', 'BTS', 'EP', 'LP', 'II', 'III', 'IV', 'VI', 'VII', 'VIII',
  'POV', 'USA', 'UK', 'NYC', 'LA', 'EDM', 'R&B', 'IDGAF', 'OMG', 'XO', 'OK', 'HQ', 'HD',
]);

const LEADING_CAPS_VERSION_RE = /^([A-Z][A-Z\s'.&]{2,32}?)\s+VERSION\s+(.+)$/;
const LEADING_CAPS_PREFIX_RE = /^([A-Z][A-Z'.&]{2,}(?:\s+[A-Z][A-Z'.&]{1,20}){1,3})\s+(?=[A-Z][a-z])/;
const TRUNCATED_CAST_DUMP_RE = /\s+[A-Z][a-z]{2,}(?:\s+[A-Z][a-z]{2,}){0,2}\s+[A-Z][a-z]+\s+[A-Z](?:[a-z]|\.)?\s*,\s*[A-Z][a-z]+.*$/;
const SHORT_CAST_LIST_RE = /\s+[A-Z][a-z]+\s+[A-Z](?:[a-z]|\.)?\s*,\s*[A-Z][a-z]+.*$/;
const TRAILING_LABEL_WORDS_RE =
  /^(.*?\S+(?:\s+\S+){1,})\s+(?:[A-Z][a-zA-Z0-9'&.-]{2,}\s+){1,2}(?:Audio|Records|Studios?|Entertainment|Productions|Channel|Visualizer)$/;
const TRAILING_CHANNEL_WORDS_RE =
  /^(.*?\S+(?:\s+\S+){1,})\s+(?:Full\s+Audio|Official\s+Audio|Official\s+Video|Lyric(?:al|s)?\s+Video|Studio\s+Audio|Music\s+Video)$/i;
const TRAILING_SLUG_CODEC_RE =
  /(?:\s+(?:(?:19|20)\d{2}\s+)?(?:mp3|flac|wav|m4a|aac|ogg|opus|webrip|web[\s-]?dl|hq|hd|uhd|4k|1080p|720p|lossless)(?:\s+\d{2,8})*|\s+\d{2,3}\s*kbps|\s+\d{2,3}k)+\s*$/i;
const COLLAB_DUMP_TAIL_RE =
  /^(.+?)\s+[A-Za-z][A-Za-z.]+\s+[A-Za-z][A-Za-z.]+\s+(?:x|feat\.?|ft\.?|vs\.?)\s+[A-Za-z].*$/i;

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/%5B/gi, '[')
    .replace(/%5D/gi, ']')
    .replace(/%20/gi, ' ')
    .replace(/%26/gi, '&')
    .replace(/%28/gi, '(')
    .replace(/%29/gi, ')');
}

function collapseSpaces(input: string): string {
  return input
    .replace(/\s+/g, ' ')
    .replace(/\s+([,.:;!?])/g, '$1')
    .replace(/^[\s\-–—_|•·:]+|[\s\-–—_|•·:]+$/g, '')
    .trim();
}

function escapeRegExp(input: string): string {
  return input.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function toTitleCase(input: string): string {
  return input
    .split(/\s+/)
    .map((word) => {
      const upper = word.toUpperCase();
      if (KEEP_UPPER_WORDS.has(upper)) return upper;
      if (word.length <= 1) return upper;
      return word[0].toUpperCase() + word.slice(1).toLowerCase();
    })
    .join(' ');
}

function softenAllCaps(input: string): string {
  const trimmed = input.trim();
  if (!/\s+/.test(trimmed)) return input;
  const letters = trimmed.replace(/[^A-Za-z]/g, '');
  if (letters.length < 6) return input;
  const upperCount = (letters.match(/[A-Z]/g) || []).length;
  if (upperCount / letters.length > 0.85) {
    return toTitleCase(trimmed);
  }
  return input;
}

function splitArtistTokens(rawArtist?: string | null): string[] {
  if (!rawArtist) return [];
  return decodeHtmlEntities(String(rawArtist))
    .replace(/_+/g, ' ')
    .split(/\s*(?:,|;|&|\bx\b|\bfeat\.?\b|\bft\.?\b)\s*/i)
    .map((part) => collapseSpaces(part))
    .filter((part) => part.length >= 3 && !LABEL_SEGMENT_RE.test(part));
}

function shouldDropBracketed(inner: string, seen: Set<string>): boolean {
  const cleaned = collapseSpaces(inner);
  if (!cleaned) return true;

  const key = cleaned.toLowerCase();
  if (seen.has(key)) return true;

  if (/^from\s+["'“”]?/i.test(cleaned)) return true;
  if (/^released\s+(?:through|by|via|on)\s+/i.test(cleaned)) return true;
  if (NOISE_TAG_RE.test(cleaned) && !MEANINGFUL_PAREN_RE.test(cleaned)) return true;
  if (/^\d{1,4}$/.test(cleaned)) return true;
  if (cleaned.length > 36 && !MEANINGFUL_PAREN_RE.test(cleaned)) return true;

  seen.add(key);
  return false;
}

function isCreditOrPromoSegment(
  seg: string,
  artistTokens: string[],
  cleanAlbum: string
): boolean {
  const trimmed = collapseSpaces(seg);
  if (!trimmed) return true;
  const lower = trimmed.toLowerCase();

  if (LABEL_SEGMENT_RE.test(trimmed)) return true;
  if (NOISE_TAG_RE.test(trimmed) && !MEANINGFUL_PAREN_RE.test(trimmed)) return true;
  if (KNOWN_ARTIST_CREDITS.has(lower)) return true;

  if (cleanAlbum && lower === cleanAlbum.toLowerCase()) return true;
  if (cleanAlbum && cleanAlbum.length >= 4 && lower.includes(cleanAlbum.toLowerCase()) && trimmed.includes(',')) {
    return true;
  }

  const hasCollabJoiner =
    trimmed.includes(',') || trimmed.includes('&') || /\s+(?:x|и|feat\.?|ft\.?)\s+/i.test(trimmed);

  for (const token of artistTokens) {
    const tLower = token.toLowerCase();
    if (lower === tLower) return true;
    if (tLower.length >= 2 && hasCollabJoiner) {
      const tokenRe = new RegExp(`(?:^|[\\s,&])${escapeRegExp(tLower)}(?:$|[\\s,&])`, 'i');
      if (tokenRe.test(lower)) {
        return true;
      }
    }
  }

  // Comma-separated cast/artist lists (e.g. "Diljit Dosanjh, Intense, Chani Nattan" or "Sushant Rajput, Krit")
  if (/,/.test(trimmed)) {
    const parts = trimmed.split(',').map((p) => p.trim()).filter(Boolean);
    if (parts.length >= 2 && parts.some((p) => /\s/.test(p) || p.length >= 3)) {
      return true;
    }
  }

  // Collaborations like "Mika Singh & Shreya Ghoshal", "Shreya Ghoshal x Sunidhi Chauhan", or "Shreya Ghoshal и Сукхвиндер Сингх"
  if (/\b(?:&|feat\.?|ft\.?)\b|\s+(?:&|x|и)\s+/i.test(trimmed)) {
    const tokens = trimmed.split(/\s+(?:&|x|и|feat\.?|ft\.?)\s+/i).map((p) => p.trim());
    if (tokens.length >= 2 && tokens.every((p) => p.split(/\s+/).length >= 2 || KNOWN_ARTIST_CREDITS.has(p.toLowerCase()))) {
      return true;
    }
  }

  return false;
}

/**
 * Clean a raw track title for display while NEVER mutating the underlying track record
 * used for playback URLs, IDs, or search matching.
 */
export function formatTrackTitle(
  rawTitle: string | null | undefined,
  rawArtist?: string | null,
  rawAlbum?: string | null
): string {
  if (!rawTitle) return 'Untitled Track';
  let text = decodeHtmlEntities(String(rawTitle)).trim();
  if (!text) return 'Untitled Track';

  const hasUnderscores = /_/.test(text);
  const asciiLetters = text.replace(/[^A-Za-z]/g, '');
  const wordCountRaw = text.split(/[\s_]+/).filter(Boolean).length;
  const wasAllLowerSlug =
    asciiLetters.length >= 4 &&
    asciiLetters === asciiLetters.toLowerCase() &&
    (hasUnderscores || wordCountRaw >= 4);

  // Strip file extensions if a raw filename slipped through
  text = text.replace(/\.(?:mp3|m4a|flac|wav|ogg|opus|aac|webm|mp4)$/i, '');

  // Strip leading track numbers like "01_", "02 - ", "03.", "01 "
  text = text.replace(/^\s*(?:\d{1,3}[\s._\-–—]+)+(?=[A-Za-z\u0900-\u097F\u3040-\u30FF\u4E00-\u9FFF\uAC00-\uD7AF])/, '');

  // Preserve double/triple underscores and spaced underscores (" _ ") as segment delimiters
  text = text.replace(/\s*_{2,}\s*|\s+_\s+/g, ' - ');
  text = collapseSpaces(text.replace(/_+/g, ' '));

  // Extract leading ALL-CAPS "<ARTIST> VERSION <Title>" into a clean trailing version tag
  let extractedVersionTag = '';
  const versionMatch = text.match(LEADING_CAPS_VERSION_RE);
  if (versionMatch) {
    const versionArtist = toTitleCase(versionMatch[1].trim());
    const remainder = versionMatch[2].trim();
    if (remainder.length >= 2) {
      extractedVersionTag = `${versionArtist} Version`;
      text = remainder;
    }
  }

  // Strip leading ALL-CAPS uploader/artist prefix when followed by mixed-case title
  text = text.replace(LEADING_CAPS_PREFIX_RE, '');

  // Strip duplicate leading/trailing artist credits when artist metadata is supplied
  const artistTokens = splitArtistTokens(rawArtist);
  for (const token of artistTokens) {
    const escaped = escapeRegExp(token);
    const leadingArtistRe = new RegExp(`^${escaped}\\s*(?:[-–—:|]\\s*|(?=\\S))`, 'i');
    if (leadingArtistRe.test(text)) {
      const stripped = collapseSpaces(text.replace(leadingArtistRe, ''));
      if (stripped.length >= 3) text = stripped;
    }
    const trailingArtistRe = new RegExp(`\\s+${escaped}$`, 'i');
    if (trailingArtistRe.test(text)) {
      const stripped = collapseSpaces(text.replace(trailingArtistRe, ''));
      if (stripped.length >= 3) text = stripped;
    }
  }

  // Remove website piracy domains and bitrate/slug codec tails
  text = text.replace(/\b\d{2,3}\s*kbps\b/gi, ' ');
  text = text.replace(/\b[a-z0-9-]{3,}\.(?:com|in|net|org|fm|co|is|info|pk|me|cc|xyz|club|live|pro|site|online)\b/gi, ' ');
  for (let i = 0; i < 3; i += 1) {
    const next = collapseSpaces(text.replace(TRAILING_SLUG_CODEC_RE, ''));
    if (next === text) break;
    text = next;
  }

  // Strip nested "(From ... (...))" soundtrack origin tags before standard bracket pruning
  text = text.replace(/\s*\(\s*from\s+(?:[^()]|\([^()]*\))*\)/gi, ' ');

  // Inspect & prune parenthetical / bracketed sections (2 passes handle nested parens)
  for (let pass = 0; pass < 2; pass += 1) {
    const seenParens = new Set<string>();
    const next = text.replace(/\(([^()]*)\)|\[([^\[\]]*)\]/g, (_match, p1?: string, p2?: string) => {
      const inner = p1 ?? p2 ?? '';
      if (shouldDropBracketed(inner, seenParens)) return ' ';
      const cleanedInner = collapseSpaces(
        inner.replace(/\b\d{2,3}\s*kbps\b/gi, ' ').replace(/\b(?:official|full|audio|video|hd|hq)\b/gi, ' ')
      );
      if (!cleanedInner) return ' ';
      const normKey = cleanedInner.toLowerCase();
      if (LABEL_SEGMENT_RE.test(cleanedInner)) return ' ';
      seenParens.add(normKey);
      return `(${softenAllCaps(cleanedInner)})`;
    });
    if (next === text) break;
    text = next;
  }

  // Remove empty leftover punctuation inside trailing parens like "()" or "(-)"
  text = collapseSpaces(text.replace(/\(\s*[-–—]*\s*\)|\[\s*[-–—]*\s*\]/g, ' '));

  // Unseparated slug collaboration dumps like "chhaila shreya ghoshal x sunidhi chauhan salim sulaiman..."
  const wordsCount = text.split(/\s+/).filter(Boolean).length;
  if (wordsCount >= 5) {
    const collabMatch = text.match(COLLAB_DUMP_TAIL_RE);
    if (collabMatch && collabMatch[1].trim().length >= 3) {
      text = collabMatch[1].trim();
    }
  }

  // Remove album/movie name + trailing cast promo dump when rawAlbum is provided
  const cleanAlbum = rawAlbum ? collapseSpaces(decodeHtmlEntities(String(rawAlbum)).replace(/_+/g, ' ')) : '';
  if (cleanAlbum && cleanAlbum.length >= 4) {
    const albumRe = new RegExp(`\\s+${escapeRegExp(cleanAlbum)}(?:\\s+.*)?$`, 'i');
    if (albumRe.test(text)) {
      const stripped = collapseSpaces(text.replace(albumRe, ''));
      if (stripped.length >= 3) text = stripped;
    }
  }

  // Strip truncated YouTube/uploader actor cast lists like "Kabir Singh Shahid K,Kiara A San"
  let strippedCastDump = false;
  if (TRUNCATED_CAST_DUMP_RE.test(text)) {
    const stripped = collapseSpaces(text.replace(TRUNCATED_CAST_DUMP_RE, ''));
    if (stripped.length >= 3) {
      text = stripped;
      strippedCastDump = true;
    }
  } else if (SHORT_CAST_LIST_RE.test(text)) {
    const stripped = collapseSpaces(text.replace(SHORT_CAST_LIST_RE, ''));
    if (stripped.length >= 3) {
      text = stripped;
      strippedCastDump = true;
    }
  }

  // Remove trailing noise segments separated by dash/pipe
  for (let i = 0; i < 6; i += 1) {
    const next = text.replace(TRAILING_NOISE_DASH_RE, '');
    if (next === text) break;
    text = next;
  }

  // Remove trailing bare uploader/channel/label phrases like "Eclipsa Audio" or "Full Audio"
  const channelMatch = text.match(TRAILING_CHANNEL_WORDS_RE);
  if (channelMatch && channelMatch[1].trim().length >= 3) {
    text = channelMatch[1].trim();
  }
  const labelTailMatch = text.match(TRAILING_LABEL_WORDS_RE);
  if (labelTailMatch && labelTailMatch[1].trim().length >= 3) {
    text = labelTailMatch[1].trim();
  }

  // Split remaining dash/pipe segments and drop artist/credit/label/cast segments
  const segments = text
    .split(/\s*(?:\||–|—|\s+-\s+|-\s+|\s+-)\s*/)
    .map((s) => softenAllCaps(collapseSpaces(s)))
    .filter(Boolean);

  let strippedMultiCount = 0;
  const nonCreditSegments: string[] = [];
  for (const seg of segments) {
    if (segments.length > 1 && isCreditOrPromoSegment(seg, artistTokens, cleanAlbum)) {
      strippedMultiCount += 1;
      continue;
    }
    nonCreditSegments.push(seg);
  }

  const candidateSegments = nonCreditSegments.length > 0 ? nonCreditSegments : segments;
  const keptSegments: string[] = [];
  const seenSeg = new Set<string>();
  for (const seg of candidateSegments) {
    const lower = seg.toLowerCase();
    if (seenSeg.has(lower)) continue;
    if (keptSegments.length > 0 && LABEL_SEGMENT_RE.test(seg)) {
      strippedMultiCount += 1;
      continue;
    }
    if (keptSegments.length > 0 && NOISE_TAG_RE.test(seg) && !MEANINGFUL_PAREN_RE.test(seg)) {
      strippedMultiCount += 1;
      continue;
    }
    seenSeg.add(lower);
    keptSegments.push(seg);
  }

  // If 2+ noisy/credit segments were stripped, or a cast dump / version tag indicates noisy uploader structure,
  // keep only the primary song segment so leftover movie tags (like "Raabta" or "Kabir Singh") drop cleanly.
  const maxSegments =
    strippedMultiCount >= 2 || strippedCastDump || (extractedVersionTag && strippedMultiCount >= 1) ? 1 : 2;
  let finalTitle = collapseSpaces(keptSegments.slice(0, maxSegments).join(' - '));

  // Strip a trailing standalone known artist/producer name left inside the primary segment (e.g. "Aar Nanak Paar Nanak Gurmoh")
  for (const credit of KNOWN_ARTIST_CREDITS) {
    const tailCreditRe = new RegExp(`\\s+${escapeRegExp(credit)}$`, 'i');
    if (tailCreditRe.test(finalTitle)) {
      const candidate = collapseSpaces(finalTitle.replace(tailCreditRe, ''));
      if (candidate.length >= 4) {
        finalTitle = candidate;
        break;
      }
    }
  }

  if (wasAllLowerSlug && finalTitle && finalTitle === finalTitle.toLowerCase()) {
    finalTitle = toTitleCase(finalTitle);
  }

  // Append extracted version descriptor if not already present
  if (
    extractedVersionTag &&
    finalTitle &&
    !finalTitle.toLowerCase().includes(extractedVersionTag.toLowerCase())
  ) {
    finalTitle = `${finalTitle} (${extractedVersionTag})`;
  }

  if (finalTitle) return finalTitle;

  const fallback = collapseSpaces(decodeHtmlEntities(String(rawTitle)).replace(/_+/g, ' '));
  return fallback || 'Untitled Track';
}

/**
 * Clean a raw artist credit string (dedupe repeated artists, drop label noise / underscores).
 */
export function formatTrackArtist(rawArtist: string | null | undefined): string {
  if (!rawArtist) return 'Unknown Artist';
  const cleanedRaw = decodeHtmlEntities(String(rawArtist))
    .replace(/_+/g, ' ')
    .replace(/\b(?:topic|vevo|official\s*(?:channel|music)?)\b/gi, ' ');

  const parts = cleanedRaw
    .split(/\s*(?:,|;|&|\bfeat\.?\b|\bft\.?\b)\s*/i)
    .map((p) => softenAllCaps(collapseSpaces(p)))
    .filter((p) => Boolean(p) && !LABEL_SEGMENT_RE.test(p));

  const seen = new Set<string>();
  const unique: string[] = [];
  for (const part of parts) {
    const key = part.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(part);
  }

  if (unique.length === 0) {
    const fallback = collapseSpaces(cleanedRaw);
    return fallback || 'Unknown Artist';
  }
  return unique.slice(0, 3).join(', ');
}

export function getDisplayTrackMeta(track: Pick<Track, 'name' | 'artist' | 'albumName'>): {
  title: string;
  artist: string;
  album: string;
} {
  return {
    title: formatTrackTitle(track.name, track.artist, track.albumName),
    artist: formatTrackArtist(track.artist),
    album: formatTrackTitle(track.albumName || ''),
  };
}
