import assert from 'node:assert/strict';
import test from 'node:test';
import { extractSpotifyPlaylistShare } from './spotifyShare.ts';

test('extracts Spotify playlist URL from a share message', () => {
  assert.equal(
    extractSpotifyPlaylistShare('Listen to this playlist https://open.spotify.com/playlist/abc123?si=xyz'),
    'https://open.spotify.com/playlist/abc123?si=xyz'
  );
});

test('extracts international Spotify playlist URL', () => {
  assert.equal(
    extractSpotifyPlaylistShare('https://open.spotify.com/intl-in/playlist/abc123'),
    'https://open.spotify.com/intl-in/playlist/abc123'
  );
});

test('extracts Spotify playlist URI', () => {
  assert.equal(extractSpotifyPlaylistShare('spotify:playlist:abc123'), 'spotify:playlist:abc123');
});

test('rejects non-playlist Spotify shares', () => {
  assert.equal(extractSpotifyPlaylistShare('https://open.spotify.com/track/abc123'), null);
  assert.equal(extractSpotifyPlaylistShare('just a song'), null);
});
