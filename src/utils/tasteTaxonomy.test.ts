import assert from 'node:assert/strict';
import test from 'node:test';
import type { Track } from '../types/music';
import {
  buildCleanDiscoveryQueries,
  buildOrderedLanguageFilter,
  combinePreferences,
  diversifyDiscoverTracks,
  filterDiscoverTracks,
  isCleanDiscoverTrack,
  isJunkTrack,
  partitionPreferences,
  sanitizeLanguageSelection,
  trackMatchesGenre,
  trackMatchesMood,
} from './tasteTaxonomy';

const baseTrack: Track = {
  id: 't-1',
  name: 'Kesariya',
  artist: 'Arijit Singh, Pritam',
  albumName: 'Brahmāstra',
  duration: 268,
  image: '/cover.jpg',
  language: 'Hindi',
  genre: 'Hindi Romantic, Bollywood',
  bpm: 94,
  energy: 0.48,
  sourceAvailability: 'full',
  streamUrls: { '320kbps': 'https://aac.saavncdn.com/kesariya_320.mp4' },
};

test('partitionPreferences cleanly separates Genres and Moods and migrates legacy tags', () => {
  const result = partitionPreferences([
    'Bollywood Romantic',
    'Anime & J-Pop',
    'Late Night Dark',
    'Acoustic Unplugged',
    'Workout Energy',
    'Indie & R&B',
    'Hip-Hop',
    'Focus',
  ]);
  assert.deepEqual(result.genres.sort(), ['Acoustic', 'Bollywood', 'Hip-Hop', 'Indie', 'J-Pop', 'R&B & Soul']);
  assert.deepEqual(result.moods.sort(), ['Energy', 'Focus', 'Late Night', 'Romantic']);
  assert.deepEqual(combinePreferences(['Pop', 'J-Pop'], ['Chill', 'Pop' as any]).sort(), ['Chill', 'J-Pop', 'Pop']);
});

test('sanitizeLanguageSelection normalizes J-Pop alias to Japanese and removes duplicates', () => {
  const langs = sanitizeLanguageSelection(['J-Pop', 'Japanese', 'ja', 'Hindi', 'en']);
  assert.deepEqual(langs, ['Japanese', 'Hindi', 'English']);
});

test('isJunkTrack rejects mixes, jukeboxes, piracy rips, spam uploaders, and credits dumps', () => {
  assert.equal(isJunkTrack(baseTrack), false);
  assert.equal(isJunkTrack({ ...baseTrack, name: 'Arijit Singh Nonstop Jukebox 2024' }), true);
  assert.equal(isJunkTrack({ ...baseTrack, name: 'Kesariya (Slowed + Reverb)' }), true);
  assert.equal(isJunkTrack({ ...baseTrack, name: 'Best Of 90s Hindi Songs Compilation' }), true);
  assert.equal(isJunkTrack({ ...baseTrack, name: 'WhatsApp Status Song 30s' }), true);
  assert.equal(isJunkTrack({ ...baseTrack, name: 'Song_Full_Video_Song_pagalworld_320kbps' }), true);
  assert.equal(isJunkTrack({ ...baseTrack, artist: 'Various Artists' }), true);
  assert.equal(isJunkTrack({ ...baseTrack, artist: 'T-Series' }), true);
  assert.equal(isJunkTrack({ ...baseTrack, artist: '❤️MUSIC❤️' }), true);
  assert.equal(isJunkTrack({ ...baseTrack, name: 'Midnight Rain Sounds for Sleep' }), true);
  assert.equal(isJunkTrack({ ...baseTrack, name: 'Film Official Teaser | Promo' }), true);
  assert.equal(isJunkTrack({ ...baseTrack, name: 'Tum Hi Ho ( Lyrics )' }), true);
  assert.equal(
    isJunkTrack({
      ...baseTrack,
      name: 'Chhaila | Shreya Ghoshal x Sunidhi Chauhan | Salim Sulaiman | Shraddha Pandit | Official Bhoomi 2024 Full Audio Track',
    }),
    true
  );
  assert.equal(isCleanDiscoverTrack(baseTrack), true);
  assert.equal(isCleanDiscoverTrack({ ...baseTrack, duration: 25 }), false);
  // Generic genre/language-echo filler titles must be rejected
  assert.equal(isJunkTrack({ ...baseTrack, name: 'Indie Pop Song', artist: 'Jordan Nash' }), true);
  assert.equal(isJunkTrack({ ...baseTrack, name: 'indie pop girl', artist: 'Katie Seto' }), true);
  assert.equal(isJunkTrack({ ...baseTrack, name: 'Indie Pop Swing', artist: 'David G. Steele' }), true);
  assert.equal(isJunkTrack({ ...baseTrack, name: 'English Pop Song', artist: 'Anon' }), true);
  assert.equal(isJunkTrack({ ...baseTrack, name: 'Top English Songs', artist: 'Anon' }), true);
  assert.equal(isJunkTrack({ ...baseTrack, name: 'R&B', artist: 'English Teacher' }), true);
  assert.equal(isJunkTrack({ ...baseTrack, name: 'english girl.[ada TD]', artist: 'Sunset Voices' }), true);
  assert.equal(isJunkTrack({ ...baseTrack, name: 'English Summer', artist: 'Other Lives', language: 'English' }), true);
  assert.equal(isJunkTrack({ ...baseTrack, name: 'English Summers', artist: 'Various Sounds', language: 'English' }), true);
  assert.equal(isJunkTrack({ ...baseTrack, name: 'English Sommers', artist: 'Various Sounds', language: 'English' }), true);
  assert.equal(isJunkTrack({ ...baseTrack, name: 'Summer English', artist: 'Beat Maker', language: 'English' }), true);
  assert.equal(isJunkTrack({ ...baseTrack, name: 'Heat Waves (Slowed Reverb)', artist: 'Anon', language: 'English' }), true);
  assert.equal(isJunkTrack({ ...baseTrack, name: 'Starboy [Official Video]', artist: 'The Weeknd', language: 'English' }), true);
  assert.equal(isJunkTrack({ ...baseTrack, name: 'Kesariya (8D Audio)', artist: 'Pritam', language: 'Hindi' }), true);
  assert.equal(
    isJunkTrack({
      ...baseTrack,
      name: 'Arijit_Singh___Lambiyaan_Si_Judaiyaan__Full_Song___Raabta',
      artist: 'Ropon',
      language: 'Hindi',
    }),
    true
  );
  // Real legitimate songs stay allowed
  assert.equal(isJunkTrack({ ...baseTrack, name: 'Englishman In New York', artist: 'Sting', language: 'English' }), false);
  assert.equal(isJunkTrack({ ...baseTrack, name: 'Blinding Lights', artist: 'The Weeknd', language: 'English' }), false);
  assert.equal(isJunkTrack({ ...baseTrack, name: 'Cruel Summer', artist: 'Taylor Swift', language: 'English' }), false);
});

test('trackMatchesGenre and trackMatchesMood use metadata strictly', () => {
  const jpop: Track = {
    ...baseTrack,
    id: 'jp-1',
    name: 'Romantic Workout Drive',
    artist: 'YOASOBI',
    language: 'Japanese',
    genre: 'J-Pop, Anime Pop',
    bpm: 166,
    energy: 0.9,
  };
  assert.equal(trackMatchesGenre(jpop, 'J-Pop'), true);
  assert.equal(trackMatchesGenre(jpop, 'Bollywood'), false);
  // Title says "Romantic", but metadata is high BPM/energy Anime Pop
  assert.equal(trackMatchesMood(jpop, 'Energy'), true);
  assert.equal(trackMatchesMood(jpop, 'Romantic'), false);
  assert.equal(trackMatchesMood(baseTrack, 'Romantic'), true);
  assert.equal(trackMatchesMood(baseTrack, 'Energy'), false);
});

test('filterDiscoverTracks combines language, genre, mood, hidden IDs, and junk gate', () => {
  const jpEnergy: Track = {
    ...baseTrack,
    id: 'jp-energy',
    name: 'Idol',
    artist: 'YOASOBI',
    language: 'Japanese',
    genre: 'J-Pop, Anime Pop',
    bpm: 166,
    energy: 0.88,
  };
  const junk: Track = {
    ...baseTrack,
    id: 'junk-1',
    name: 'Arijit Nonstop DJ Mix',
    artist: 'DJ Spam',
    language: 'Hindi',
    genre: 'Bollywood',
  };
  const pool = [baseTrack, jpEnergy, junk];

  assert.deepEqual(
    filterDiscoverTracks(pool, { language: 'Hindi', genre: 'Bollywood', mood: 'Romantic' }).map((t) => t.id),
    ['t-1']
  );
  assert.deepEqual(
    filterDiscoverTracks(pool, { language: 'Japanese', genre: 'J-Pop', mood: 'Energy' }).map((t) => t.id),
    ['jp-energy']
  );
  assert.deepEqual(
    filterDiscoverTracks(pool, { hiddenTrackIds: new Set(['t-1']) }).map((t) => t.id),
    ['jp-energy']
  );
});

test('buildCleanDiscoveryQueries never emits bare language words or raw mood spam', () => {
  const queries = buildCleanDiscoveryQueries({
    region: 'IN',
    preferredLanguages: ['Hindi', 'Japanese'],
    preferredGenres: ['J-Pop', 'Indie'],
    preferredMoods: ['Late Night', 'Romantic'],
    favoriteArtists: ['Ado'],
  });
  assert.ok(queries.length >= 3);
  assert.equal(queries.includes('Hindi'), false);
  assert.equal(queries.includes('Japanese'), false);
  assert.equal(queries.includes('Late Night'), false);
  assert.equal(queries.includes('Romantic'), false);
  assert.ok(queries.includes('Ado'));
});

test('buildOrderedLanguageFilter places preferred languages first without duplicates', () => {
  const ordered = buildOrderedLanguageFilter(['Tamil', 'Japanese', 'J-Pop' as any]);
  assert.equal(ordered[0], 'Tamil');
  assert.equal(ordered[1], 'Japanese');
  assert.equal(ordered.filter((l) => l === 'Japanese').length, 1);
  assert.equal(ordered.includes('J-Pop' as any), false);
});

test('diversifyDiscoverTracks spreads identical covers and repeated artists apart', () => {
  const sample: Track[] = [
    { ...baseTrack, id: 'w1', name: 'Starboy', artist: 'The Weeknd', image: 'https://img/highlights.jpg' },
    { ...baseTrack, id: 'w2', name: 'Blinding Lights', artist: 'The Weeknd', image: 'https://img/highlights.jpg' },
    { ...baseTrack, id: 'a1', name: 'Kesariya', artist: 'Arijit Singh', image: 'https://img/kesariya.jpg' },
    { ...baseTrack, id: 'y1', name: 'Idol', artist: 'YOASOBI', image: 'https://img/idol.jpg' },
    { ...baseTrack, id: 'd1', name: 'Born to Shine', artist: 'Diljit Dosanjh', image: 'https://img/goat.jpg' },
  ];
  const diversified = diversifyDiscoverTracks(sample);
  assert.equal(diversified.length, 5);
  assert.notEqual(diversified[0].image, diversified[1].image);
  assert.notEqual(diversified[1].image, diversified[2].image);
  assert.notEqual(diversified[2].image, diversified[3].image);
  // First 4 slots must all be distinct covers
  assert.equal(new Set(diversified.slice(0, 4).map((t) => t.image)).size, 4);
});

