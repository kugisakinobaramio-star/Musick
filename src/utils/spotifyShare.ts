const SPOTIFY_SHARE_PATTERN = /https?:\/\/(?:open\.)?spotify\.com\/(?:intl-[a-z-]+\/)?playlist\/[a-zA-Z0-9]+(?:\?[^\s]*)?|spotify:playlist:[a-zA-Z0-9]+/i;

export function extractSpotifyPlaylistShare(value: string): string | null {
  const match = value.trim().match(SPOTIFY_SHARE_PATTERN);
  return match?.[0]?.replace(/[),.;]+$/, '') || null;
}
