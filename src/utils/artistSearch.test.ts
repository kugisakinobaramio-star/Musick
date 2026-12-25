import test from 'node:test';
import assert from 'node:assert/strict';
import type { Track } from '../types/music';
import {
  areArtistNamesEquivalent,
  doesTrackBelongToArtist,
} from './artistProfile';
import {
  applyAiTrackClassifications,
  buildTrackMetaCacheKey,
  filterTracksStrictlyByArtist,
  formatArtistFanLabel,
  formatTrackCardMeta,
  getArtistInitials,
  isQueryLikelyArtist,
  mergeAiTrackMetaCache,
  resolveEffectiveLanguage,
  scoreSearchCandidateSmart,
} from './artistSearch';

const makeTrack = (overrides: Partial<Track>): Track => ({
  id: overrides.id || 't1',
  name: overrides.name || 'Untitled',
  artist: overrides.artist || 'Unknown',
  albumName: overrides.albumName || 'Single',
  duration: overrides.duration ?? 200,
  image: overrides.image || 'https://example.com/art.jpg',
  language: overrides.language || 'Other',
  ...overrides,
});

const MARINO_CANDIDATES: Track[] = [
  makeTrack({ id: 's1', name: 'Marino', artist: 'Irupe Munk', language: 'Other' }),
  makeTrack({ id: 's2', name: 'Marino', artist: 'Shug da Trappa', language: 'English' }),
  makeTrack({ id: 's3', name: 'Marino', artist: 'Solid Frog', language: 'English' }),
  makeTrack({ id: 's4', name: 'Marino (Interlude)', artist: 'Liquor Store Bandits', language: 'English' }),
  makeTrack({ id: 'd1', name: 'Devil in Disguise', artist: 'Marino', language: 'Other', sourceProvider: 'Deezer' }),
  makeTrack({ id: 'd2', name: "I Can't Fit In", artist: 'Marino', language: 'Other', sourceProvider: 'Deezer' }),
  makeTrack({ id: 'd3', name: 'Lust', artist: 'Marino & Alexandria', language: 'Other', sourceProvider: 'Apple Music' }),
];

test('isQueryLikelyArtist detects artist intent even when homonym songs exist', () => {
  assert.equal(isQueryLikelyArtist('Marino', MARINO_CANDIDATES), true);
  assert.equal(isQueryLikelyArtist('marino', [MARINO_CANDIDATES[0]], ['Marino']), true);
  assert.equal(isQueryLikelyArtist('Blinding Lights', [makeTrack({ name: 'Blinding Lights', artist: 'The Weeknd' })]), false);
});

test('areArtistNamesEquivalent and doesTrackBelongToArtist match stylized/punctuated artists globally', () => {
  assert.equal(areArtistNamesEquivalent('AR Rahman', 'A.R. Rahman'), true);
  assert.equal(areArtistNamesEquivalent('KR$NA', 'KRSNA'), true);
  assert.equal(areArtistNamesEquivalent('Weeknd', 'The Weeknd'), true);
  assert.equal(areArtistNamesEquivalent('Boy With Uke', 'BoyWithUke'), true);
  assert.equal(areArtistNamesEquivalent('Arijit', 'Arijit Singh'), false);

  assert.equal(
    doesTrackBelongToArtist(
      makeTrack({ name: 'Kun Faya Kun', artist: 'A.R. Rahman, Javed Ali' }),
      'AR Rahman'
    ),
    true
  );
  assert.equal(
    doesTrackBelongToArtist(
      makeTrack({ name: 'No Cap', artist: 'KR$NA' }),
      'KRSNA'
    ),
    true
  );
  assert.equal(
    doesTrackBelongToArtist(
      makeTrack({ name: 'Blinding Lights', artist: 'The Weeknd' }),
      'weeknd'
    ),
    true
  );
});

test('scoreSearchCandidateSmart ranks actual artist songs above title homonyms for Future and Marino', () => {
  const preferArtistMatch = isQueryLikelyArtist('Marino', MARINO_CANDIDATES);
  const ranked = [...MARINO_CANDIDATES].sort(
    (a, b) =>
      scoreSearchCandidateSmart(b, 'Marino', { preferArtistMatch }) -
      scoreSearchCandidateSmart(a, 'Marino', { preferArtistMatch })
  );
  assert.equal(ranked[0].artist, 'Marino');
  assert.equal(ranked[1].artist, 'Marino');
  assert.ok(ranked[2].artist.startsWith('Marino'));

  const futureCandidates = [
    makeTrack({ id: 'h1', name: 'Future', artist: 'Madonna, Quavo' }),
    makeTrack({ id: 'f1', name: 'Mask Off', artist: 'Future', playCount: 900_000 }),
    makeTrack({ id: 'f2', name: 'WAIT FOR U', artist: 'Future feat. Drake & Tems', playCount: 700_000 }),
  ];
  assert.equal(isQueryLikelyArtist('Future', futureCandidates), true);
  const rankedFuture = [...futureCandidates].sort(
    (a, b) =>
      scoreSearchCandidateSmart(b, 'Future', { preferArtistMatch: true }) -
      scoreSearchCandidateSmart(a, 'Future', { preferArtistMatch: true })
  );
  assert.equal(rankedFuture[0].id, 'f1');
  assert.equal(rankedFuture[2].id, 'h1');

  const availabilityCandidates = [
    makeTrack({
      id: 'p1',
      name: 'Khairiyat',
      artist: 'Arijit Singh',
      sourceAvailability: 'preview',
      playCount: 5_000_000,
    }),
    makeTrack({
      id: 'full1',
      name: 'Tum Hi Ho',
      artist: 'Arijit Singh, Mithoon',
      sourceAvailability: 'full',
      streamUrls: { '320kbps': 'https://example.com/audio.m4a' },
      playCount: 500_000,
    }),
  ];
  const rankedAvail = [...availabilityCandidates].sort(
    (a, b) =>
      scoreSearchCandidateSmart(b, 'Arijit Singh', { preferArtistMatch: true }) -
      scoreSearchCandidateSmart(a, 'Arijit Singh', { preferArtistMatch: true })
  );
  assert.equal(rankedAvail[0].id, 'full1');

  const partialArijitCandidates = [
    makeTrack({
      id: 'hom1',
      name: 'Arijit Ka Galaa',
      artist: 'Sharang Waks',
      sourceAvailability: 'full',
      streamUrls: { '320kbps': 'https://example.com/1.mp3' },
      playCount: 681,
    }),
    makeTrack({
      id: 'hit1',
      name: 'Tum Hi Ho',
      artist: 'Arijit Singh, Mithoon',
      sourceAvailability: 'full',
      streamUrls: { '320kbps': 'https://example.com/2.mp3' },
      playCount: 377_800_000,
    }),
  ];
  const rankedArijit = [...partialArijitCandidates].sort(
    (a, b) =>
      scoreSearchCandidateSmart(b, 'arijit', { preferArtistMatch: false }) -
      scoreSearchCandidateSmart(a, 'arijit', { preferArtistMatch: false })
  );
  assert.equal(rankedArijit[0].id, 'hit1');
});

test('filterTracksStrictlyByArtist removes unrelated homonym tracks', () => {
  const filtered = filterTracksStrictlyByArtist(MARINO_CANDIDATES, 'Marino');
  assert.equal(filtered.length, 3);
  assert.deepEqual(filtered.map((t) => t.id), ['d1', 'd2', 'd3']);
});

test('applyAiTrackClassifications overrides mislabeled language and drops junk', () => {
  const tracks = [
    makeTrack({ id: 'd1', name: 'Devil in Disguise', artist: 'Marino', language: 'Other' }),
    makeTrack({ id: 'a1', name: 'Baarishein', artist: 'Anuv Jain', language: 'English' }),
    makeTrack({ id: 'j1', name: 'English Summer Spam', artist: 'Random Uploader', language: 'English' }),
    makeTrack({ id: 'j2', name: 'English Summer', artist: 'Other Lives', language: 'English' }),
  ];

  const merged = applyAiTrackClassifications(tracks, {
    [buildTrackMetaCacheKey(tracks[0])]: { language: 'English', isJunk: false, updatedAt: 1 },
    [buildTrackMetaCacheKey(tracks[1])]: { language: 'Hindi', isJunk: false, updatedAt: 1 },
    [buildTrackMetaCacheKey(tracks[2])]: { language: 'English', isJunk: true, updatedAt: 1 },
    [buildTrackMetaCacheKey(tracks[3])]: { language: 'English', isJunk: false, updatedAt: 1 },
  });

  assert.equal(merged.length, 2);
  assert.equal(merged[0].language, 'English');
  assert.equal(merged[1].language, 'Hindi');
});

test('resolveEffectiveLanguage and bounded cache merging work cleanly', () => {
  const track = makeTrack({ name: 'Devil in Disguise', artist: 'Marino', language: 'Other' });
  const key = buildTrackMetaCacheKey(track);
  const cache = mergeAiTrackMetaCache(
    { old: { language: 'Hindi', isJunk: false, updatedAt: 1 } },
    [{ key, language: 'English', isJunk: false }],
    100,
    2
  );
  assert.equal(Object.keys(cache).length, 2);
  assert.equal(resolveEffectiveLanguage(track, cache), 'English');
});

test('formatArtistFanLabel, getArtistInitials, and formatTrackCardMeta avoid junk labels', () => {
  assert.equal(formatArtistFanLabel(0), 'Artist');
  assert.equal(formatArtistFanLabel(15), 'Artist');
  assert.equal(formatArtistFanLabel(320), 'Artist · 320 fans');
  assert.equal(formatArtistFanLabel(33400), 'Artist · 33K fans');
  assert.equal(formatArtistFanLabel(2_450_000), 'Artist · 2.5M fans');

  assert.equal(getArtistInitials('A.R. Rahman'), 'AR');
  assert.equal(getArtistInitials('Marino'), 'MA');

  assert.deepEqual(formatTrackCardMeta(makeTrack({ language: 'Japanese', genre: 'Chinese' })), ['Japanese']);
  assert.deepEqual(formatTrackCardMeta(makeTrack({ language: 'English', genre: 'Other' })), ['English']);
  assert.deepEqual(formatTrackCardMeta(makeTrack({ language: 'Hindi', genre: 'Hindi' })), ['Hindi']);
  assert.deepEqual(formatTrackCardMeta(makeTrack({ language: 'Hindi', genre: 'Bollywood, Romantic' })), [
    'Hindi',
    'Bollywood',
  ]);
});
