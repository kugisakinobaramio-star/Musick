import assert from 'node:assert/strict';
import test from 'node:test';
import { extractSpotifyPlaylistShare, normalizeSpotifyShareUrl } from './spotifyShare.ts';

test('extracts a Spotify playlist URL without share tracking parameters', () => {
  assert.equal(
    extractSpotifyPlaylistShare('Listen to this playlist https://open.spotify.com/playlist/abc123?si=private-share-token&utm_source=copy-link'),
    'https://open.spotify.com/playlist/abc123'
  );
});

test('canonicalizes international Spotify playlist URLs', () => {
  assert.equal(
    extractSpotifyPlaylistShare('https://open.spotify.com/intl-in/playlist/abc123?si=tracking'),
    'https://open.spotify.com/playlist/abc123'
  );
});

test('preserves Spotify playlist URIs without adding URL parameters', () => {
  assert.equal(extractSpotifyPlaylistShare('spotify:playlist:abc123'), 'spotify:playlist:abc123');
});

test('canonicalizes other Spotify resource URLs before resolver requests', () => {
  assert.equal(
    normalizeSpotifyShareUrl('https://open.spotify.com/track/abc123?si=tracking#play'),
    'https://open.spotify.com/track/abc123'
  );
  assert.equal(
    normalizeSpotifyShareUrl('spotify:album:abc123'),
    'spotify:album:abc123'
  );
});

test('rejects lookalike hosts, embedded credentials, and non-Spotify links', () => {
  assert.equal(normalizeSpotifyShareUrl('https://open.spotify.com.evil.test/playlist/abc123?token=x'), null);
  assert.equal(normalizeSpotifyShareUrl('https://user:pass@open.spotify.com/playlist/abc123'), null);
  assert.equal(extractSpotifyPlaylistShare('https://open.spotify.com/track/abc123'), null);
  assert.equal(extractSpotifyPlaylistShare('just a song'), null);
});
