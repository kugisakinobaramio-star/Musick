const SPOTIFY_SHARE_PATTERN = /https?:\/\/(?:open\.)?spotify\.com\/(?:intl-[a-z-]+\/)?playlist\/[a-zA-Z0-9]+(?:\?[^\s]*)?|spotify:playlist:[a-zA-Z0-9]+/i;

const SPOTIFY_ID_PATTERN = /^[a-zA-Z0-9]+$/;
const SPOTIFY_TYPES = new Set(['track', 'album', 'playlist', 'artist']);

/**
 * Convert a Spotify URL/URI to its canonical resource address.
 * Query strings and fragments are intentionally discarded so share/tracking
 * parameters are never forwarded to MusicKK's resolver.
 */
export function normalizeSpotifyShareUrl(value: string): string | null {
  const trimmed = String(value || '').trim().replace(/[),.;]+$/, '');
  if (!trimmed) return null;

  const uriMatch = trimmed.match(/^spotify:(track|album|playlist|artist):([a-zA-Z0-9]+)$/i);
  if (uriMatch) return `spotify:${uriMatch[1].toLowerCase()}:${uriMatch[2]}`;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  if (
    !['http:', 'https:'].includes(parsed.protocol) ||
    !['open.spotify.com', 'spotify.com'].includes(parsed.hostname.toLowerCase()) ||
    parsed.username ||
    parsed.password
  ) {
    return null;
  }

  const parts = parsed.pathname.split('/').filter(Boolean);
  if (parts[0]?.toLowerCase().startsWith('intl-')) parts.shift();
  const type = (parts[0] || '').toLowerCase();
  const id = parts[1] || '';
  if (parts.length !== 2 || !SPOTIFY_TYPES.has(type) || !SPOTIFY_ID_PATTERN.test(id)) {
    return null;
  }

  return `https://open.spotify.com/${type}/${id}`;
}

export function extractSpotifyPlaylistShare(value: string): string | null {
  const match = String(value || '').match(SPOTIFY_SHARE_PATTERN);
  if (!match) return null;
  const normalized = normalizeSpotifyShareUrl(match[0]);
  return normalized?.startsWith('https://open.spotify.com/playlist/') ||
    normalized?.startsWith('spotify:playlist:')
    ? normalized
    : null;
}
