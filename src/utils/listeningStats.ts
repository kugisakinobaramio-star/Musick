import type { CuratedPlaylist, MusicLanguage, Track } from '../types/music';
import { extractPrimaryArtistName } from './artistProfile';
import { formatTrackArtist, formatTrackTitle } from './trackMetadata';

export interface TopArtistStat {
  name: string;
  plays: number;
  image: string;
}

export interface TopTrackStat {
  track: Track;
  displayTitle: string;
  displayArtist: string;
  plays: number;
}

export interface LanguageBreakdownStat {
  language: string;
  count: number;
  percentage: number;
}

export interface ListeningStatsSummary {
  totalPlays: number;
  uniqueTracks: number;
  estimatedMinutes: number;
  likedCount: number;
  playlistCount: number;
  topArtists: TopArtistStat[];
  topTracks: TopTrackStat[];
  topLanguages: LanguageBreakdownStat[];
}

export interface ComputeListeningStatsInput {
  playCounts: Record<string, number>;
  playedTracks: Record<string, Track>;
  likedTracks: Track[];
  recentlyPlayed: Track[];
  playlists: CuratedPlaylist[];
  preferredLanguages?: MusicLanguage[];
}

export function computeListeningStats({
  playCounts = {},
  playedTracks = {},
  likedTracks = [],
  recentlyPlayed = [],
  playlists = [],
  preferredLanguages = [],
}: ComputeListeningStatsInput): ListeningStatsSummary {
  const safePlaylists = Array.isArray(playlists) ? playlists : [];
  const safeLikedTracks = Array.isArray(likedTracks) ? likedTracks : [];
  const safeRecentlyPlayed = Array.isArray(recentlyPlayed) ? recentlyPlayed : [];
  const safePlayedTracks = playedTracks && typeof playedTracks === 'object' ? playedTracks : {};
  const safePlayCounts = playCounts && typeof playCounts === 'object' ? playCounts : {};
  const safePreferredLangs = Array.isArray(preferredLanguages) ? preferredLanguages : [];

  const trackIndex = new Map<string, Track>();
  for (const t of [
    ...safeRecentlyPlayed,
    ...safeLikedTracks,
    ...safePlaylists.flatMap((p) => (p && Array.isArray(p.tracks) ? p.tracks : [])),
  ]) {
    if (t?.id && !trackIndex.has(t.id)) {
      trackIndex.set(t.id, t);
    }
  }
  for (const [id, t] of Object.entries(safePlayedTracks)) {
    if (t && !trackIndex.has(id)) {
      trackIndex.set(id, t);
    }
  }

  let totalPlays = 0;
  let totalSeconds = 0;
  const artistMap = new Map<string, { name: string; plays: number; image: string }>();
  const languageMap = new Map<string, number>();
  const trackRankList: TopTrackStat[] = [];

  for (const [trackId, rawCount] of Object.entries(safePlayCounts)) {
    const plays = Number.isFinite(rawCount) && rawCount > 0 ? Math.floor(rawCount) : 0;
    if (plays <= 0) continue;
    totalPlays += plays;

    const track = trackIndex.get(trackId);
    const estDuration = track && Number.isFinite(track.duration) && track.duration > 0 ? track.duration : 210;
    totalSeconds += plays * estDuration;

    if (track) {
      const displayTitle = formatTrackTitle(track.name, track.artist, track.albumName);
      const displayArtist = formatTrackArtist(track.artist);
      trackRankList.push({
        track,
        displayTitle,
        displayArtist,
        plays,
      });

      const primary = extractPrimaryArtistName(displayArtist || track.artist);
      if (primary && primary !== 'Unknown Artist') {
        const key = primary.toLowerCase();
        const existing = artistMap.get(key);
        if (existing) {
          existing.plays += plays;
          if (!existing.image && track.image) existing.image = track.image;
        } else {
          artistMap.set(key, { name: primary, plays, image: track.image || '' });
        }
      }

      if (track.language && track.language !== 'Other') {
        languageMap.set(track.language, (languageMap.get(track.language) || 0) + plays);
      }
    }
  }

  // When no play history exists yet, fall back cleanly to liked songs + preferred languages
  if (languageMap.size === 0) {
    for (const track of safeLikedTracks) {
      if (track.language && track.language !== 'Other') {
        languageMap.set(track.language, (languageMap.get(track.language) || 0) + 1);
      }
    }
    if (languageMap.size === 0) {
      for (const lang of safePreferredLangs.slice(0, 4)) {
        languageMap.set(lang, 1);
      }
    }
  }

  const totalLangWeight = [...languageMap.values()].reduce((acc, n) => acc + n, 0);
  const topLanguages: LanguageBreakdownStat[] = [...languageMap.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([lang, count]) => ({
      language: lang,
      count,
      percentage: totalLangWeight > 0 ? Math.round((count / totalLangWeight) * 100) : 0,
    }));

  const topArtists = [...artistMap.values()]
    .sort((a, b) => b.plays - a.plays || a.name.localeCompare(b.name))
    .slice(0, 5);

  const topTracks = trackRankList
    .sort((a, b) => b.plays - a.plays || a.displayTitle.localeCompare(b.displayTitle))
    .slice(0, 5);

  const uniqueTracks = Object.values(safePlayCounts).filter(
    (count) => Number.isFinite(count) && count > 0
  ).length;

  return {
    totalPlays,
    uniqueTracks,
    estimatedMinutes: Math.round(totalSeconds / 60),
    likedCount: safeLikedTracks.length,
    playlistCount: safePlaylists.length,
    topArtists,
    topTracks,
    topLanguages,
  };
}
