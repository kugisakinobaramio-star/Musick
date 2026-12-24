import assert from 'node:assert/strict';
import test from 'node:test';
import type { CuratedPlaylist, Track } from '../types/music';
import { computeListeningStats } from './listeningStats';

const t1: Track = {
  id: 't1',
  name: 'Kesariya (From "Brahmastra")',
  artist: 'Arijit Singh, Pritam',
  albumName: 'Brahmastra',
  duration: 240,
  image: '/t1.jpg',
  language: 'Hindi',
};

const t2: Track = {
  id: 't2',
  name: 'Idol',
  artist: 'YOASOBI',
  albumName: 'THE BOOK 3',
  duration: 210,
  image: '/t2.jpg',
  language: 'Japanese',
};

const t3: Track = {
  id: 't3',
  name: 'Tum Hi Ho',
  artist: 'Arijit Singh, Mithoon',
  albumName: 'Aashiqui 2',
  duration: 260,
  image: '/t3.jpg',
  language: 'Hindi',
};

test('computeListeningStats aggregates top artists, top tracks, minutes, and languages', () => {
  const playlist: CuratedPlaylist = {
    id: 'pl-1',
    name: 'My Mix',
    description: '',
    image: '',
    tracks: [t3],
    isUserCreated: true,
  };

  const stats = computeListeningStats({
    playCounts: { t1: 5, t2: 2, t3: 3, ignored: 0 },
    playedTracks: { t1, t2 },
    likedTracks: [t1],
    recentlyPlayed: [t2],
    playlists: [playlist],
    preferredLanguages: ['English'],
  });

  assert.equal(stats.totalPlays, 10);
  assert.equal(stats.uniqueTracks, 3);
  assert.equal(stats.likedCount, 1);
  assert.equal(stats.playlistCount, 1);
  // (5*240 + 2*210 + 3*260) / 60 = (1200 + 420 + 780) / 60 = 2400 / 60 = 40 mins
  assert.equal(stats.estimatedMinutes, 40);

  assert.equal(stats.topArtists[0].name, 'Arijit Singh');
  assert.equal(stats.topArtists[0].plays, 8);
  assert.equal(stats.topArtists[1].name, 'YOASOBI');
  assert.equal(stats.topArtists[1].plays, 2);

  assert.equal(stats.topTracks[0].track.id, 't1');
  assert.equal(stats.topTracks[0].displayTitle, 'Kesariya');
  assert.equal(stats.topTracks[0].plays, 5);

  assert.equal(stats.topLanguages[0].language, 'Hindi');
  assert.equal(stats.topLanguages[0].percentage, 80);
  assert.equal(stats.topLanguages[1].language, 'Japanese');
  assert.equal(stats.topLanguages[1].percentage, 20);
});

test('computeListeningStats falls back to preferred languages when no plays exist yet', () => {
  const stats = computeListeningStats({
    playCounts: {},
    playedTracks: {},
    likedTracks: [],
    recentlyPlayed: [],
    playlists: [],
    preferredLanguages: ['Hindi', 'Japanese'],
  });

  assert.equal(stats.totalPlays, 0);
  assert.equal(stats.uniqueTracks, 0);
  assert.equal(stats.estimatedMinutes, 0);
  assert.equal(stats.topArtists.length, 0);
  assert.equal(stats.topTracks.length, 0);
  assert.deepEqual(
    stats.topLanguages.map((l) => l.language),
    ['Hindi', 'Japanese']
  );
});

test('computeListeningStats safely tolerates malformed or null fields without throwing', () => {
  const stats = computeListeningStats({
    playCounts: null as any,
    playedTracks: null as any,
    likedTracks: null as any,
    recentlyPlayed: null as any,
    playlists: [
      null as any,
      { id: 'broken-pl', name: 'Broken', tracks: null as any } as any,
    ],
  });

  assert.equal(stats.totalPlays, 0);
  assert.equal(stats.uniqueTracks, 0);
  assert.equal(stats.estimatedMinutes, 0);
  assert.equal(stats.likedCount, 0);
  assert.equal(stats.playlistCount, 2);
  assert.deepEqual(stats.topArtists, []);
  assert.deepEqual(stats.topTracks, []);
  assert.deepEqual(stats.topLanguages, []);
});
