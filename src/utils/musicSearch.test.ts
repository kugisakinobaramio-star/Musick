import assert from 'node:assert/strict';
import test from 'node:test';
import { areSearchTokensSimilar, isRelevantSearchCandidate } from './musicApi.ts';
import { getSearchFallbackQueries, resolveActiveLyricPair } from './playerEngine.ts';

test('song search tolerates a small spelling difference in title and artist', () => {
  assert.equal(areSearchTokensSimilar('kesariya', 'kesarya'), true);
  assert.equal(areSearchTokensSimilar('arijit', 'arijitx'), true);
  assert.equal(isRelevantSearchCandidate(
    { name: 'Kesariya', artist: 'Arijit Singh', albumName: 'Brahmastra' },
    'Kesarya Arjit Singh'
  ), true);
});

test('song search handles artist-first and title-first queries', () => {
  const candidate = { name: 'Blinding Lights', artist: 'The Weeknd', albumName: 'After Hours' };
  assert.equal(isRelevantSearchCandidate(candidate, 'The Weeknd Blinding Lights'), true);
  assert.equal(isRelevantSearchCandidate(candidate, 'Blinding Lights Weeknd'), true);
});

test('song search does not accept unrelated candidates', () => {
  assert.equal(isRelevantSearchCandidate(
    { name: 'Blinding Lights', artist: 'The Weeknd', albumName: 'After Hours' },
    'Kesariya Arijit Singh'
  ), false);
});

test('fallback queries include reordered and filler-word-free variants', () => {
  const variants = getSearchFallbackQueries('play the song Kesariya by Arijit Singh');
  assert.ok(variants.some((value) => value.toLowerCase().includes('singh')));
  assert.ok(variants.some((value) => value.toLowerCase().includes('kesariya')));
});

test('timed lyrics do not highlight a line before its timestamp', () => {
  const lines = [{ time: 5, text: 'First' }, { time: 10, text: 'Second' }];
  assert.equal(resolveActiveLyricPair(lines, 2, 100).activeIndex, -1);
  assert.equal(resolveActiveLyricPair(lines, 5, 100).activeIndex, 0);
  assert.equal(resolveActiveLyricPair(lines, 10.2, 100).activeIndex, 1);
});

test('plain lyrics are displayed without fabricated timing', () => {
  assert.equal(resolveActiveLyricPair(
    [{ time: 0, text: 'Line one' }, { time: 0, text: 'Line two' }],
    50,
    200
  ).activeIndex, -1);
});
