import assert from 'node:assert/strict';
import test from 'node:test';
import { preserveTrackAfterFailedRefresh } from './streamRefresh.ts';
import { areSearchTokensSimilar, diversifyDiscoveryTracks, isRelevantSearchCandidate, parseLrcLyrics } from './musicApi.ts';

test('failed refresh preserves all last-known-good source metadata', () => {
  const track = {
    id: 'refresh-failure-regression',
    name: 'BIRDS OF A FEATHER',
    artist: 'Billie Eilish',
    streamUrls: { '320kbps': 'https://audio.example.com/original.m4a' },
    previewUrl: 'https://audio.example.com/preview.m4a',
    youtubeId: 'original-video-id',
    youtubeAlternates: ['alternate-video-id'],
    provider: 'saavn',
  };

  const preserved = preserveTrackAfterFailedRefresh(track);
  assert.strictEqual(preserved, track);
  assert.deepEqual(preserved.streamUrls, track.streamUrls);
  assert.equal(preserved.previewUrl, track.previewUrl);
  assert.equal(preserved.youtubeId, track.youtubeId);
  assert.deepEqual(preserved.youtubeAlternates, track.youtubeAlternates);
  assert.equal(preserved.provider, 'saavn');
});


test('LRC parser expands multiple timestamps and sorts timed lyric lines', () => {
  assert.deepEqual(parseLrcLyrics('[00:12.30][00:14.50]First line\n[01:02.005]Second line'), [
    { time: 12.3, text: 'First line' },
    { time: 14.5, text: 'First line' },
    { time: 62.005, text: 'Second line' },
  ]);
});

test('similar music search accepts partial title words and minor typing differences', () => {
  assert.equal(areSearchTokensSimilar('summertim', 'summertime'), true);
  assert.equal(isRelevantSearchCandidate({
    name: 'Summertime Rendering Opening',
    artist: 'Ado',
    albumName: 'Anime Soundtrack',
  }, 'summertim ado'), true);
});

test('similar music search rejects unrelated candidates', () => {
  assert.equal(isRelevantSearchCandidate({
    name: 'Blue Bird',
    artist: 'Ikimono-gakari',
    albumName: 'Bleach',
  }, 'Summertime Rendering Ado'), false);
});

test('global discovery interleaves artists instead of letting one dominate', () => {
  const tracks = [
    { id: 'a1', name: 'A one', artist: 'Artist A', playCount: 100 },
    { id: 'a2', name: 'A two', artist: 'Artist A', playCount: 90 },
    { id: 'a3', name: 'A three', artist: 'Artist A', playCount: 80 },
    { id: 'b1', name: 'B one', artist: 'Artist B', playCount: 20 },
    { id: 'c1', name: 'C one', artist: 'Artist C', playCount: 10 },
  ] as any;
  const result = diversifyDiscoveryTracks(tracks);
  assert.deepEqual(result.slice(0, 3).map((track) => track.artist), ['Artist A', 'Artist B', 'Artist C']);
  assert.equal(result.length, 5);
});
