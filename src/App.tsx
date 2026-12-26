import { Compass, Home, Library, Plus, Search, UserRound } from 'lucide-react';
import { Capacitor } from '@capacitor/core';
import { MediaSession } from '@capgo/capacitor-media-session';
import { apiUrl } from './utils/apiUrl';
import { curateAIRecommendations } from './ai';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArtistView } from './components/ArtistView';
import { CollectionView } from './components/CollectionView';
import { DiscoverView } from './components/DiscoverView';
import { ExpandedPlayer } from './components/ExpandedPlayer';
import { Header } from './components/Header';
import { HomeView } from './components/HomeView';
import { LibraryView } from './components/LibraryView';
import { OfflineDownloadsView } from './components/OfflineDownloadsView';
import { LyricsView } from './components/LyricsView';
import { OfflineIndicator } from './components/PWAControls';
import { fetchAiRadio, filterTracksWithAi } from './utils/aiApi';
import {
  CACHE_CLEARED_EVENT,
  clearBrowserRuntimeCaches,
  clearDiscoveryAndSearchCachesDetailed,
  clearSessionAppStorage,
  formatClearCacheSummary,
  type CacheClearedEventDetail,
  type ClearCacheOptions,
  type ClearCacheSummary,
} from './utils/appReset';
import { parseAssistantUrl, parseVoiceQuery, type AssistantIntent } from './utils/assistantLinks';
import { MusicKKPlayback } from './utils/nativeAndroid';
import { computeListeningStats } from './utils/listeningStats';
import {
  requestNativeNotificationPermission,
  setNativeKeepAlive,
} from './utils/nativeBackgroundAudio';
import {
  AddToPlaylistModal,
  CreatePlaylistModal,
  MigrationPreviewModal,
  SpotifyImportModal,
  VideoModal,
} from './components/Modals';
import { PersonaliseView } from './components/PersonaliseView';
import { ProfileView } from './components/ProfileView';
import { SCHEMA_VERSION } from './lib/cloudSanitizer';
import {
  getActiveBottomNavTab,
  getCurrentNavEntry,
  INITIAL_NAV_STATE,
  pushNavEntry,
  stepNavBack,
  stepNavForward,
  type NavHistoryState,
} from './utils/navigation';
import type { MusicKKLocalSnapshot } from './lib/syncEngine';
import { useCloudSync } from './lib/useCloudSync';
import { PlayerBar } from './components/PlayerBar';
import { RightPanel } from './components/RightPanel';
import { SearchView } from './components/SearchView';
import { WelcomeExperience } from './components/WelcomeExperience';
import { Sidebar } from './components/Sidebar';
import { ARTWORK, SEED_ARTISTS, SEED_PLAYLISTS, SEED_TRACKS } from './data/catalog';
import type {
  ArtistAlbumSummary,
  ArtistTarget,
  AudioQuality,
  CollectionTarget,
  CuratedPlaylist,
  EqPreset,
  FollowedArtist,
  LyricLine,
  MusicLanguage,
  MusicRegion,
  PersonalisationSettings,
  RepeatMode,
  RightPanelMode,
  SearchTab,
  Track,
  VideoResult,
  ViewName,
} from './types/music';
import {
  dedupeCanonicalTracks,
  normalizeArtistNameKey,
  toggleFollowedArtistMap,
} from './utils/artistProfile';
import {
  buildTasteProfile,
  clearMusicApiMemoryCaches,
  fetchBackendUserState,
  fetchPlayableDiscoveries,
  fetchTrackLyrics,
  fetchTracksByArtist,
  loadCollectionTracks,
  resolveSpotifyUrl,
  resolveTrackStreams,
  searchSongs,
  searchVideos,
  sendUserEvent,
  syncBackendPlaylists,
} from './utils/musicApi';
import {
  addTrackToPlaylist,
  cyclePlaybackSpeed,
  cycleQuality,
  createShuffleBag,
  hasFullAudioStream,
  hasFullPlaybackSource,
  isSpotifyLinkOrUri,
  isInstrumentalOrLowValueTrack,
  mapCoordsToRegion,
  movePlaylistTrack,
  normalizeCrossfadeSeconds,
  normalizePlaybackSpeed,
  REGION_LABELS,
  removePlaylistTrack,
  reorderQueueItem,
  removeQueueItem,
  resolveNextTrackIndex,
  scoreAuthenticTrackCandidate,
  shouldUseCrossfadeSlot,
  toggleTrackInLiked,
} from './utils/playerEngine';
import {
  applyAiTrackClassifications,
  buildTrackMetaCacheKey,
  loadAiTrackMetaCache,
  mergeAiTrackMetaCache,
  saveAiTrackMetaCache,
  type AiTrackMetaEntry,
} from './utils/artistSearch';
import {
  buildCleanDiscoveryQueries,
  CLEAN_ARTISTS_BY_LANGUAGE,
  isDiscoverPlayableTrack,
  isJunkTrack,
  partitionPreferences,
  sanitizeLanguageSelection,
} from './utils/tasteTaxonomy';
import { partitionStreamCandidates } from './utils/streamCandidates';
import { audioEngine } from './utils/webAudioSynth';
import { DEFAULT_THEME_PREFS, saveThemePrefs } from './utils/themePrefs';
import {
  clearAllOfflineTracks,
  downloadTrackForOffline,
  getOfflineAudioUrl,
  isCollectionFullyDownloaded,
  listOfflineTracks,
  removeOfflineTrack,
} from './utils/offlineStore';

const SILENT_WAV_DATA_URI =
  'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

function buildStreamCandidates(
  track: Track,
  quality: AudioQuality,
  extraAlternates: string[] = [],
  includePreviewFallback = false
): string[] {
  const { full, preview } = partitionStreamCandidates(track, quality, extraAlternates, apiUrl);
  if (full.length > 0) return full;
  return includePreviewFallback ? preview : [];
}

interface NavEntry {
  view: ViewName;
  collection: CollectionTarget | null;
  artist?: ArtistTarget | null;
}

const STORAGE_KEY = 'harmonia_spotify_state_v2';

function withoutPersistedProviderAudio(track: Track): Track {
  if (track.sourceProvider !== 'Jamendo') return track;
  // Jamendo terms permit online playback through the API but prohibit building
  // offline copies. Keep user library metadata, not provider stream URLs.
  return { ...track, streamUrls: undefined, previewUrl: undefined, offlineAvailable: false };
}

function loadLocalSnapshot(): MusicKKLocalSnapshot {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as MusicKKLocalSnapshot)
      : {};
  } catch {
    return {};
  }
}

export default function App() {
  const initialSnap = useMemo(() => loadLocalSnapshot(), []);
  const [welcomeSetupComplete] = useState(
    () => typeof window !== 'undefined' && localStorage.getItem('musick_mood_setup_complete_v1') === 'true'
  );
  const [welcomeVisible, setWelcomeVisible] = useState(() => {
    if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('autostart') === '1') {
      return false;
    }
    return !welcomeSetupComplete;
  });
  // Atomic navigation history stack (prevents index/entries desync causing stuck-on-Home)
  const [navState, setNavState] = useState<NavHistoryState>(INITIAL_NAV_STATE);
  const currentNav = getCurrentNavEntry(navState);
  const activeView = currentNav.view;
  const activeCollection = currentNav.collection;
  const activeArtist = currentNav.artist || null;
  const activeTab = getActiveBottomNavTab(activeView);
  const canGoBack = navState.index > 0 && navState.entries.length > 1;
  const canGoForward = navState.index < navState.entries.length - 1;

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [rightPanelMode, setRightPanelMode] = useState<RightPanelMode>(() =>
    typeof window !== 'undefined' && window.innerWidth < 1280 ? 'closed' : 'nowplaying'
  );

  useEffect(() => {
    const onResize = () => {
      if (window.innerWidth < 1280) {
        setRightPanelMode('closed');
      }
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Search state
  const [searchQuery, setSearchQuery] = useState('');
  const [searchTab, setSearchTab] = useState<SearchTab>('songs');
  const [drillCollection, setDrillCollection] = useState<{
    kind: 'albums' | 'playlists' | 'artists';
    id: string;
  } | null>(null);

  // Location, Language, Personalisation & User Taste state
  const [displayName, setDisplayName] = useState<string>(initialSnap.displayName || 'Listener');
  const [region, setRegion] = useState<MusicRegion>(initialSnap.region || 'IN');
  const [detectingLocation, setDetectingLocation] = useState(false);
  const [preferredLanguages, setPreferredLanguages] = useState<MusicLanguage[]>(
    initialSnap.preferredLanguages || []
  );
  const [favoriteArtists, setFavoriteArtists] = useState<string[]>(
    initialSnap.favoriteArtists || []
  );
  const [preferredMoods, setPreferredMoods] = useState<string[]>(
    initialSnap.preferredMoods || []
  );
  const [prioritizeLyrics, setPrioritizeLyrics] = useState<boolean>(
    typeof initialSnap.prioritizeLyrics === 'boolean' ? initialSnap.prioritizeLyrics : true
  );
  const [strictJunkFilter, setStrictJunkFilter] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('musick_strict_junk_v1');
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });
  const [hiddenDiscoverIds, setHiddenDiscoverIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('musick_hidden_discover_v1');
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : [];
    } catch {
      return [];
    }
  });
  const hiddenDiscoverSet = useMemo(() => new Set(hiddenDiscoverIds), [hiddenDiscoverIds]);
  const [languageFilter, setLanguageFilter] = useState<MusicLanguage | 'All'>('All');
  const [regionalTracks, setRegionalTracks] = useState<Track[]>([]);
  const [personalizedFeedTracks, setPersonalizedFeedTracks] = useState<Track[]>([]);

  const [likedMap, setLikedMap] = useState<Record<string, Track>>(initialSnap.likedMap || {});
  const [userPlaylists, setUserPlaylists] = useState<CuratedPlaylist[]>(
    initialSnap.playlists || []
  );
  const [recentlyPlayed, setRecentlyPlayed] = useState<Track[]>(
    initialSnap.recentlyPlayed || []
  );
  const [artistAffinity, setArtistAffinity] = useState<Record<string, number>>(
    initialSnap.artistAffinity || {}
  );
  const [languageAffinity, setLanguageAffinity] = useState<Record<string, number>>(
    initialSnap.languageAffinity || {}
  );
  const [genreAffinity, setGenreAffinity] = useState<Record<string, number>>(
    initialSnap.genreAffinity || {}
  );
  const [playCounts, setPlayCounts] = useState<Record<string, number>>(
    initialSnap.playCounts || {}
  );
  const [listeningFeedback, setListeningFeedback] = useState<Record<string, { skips: number; completions: number }>>(initialSnap.listeningFeedback || {});
  const recordListeningFeedback = useCallback((trackId: string, signal: 'skip' | 'completion') => {
    setListeningFeedback((previous) => {
      const current = previous[trackId] || { skips: 0, completions: 0 };
      return { ...previous, [trackId]: { ...current, [signal === 'skip' ? 'skips' : 'completions']: current[signal === 'skip' ? 'skips' : 'completions'] + 1 } };
    });
  }, []);
  const [playedTracks, setPlayedTracks] = useState<Record<string, Track>>(
    initialSnap.playedTracks || {}
  );
  // Keep post-reset signals separate so old Library history cannot silently
  // repopulate a taste profile that the listener deliberately cleared.
  const [tasteResetActive, setTasteResetActive] = useState(Boolean(initialSnap.tasteResetActive));
  const [tasteLikedMap, setTasteLikedMap] = useState<Record<string, Track>>(initialSnap.tasteLikedMap || {});
  const [tasteRecentTracks, setTasteRecentTracks] = useState<Track[]>(initialSnap.tasteRecentTracks || []);
  const [likedTimestamps, setLikedTimestamps] = useState<Record<string, number>>(initialSnap.likedTimestamps || {});
  const [playlistUpdatedAtMs, setPlaylistUpdatedAtMs] = useState<Record<string, number>>(initialSnap.playlistUpdatedAtMs || {});
  const [deletedPlaylistIds, setDeletedPlaylistIds] = useState<Record<string, number>>(initialSnap.deletedPlaylistIds || {});
  const [deletedLikedIds, setDeletedLikedIds] = useState<Record<string, number>>(initialSnap.deletedLikedIds || {});
  const [followedArtists, setFollowedArtists] = useState<Record<string, FollowedArtist>>(
    initialSnap.followedArtists || {}
  );
  const [deletedFollowedArtistIds, setDeletedFollowedArtistIds] = useState<Record<string, number>>(
    initialSnap.deletedFollowedArtistIds || {}
  );
  const recommendationLikedMap = tasteResetActive ? tasteLikedMap : likedMap;
  const recommendationRecentTracks = tasteResetActive ? tasteRecentTracks : recentlyPlayed;

  // Audio playback state
  const [queue, setQueue] = useState<Track[]>([]);
  const [currentIndex, setCurrentIndex] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [shuffle, setShuffle] = useState(false);
  const [repeatMode, setRepeatMode] = useState<RepeatMode>(0);
  const [autoRadioEnabled, setAutoRadioEnabled] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('musickk_auto_radio_v1');
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });
  const autoRadioFetchingRef = useRef(false);
  const [volume, setVolume] = useState<number>(
    typeof initialSnap.volume === 'number' ? initialSnap.volume : 85
  );
  const [quality, setQuality] = useState<AudioQuality>(initialSnap.quality || '320kbps');
  const [eqPreset, setEqPreset] = useState<EqPreset>(initialSnap.eqPreset || 'flat');
  const [playbackRate, setPlaybackRate] = useState<number>(() => {
    try {
      return normalizePlaybackSpeed(Number(localStorage.getItem('musick_playback_speed_v1') || 1));
    } catch {
      return 1;
    }
  });
  const [preservesPitch, setPreservesPitch] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('musick_preserves_pitch_v1');
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });
  const [crossfadeSeconds, setCrossfadeSeconds] = useState<number>(() => {
    try {
      return normalizeCrossfadeSeconds(Number(localStorage.getItem('musick_crossfade_sec_v1') || 0));
    } catch {
      return 0;
    }
  });
  const volumeRef = useRef(volume);
  const playbackRateRef = useRef(playbackRate);
  const preservesPitchRef = useRef(preservesPitch);
  const crossfadeSecondsRef = useRef(crossfadeSeconds);
  const fadeCancelRef = useRef<(() => void) | null>(null);
  volumeRef.current = volume;
  playbackRateRef.current = playbackRate;
  preservesPitchRef.current = preservesPitch;
  crossfadeSecondsRef.current = crossfadeSeconds;
  const [sleepMinutesLeft, setSleepMinutesLeft] = useState<number | null>(null);

  // Synced Lyrics state
  const [lyrics, setLyrics] = useState<LyricLine[]>([]);
  const [lyricsSynced, setLyricsSynced] = useState(true);

  // User modals & toast
  const [expandedPlayerOpen, setExpandedPlayerOpen] = useState(false);
  const [createPlaylistOpen, setCreatePlaylistOpen] = useState(false);
  const [addToPlaylistTrack, setAddToPlaylistTrack] = useState<Track | null>(null);
  const [spotifyImportOpen, setSpotifyImportOpen] = useState(false);
  const [videoModalOpen, setVideoModalOpen] = useState(false);
  const [videos, setVideos] = useState<VideoResult[]>([]);
  const [selectedVideoId, setSelectedVideoId] = useState<string | null>(null);
  const [videoSearchQuery, setVideoSearchQuery] = useState('');
  const [videoSearchLoading, setVideoSearchLoading] = useState(false);
  const [videoSearchError, setVideoSearchError] = useState('');
  const videoSearchRequestRef = useRef(0);
  const [toast, setToast] = useState<{
    id: number;
    message: string;
    actionLabel?: string;
    onAction?: () => void;
  } | null>(null);
  const [downloadedIds, setDownloadedIds] = useState<Set<string>>(() => new Set());
  const [downloadingIds, setDownloadingIds] = useState<Set<string>>(() => new Set());

  // Refs for audio control and main scroll reset
  const mainScrollRef = useRef<HTMLDivElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioRef2 = useRef<HTMLAudioElement | null>(null);
  const activeAudioSlotRef = useRef<1 | 2>(1);
  const candidateUrlsRef = useRef<string[]>([]);
  const candidateIdxRef = useRef<number>(0);
  const candidateFailureRef = useRef<() => void>(() => {});
  const usingSynthRef = useRef<boolean>(false);
  const synthTimeRef = useRef<number>(0);
  const playbackSeqRef = useRef<number>(0);
  const isPlayingRef = useRef<boolean>(false);
  const currentTrack = queue.length ? queue[currentIndex] || queue[0] || null : null;
  const currentTrackRef = useRef<Track | null>(currentTrack);
  // Retain the latest resolved object separately: queue state/effects can briefly
  // expose the pre-resolution track while the YouTube iframe reports an error.
  const resolvedPlaybackTrackRef = useRef<Track | null>(null);
  const activeEngineRef = useRef<'audio' | 'yt'>('audio');
  const ytPlayerRef = useRef<any>(null);
  const isYtReadyRef = useRef<boolean>(false);
  const pendingYtVideoIdRef = useRef<string | null>(null);
  const advanceTrackRef = useRef<(direction: 1 | -1, autoAdvance: boolean) => void>(() => {});
  const autoSkipStreakRef = useRef<number>(0);
  const recordListeningFeedbackRef = useRef(recordListeningFeedback);
  const expandedPlayerOpenRef = useRef(expandedPlayerOpen);
  const activeViewRef = useRef(activeView);
  // Track IDs, rather than queue positions, keep shuffle history stable when
  // users reorder or remove queue entries.
  const shuffleHistoryRef = useRef<string[]>([]);
  const shuffleFutureRef = useRef<string[]>([]);

  useEffect(() => {
    recordListeningFeedbackRef.current = recordListeningFeedback;
  }, [recordListeningFeedback]);
  useEffect(() => {
    expandedPlayerOpenRef.current = expandedPlayerOpen;
  }, [expandedPlayerOpen]);
  useEffect(() => {
    activeViewRef.current = activeView;
  }, [activeView]);

  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);

  useEffect(() => {
    currentTrackRef.current = currentTrack;
  }, [currentTrack]);

  // Keep progress polling lightweight on mobile WebViews. The player UI only
  // needs whole-second updates; playback itself continues independently.
  useEffect(() => {
    if (!isPlaying) return;
    const interval = window.setInterval(() => {
      if (activeEngineRef.current !== 'yt') return;
      const player = ytPlayerRef.current;
      if (!player) return;
      try {
        const cur = player.getCurrentTime?.();
        const dur = player.getDuration?.();
        if (typeof cur === 'number' && Number.isFinite(cur) && cur >= 0) {
          currentTimeRef.current = cur;
          setCurrentTime(cur);
        }
        if (typeof dur === 'number' && Number.isFinite(dur) && dur > 30) {
          setDuration(dur);
        }
      } catch {
        // Non-fatal
      }
    }, expandedPlayerOpen || activeView === 'lyrics' ? 250 : 1000);
    return () => window.clearInterval(interval);
  }, [isPlaying, expandedPlayerOpen, activeView]);

  const showToast = useCallback(
    (msg: string, action?: { label: string; onAction: () => void }) => {
      setToast({
        id: Date.now() + Math.random(),
        message: msg,
        actionLabel: action?.label,
        onAction: action?.onAction,
      });
    },
    []
  );

  useEffect(() => {
    let active = true;
    const refreshDownloads = () => {
      listOfflineTracks()
        .then((items) => {
          if (active) setDownloadedIds(new Set(items.map((item) => item.id)));
        })
        .catch(() => {
          if (active) showToast('Offline storage is unavailable in this browser.');
        });
    };
    refreshDownloads();
    window.addEventListener('harmonia-offline-library-change', refreshDownloads);
    return () => {
      active = false;
      window.removeEventListener('harmonia-offline-library-change', refreshDownloads);
    };
  }, [showToast]);

  const handleToggleDownload = useCallback(async (track: Track) => {
    if (track.offlineAvailable === false || track.sourceProvider === 'Jamendo') {
      showToast('This provider supports online listening only in MusicKK.');
      return;
    }
    if (downloadingIds.has(track.id)) return;
    setDownloadingIds((current) => new Set(current).add(track.id));
    try {
      if (downloadedIds.has(track.id)) {
        await removeOfflineTrack(track.id);
        setDownloadedIds((current) => {
          const next = new Set(current);
          next.delete(track.id);
          return next;
        });
        window.dispatchEvent(new Event('harmonia-offline-library-change'));
        showToast(`Removed ${track.name} from offline downloads.`);
      } else {
        await downloadTrackForOffline(track, quality);
        setDownloadedIds((current) => new Set(current).add(track.id));
        window.dispatchEvent(new Event('harmonia-offline-library-change'));
        showToast(`Saved ${track.name} for offline listening.`);
      }
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Could not update offline downloads.');
    } finally {
      setDownloadingIds((current) => {
        const next = new Set(current);
        next.delete(track.id);
        return next;
      });
    }
  }, [downloadedIds, downloadingIds, quality, showToast]);

  const handleDownloadAll = useCallback(async (tracks: Track[]) => {
    const downloadableTracks = tracks.filter(
      (track) => track.offlineAvailable !== false && track.sourceProvider !== 'Jamendo'
    );
    if (!downloadableTracks.length) {
      showToast('These tracks support online listening only in MusicKK.');
      return;
    }

    const removeAll = isCollectionFullyDownloaded(downloadableTracks, downloadedIds);
    const targets = downloadableTracks.filter((track) => {
      if (downloadingIds.has(track.id)) return false;
      return removeAll ? downloadedIds.has(track.id) : !downloadedIds.has(track.id);
    });
    if (!targets.length) return;

    setDownloadingIds((current) => {
      const next = new Set(current);
      targets.forEach((t) => next.add(t.id));
      return next;
    });

    let succeeded = 0;
    let failed = 0;
    let nextCursor = 0;
    const workerCount = removeAll ? 1 : Math.min(2, targets.length);

    const runWorker = async () => {
      while (nextCursor < targets.length) {
        const track = targets[nextCursor++];
        if (!track) continue;
        try {
          if (removeAll) {
            await removeOfflineTrack(track.id);
            setDownloadedIds((current) => {
              const next = new Set(current);
              next.delete(track.id);
              return next;
            });
          } else {
            await downloadTrackForOffline(track, quality);
            setDownloadedIds((current) => new Set(current).add(track.id));
          }
          succeeded += 1;
        } catch {
          failed += 1;
        } finally {
          setDownloadingIds((current) => {
            const next = new Set(current);
            next.delete(track.id);
            return next;
          });
        }
      }
    };

    await Promise.all(Array.from({ length: workerCount }, () => runWorker()));
    window.dispatchEvent(new Event('harmonia-offline-library-change'));

    if (removeAll) {
      showToast(
        succeeded > 0
          ? `Removed ${succeeded} song${succeeded === 1 ? '' : 's'} from offline downloads.`
          : 'Could not remove offline downloads.'
      );
    } else if (failed === 0) {
      showToast(`Saved ${succeeded} song${succeeded === 1 ? '' : 's'} for offline listening.`);
    } else if (succeeded > 0) {
      showToast(
        `Saved ${succeeded} song${succeeded === 1 ? '' : 's'}; ${failed} unavailable offline.`
      );
    } else {
      showToast('Could not download these songs for offline listening.');
    }
  }, [downloadedIds, downloadingIds, quality, showToast]);

  useEffect(() => {
    if (!toast) return;
    const durationMs = toast.actionLabel ? 4600 : 2800;
    const t = window.setTimeout(() => setToast(null), durationMs);
    return () => window.clearTimeout(t);
  }, [toast]);

  // Hydrate persistent state from Express backend on mount
  useEffect(() => {
    let active = true;
    fetchBackendUserState().then((state) => {
      if (!active || !state) return;
      if (state.displayName) setDisplayName(state.displayName);
      if (state.region) setRegion(state.region);
      if (state.preferredLanguages?.length) setPreferredLanguages(state.preferredLanguages);
      if (Array.isArray(state.favoriteArtists)) setFavoriteArtists(state.favoriteArtists);
      if (Array.isArray(state.preferredMoods)) setPreferredMoods(state.preferredMoods);
      if (typeof state.prioritizeLyrics === 'boolean') setPrioritizeLyrics(state.prioritizeLyrics);
      if (state.likedMap && Object.keys(state.likedMap).length > 0) setLikedMap(state.likedMap);
      if (state.playlists?.length) setUserPlaylists(state.playlists);
      if (state.recentlyPlayed?.length) setRecentlyPlayed(state.recentlyPlayed);
      if (state.artistAffinity) setArtistAffinity(state.artistAffinity);
      if (state.languageAffinity) setLanguageAffinity(state.languageAffinity);
      if (state.genreAffinity) setGenreAffinity(state.genreAffinity);
      if (state.playCounts) setPlayCounts(state.playCounts);
    });
    return () => {
      active = false;
    };
  }, []);

  const getCurrentSnapshot = useCallback((): MusicKKLocalSnapshot => {
    return {
      schemaVersion: SCHEMA_VERSION,
      updatedAtMs: Date.now(),
      displayName,
      region,
      preferredLanguages,
      favoriteArtists,
      preferredMoods,
      prioritizeLyrics,
      likedMap: Object.fromEntries(
        Object.entries(likedMap || {}).map(([id, track]) => [id, withoutPersistedProviderAudio(track)])
      ),
      likedTimestamps: likedTimestamps || {},
      playlists: (userPlaylists || []).map((playlist) => ({
        ...playlist,
        tracks: (playlist?.tracks || []).map(withoutPersistedProviderAudio),
      })),
      playlistUpdatedAtMs: playlistUpdatedAtMs || {},
      recentlyPlayed: (recentlyPlayed || []).slice(0, 20).map(withoutPersistedProviderAudio),
      artistAffinity: artistAffinity || {},
      languageAffinity: languageAffinity || {},
      genreAffinity: genreAffinity || {},
      playCounts: playCounts || {},
      listeningFeedback: Object.fromEntries(Object.entries(listeningFeedback || {}).slice(-1000)),
      playedTracks: Object.fromEntries(
        Object.entries(playedTracks || {}).map(([id, track]) => [id, withoutPersistedProviderAudio(track)])
      ),
      tasteResetActive,
      tasteLikedMap: Object.fromEntries(
        Object.entries(tasteLikedMap || {}).map(([id, track]) => [id, withoutPersistedProviderAudio(track)])
      ),
      tasteRecentTracks: (tasteRecentTracks || []).map(withoutPersistedProviderAudio),
      volume,
      quality,
      eqPreset,
      deletedPlaylistIds: deletedPlaylistIds || {},
      deletedLikedIds,
      followedArtists,
      deletedFollowedArtistIds,
    };
  }, [
    displayName,
    region,
    preferredLanguages,
    favoriteArtists,
    preferredMoods,
    prioritizeLyrics,
    likedMap,
    likedTimestamps,
    userPlaylists,
    playlistUpdatedAtMs,
    recentlyPlayed,
    artistAffinity,
    languageAffinity,
    genreAffinity,
    playCounts,
    listeningFeedback,
    playedTracks,
    tasteResetActive,
    tasteLikedMap,
    tasteRecentTracks,
    volume,
    quality,
    eqPreset,
    deletedPlaylistIds,
    deletedLikedIds,
    followedArtists,
    deletedFollowedArtistIds,
  ]);

  const applyCloudSnapshot = useCallback((snap: MusicKKLocalSnapshot) => {
    setDisplayName(snap.displayName || 'Listener');
    setRegion(snap.region || 'IN');
    setPreferredLanguages(snap.preferredLanguages || []);
    setFavoriteArtists(snap.favoriteArtists || []);
    setPreferredMoods(snap.preferredMoods || []);
    setPrioritizeLyrics(typeof snap.prioritizeLyrics === 'boolean' ? snap.prioritizeLyrics : true);
    setLikedMap(snap.likedMap || {});
    setLikedTimestamps(snap.likedTimestamps || {});
    setUserPlaylists(snap.playlists || []);
    setPlaylistUpdatedAtMs(snap.playlistUpdatedAtMs || {});
    setRecentlyPlayed(snap.recentlyPlayed || []);
    setArtistAffinity(snap.artistAffinity || {});
    setLanguageAffinity(snap.languageAffinity || {});
    setGenreAffinity(snap.genreAffinity || {});
    setPlayCounts(snap.playCounts || {});
    setListeningFeedback(snap.listeningFeedback || {});
    setPlayedTracks(snap.playedTracks || {});
    setTasteResetActive(Boolean(snap.tasteResetActive));
    setTasteLikedMap(snap.tasteLikedMap || {});
    setTasteRecentTracks(snap.tasteRecentTracks || []);
    if (typeof snap.volume === 'number') setVolume(snap.volume);
    if (snap.quality) setQuality(snap.quality);
    if (snap.eqPreset) setEqPreset(snap.eqPreset);
    setDeletedPlaylistIds(snap.deletedPlaylistIds || {});
    setDeletedLikedIds(snap.deletedLikedIds || {});
    setFollowedArtists(snap.followedArtists || {});
    setDeletedFollowedArtistIds(snap.deletedFollowedArtistIds || {});
  }, []);

  const cloudSync = useCloudSync({
    getCurrentSnapshot,
    applySnapshot: applyCloudSnapshot,
    onToast: showToast,
  });

  const didMountPersistRef = useRef(false);

  // Persist local snapshot and schedule cloud sync when authenticated
  useEffect(() => {
    const snap = getCurrentSnapshot();
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(snap));
    } catch {
      // Ignore storage quota issues
    }
    if (!didMountPersistRef.current) {
      didMountPersistRef.current = true;
      return;
    }
    cloudSync.scheduleSync('local-update');
  }, [getCurrentSnapshot, cloudSync.scheduleSync]);

  // Warm worldwide discovery in the background so the first Discover visit is not a cold fetch.
  const [globalTracks, setGlobalTracks] = useState<Track[]>([]);
  const [globalTracksLoaded, setGlobalTracksLoaded] = useState(false);
  const [globalTracksLoading, setGlobalTracksLoading] = useState(false);
  useEffect(() => {
    if (globalTracksLoaded) return;
    let cancelled = false;
    setGlobalTracksLoading(true);
    fetchPlayableDiscoveries('GLOBAL').then((tracks) => {
      if (cancelled) return;
      setGlobalTracks(tracks);
      setGlobalTracksLoaded(true);
    }).finally(() => {
      if (!cancelled) setGlobalTracksLoading(false);
    });
    return () => { cancelled = true; };
  }, [globalTracksLoaded]);

  // Fetch location-based tracks whenever region updates
  useEffect(() => {
    let cancelled = false;
    fetchPlayableDiscoveries(region).then((tracks) => {
      if (cancelled) return;
      // Keep tracks with missing lyric metadata discoverable; ranking handles the preference.
      setRegionalTracks(tracks);
    });
    return () => {
      cancelled = true;
    };
  }, [region]);

  const followedArtistNames = useMemo(
    () => Object.values(followedArtists || {}).map((artist) => artist?.name).filter(Boolean),
    [followedArtists]
  );

  const effectiveFavoriteArtists = useMemo(
    () => [...new Set([...favoriteArtists, ...followedArtistNames])],
    [favoriteArtists, followedArtistNames]
  );

  // Persistent Gemini AI track metadata cache (corrected sung language + junk flags)
  const [aiMetaCache, setAiMetaCache] = useState<Record<string, AiTrackMetaEntry>>(() =>
    loadAiTrackMetaCache()
  );
  const aiFilteredKeysRef = useRef<Set<string>>(new Set());

  // Build clean, artist-anchored discovery pools (artist discographies use fetchTracksByArtist
  // so homonym song titles never hijack artist picks, and Deezer/Apple preview tracks are
  // preserved since full playback streams are resolved on demand).
  useEffect(() => {
    let cancelled = false;
    const { genres: preferredGenres, moods: parsedMoods } = partitionPreferences(preferredMoods);
    const cleanLanguages = sanitizeLanguageSelection(preferredLanguages);
    const topHistoryArtists = Object.entries(artistAffinity || {})
      .filter(([, weight]) => Number.isFinite(weight) && weight > 0)
      .sort((a, b) => b[1] - a[1])
      .map(([name]) => name)
      .slice(0, 3);
    const activeFilterArtists =
      languageFilter !== 'All'
        ? (CLEAN_ARTISTS_BY_LANGUAGE[languageFilter] || []).slice(0, 3)
        : [];
    const artistAnchors = [
      ...new Set([...activeFilterArtists, ...effectiveFavoriteArtists, ...topHistoryArtists]),
    ].slice(0, 6);
    const artistKeySet = new Set(artistAnchors.map((name) => normalizeArtistNameKey(name)));

    const extraQueries = buildCleanDiscoveryQueries({
      region,
      preferredLanguages:
        languageFilter !== 'All'
          ? [...new Set([languageFilter, ...cleanLanguages])]
          : cleanLanguages,
      favoriteArtists: effectiveFavoriteArtists,
      preferredGenres,
      preferredMoods: parsedMoods,
      artistAffinity,
      maxQueries: 8,
    }).filter((query) => !artistKeySet.has(normalizeArtistNameKey(query)));

    if (!artistAnchors.length && !extraQueries.length) {
      setPersonalizedFeedTracks([]);
      return () => { cancelled = true; };
    }

    Promise.all([
      Promise.allSettled(
        artistAnchors.map((artistName) => fetchTracksByArtist(artistName, region, prioritizeLyrics))
      ),
      Promise.allSettled(
        extraQueries.slice(0, 4).map((query) => searchSongs(query, { region, prioritizeLyrics }))
      ),
    ]).then(([artistSettled, querySettled]) => {
      if (cancelled) return;
      const artistTracks = artistSettled.flatMap((result) =>
        result.status === 'fulfilled' ? result.value : []
      );
      const queryTracks = querySettled.flatMap((result) =>
        result.status === 'fulfilled' ? result.value.tracks : []
      );
      const combined = dedupeCanonicalTracks([...artistTracks, ...queryTracks]);
      const filtered = combined.filter((track) => {
        if (!track?.id || hiddenDiscoverSet.has(track.id)) return false;
        return isDiscoverPlayableTrack(track, { strictJunkFilter });
      });
      setPersonalizedFeedTracks(filtered.slice(0, 48));
    });

    return () => { cancelled = true; };
  }, [
    effectiveFavoriteArtists,
    preferredLanguages,
    preferredMoods,
    artistAffinity,
    region,
    languageFilter,
    prioritizeLyrics,
    strictJunkFilter,
    hiddenDiscoverSet,
  ]);

  // Background Gemini classification to verify sung languages & strip catalog junk
  useEffect(() => {
    const candidates = dedupeCanonicalTracks([
      ...personalizedFeedTracks,
      ...regionalTracks,
      ...globalTracks,
    ]);
    const uncached = candidates
      .filter((track) => {
        const key = buildTrackMetaCacheKey(track);
        return key && !aiMetaCache[key] && !aiFilteredKeysRef.current.has(key);
      })
      .slice(0, 36);

    if (!uncached.length) return;

    let cancelled = false;
    const timer = window.setTimeout(() => {
      if (cancelled) return;
      for (const track of uncached) {
        aiFilteredKeysRef.current.add(buildTrackMetaCacheKey(track));
      }
      filterTracksWithAi({
        tracks: uncached,
        favoriteArtists: effectiveFavoriteArtists,
        preferredLanguages,
        recentSample: recommendationRecentTracks,
      })
        .then((res) => {
          if (cancelled || !res.results.length) return;
          const byId = new Map(uncached.map((t) => [t.id, t]));
          const incoming = res.results
            .filter((item) => !res.fallback || item.isJunk)
            .map((item) => {
              const matched = byId.get(item.id);
              if (!matched) return null;
              return {
                key: buildTrackMetaCacheKey(matched),
                language: item.language,
                isJunk: item.isJunk,
              };
            })
            .filter((entry): entry is NonNullable<typeof entry> => Boolean(entry));
          if (!incoming.length) return;
          setAiMetaCache((prev) => {
            const next = mergeAiTrackMetaCache(prev, incoming);
            saveAiTrackMetaCache(next);
            return next;
          });
        })
        .catch(() => {
          // Deterministic junk & metadata filters remain active when AI is throttled/offline.
        });
    }, 450);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    personalizedFeedTracks,
    regionalTracks,
    globalTracks,
    aiMetaCache,
    effectiveFavoriteArtists,
    preferredLanguages,
    recommendationRecentTracks,
  ]);

  const verifiedPersonalizedTracks = useMemo(
    () =>
      applyAiTrackClassifications(personalizedFeedTracks, aiMetaCache, {
        dropJunk: strictJunkFilter,
      }),
    [personalizedFeedTracks, aiMetaCache, strictJunkFilter]
  );

  const verifiedRegionalTracks = useMemo(
    () =>
      applyAiTrackClassifications(regionalTracks, aiMetaCache, {
        dropJunk: strictJunkFilter,
      }),
    [regionalTracks, aiMetaCache, strictJunkFilter]
  );

  const verifiedGlobalTracks = useMemo(
    () =>
      applyAiTrackClassifications(globalTracks, aiMetaCache, {
        dropJunk: strictJunkFilter,
      }),
    [globalTracks, aiMetaCache, strictJunkFilter]
  );

  // Dynamic User-Based Recommendation Ranking
  const { recommendedTracks, recommendationReason } = useMemo(() => {
    const tasteProfile = buildTasteProfile({
      region,
      preferredLanguages,
      favoriteArtists: effectiveFavoriteArtists,
      preferredMoods,
      prioritizeLyrics,
      artistAffinity,
      languageAffinity,
      genreAffinity,
      playCounts,
      likedMap: recommendationLikedMap,
      recentlyPlayed: recommendationRecentTracks,
    });

    const combined = dedupeCanonicalTracks(
      [
        ...(verifiedPersonalizedTracks || []),
        ...Object.values(recommendationLikedMap || {}),
        ...(recommendationRecentTracks || []),
        ...(verifiedRegionalTracks || []),
        ...(verifiedGlobalTracks || []),
        ...SEED_TRACKS,
      ].filter((track) => {
        if (!track?.id || hiddenDiscoverSet.has(track.id)) return false;
        if (strictJunkFilter) return !isJunkTrack(track);
        return !isInstrumentalOrLowValueTrack(track);
      })
    );

    const curated = curateAIRecommendations(
      combined,
      Object.values(recommendationLikedMap || {}),
      recommendationRecentTracks || [],
      80,
      { preferredMoods, favoriteArtists: effectiveFavoriteArtists, preferredLanguages, genreAffinity, artistAffinity, playCounts, listeningFeedback },
    );
    const ranked = curated.map((item) => item.track);
    const strongestReason = curated.find((item) => item.confidence >= 0.25 && item.signals.length > 0)?.reason;
    const hasListeningHistory =
      Object.keys(recommendationLikedMap || {}).length > 0 ||
      (recommendationRecentTracks || []).length > 0 ||
      effectiveFavoriteArtists.length > 0;
    const recommendationReason = strongestReason
      || (hasListeningHistory
        ? 'Picked from your recent listening & saved favorites.'
        : 'MusicKK is exploring new sounds while learning from your listening.');

    return {
      recommendedTracks: ranked,
      recommendationReason,
    };
  }, [
    region,
    preferredLanguages,
    effectiveFavoriteArtists,
    preferredMoods,
    prioritizeLyrics,
    strictJunkFilter,
    hiddenDiscoverSet,
    artistAffinity,
    languageAffinity,
    genreAffinity,
    playCounts,
    listeningFeedback,
    recommendationLikedMap,
    recommendationRecentTracks,
    verifiedRegionalTracks,
    verifiedGlobalTracks,
    verifiedPersonalizedTracks,
  ]);

  const suggestionCandidates = useMemo(() => {
    const unique = new Map<string, Track>();
    for (const candidate of [
      ...(recommendedTracks || []),
      ...(verifiedPersonalizedTracks || []),
      ...(verifiedRegionalTracks || []),
      ...Object.values(recommendationLikedMap || {}),
      ...SEED_TRACKS,
    ]) {
      if (!candidate?.id || !candidate.name || !candidate.artist) continue;
      if (!unique.has(candidate.id)) unique.set(candidate.id, candidate);
    }
    return [...unique.values()];
  }, [recommendedTracks, verifiedPersonalizedTracks, verifiedRegionalTracks, recommendationLikedMap]);

  // Keep Discover's input identity stable across unrelated player/time updates.
  const discoverTracks = useMemo(
    () =>
      dedupeCanonicalTracks(
        [...verifiedRegionalTracks, ...verifiedPersonalizedTracks, ...recommendedTracks].filter((track) => {
          if (!track?.id || hiddenDiscoverSet.has(track.id)) return false;
          if (strictJunkFilter) return !isJunkTrack(track);
          return !isInstrumentalOrLowValueTrack(track);
        })
      ),
    [verifiedRegionalTracks, verifiedPersonalizedTracks, recommendedTracks, hiddenDiscoverSet, strictJunkFilter]
  );

  // Atomic navigation helper with Forward/Back history
  const navigateTo = useCallback(
    (
      view: ViewName,
      collection: CollectionTarget | null = null,
      artist: ArtistTarget | null = null
    ) => {
      setMobileMenuOpen(false);
      setExpandedPlayerOpen(false);
      setNavState((prev) => {
        const result = pushNavEntry(prev, { view, collection, artist });
        if (!result.changed) {
          mainScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
        } else {
          mainScrollRef.current?.scrollTo({ top: 0 });
        }
        return result.state;
      });
    },
    []
  );

  const handleGoBack = useCallback(() => {
    setMobileMenuOpen(false);
    setNavState((prev) => stepNavBack(prev));
  }, []);

  const handleGoForward = useCallback(() => {
    setMobileMenuOpen(false);
    setNavState((prev) => stepNavForward(prev));
  }, []);

  const loadAndPlayCandidate = useCallback(
    (idx: number, playSeq: number, onAllFailed: () => void, resumeAt = 0) => {
      const a1 = audioRef.current;
      const a2 = audioRef2.current;
      if (!a1 || !a2 || playSeq !== playbackSeqRef.current) return;
      if (idx >= candidateUrlsRef.current.length) {
        fadeCancelRef.current?.();
        fadeCancelRef.current = null;
        onAllFailed();
        return;
      }

      fadeCancelRef.current?.();
      fadeCancelRef.current = null;

      candidateIdxRef.current = idx;
      const url = candidateUrlsRef.current[idx];

      const outgoing = activeAudioSlotRef.current === 1 ? a1 : a2;
      const isBackgrounded = typeof document !== 'undefined' && document.hidden;
      const outgoingHasAudio = Boolean(outgoing.src) && outgoing.src !== SILENT_WAV_DATA_URI;
      const useCrossfadeSlot = shouldUseCrossfadeSlot({
        crossfadeSeconds: crossfadeSecondsRef.current,
        isBackgrounded,
        outgoingHasAudio,
        outgoingPaused: outgoing.paused,
      });
      // Reuse the single active unlocked <audio> element whenever crossfade is off or
      // the tab/app is backgrounded so mobile OS audio focus stays locked on the same element.
      const incoming = useCrossfadeSlot ? (activeAudioSlotRef.current === 1 ? a2 : a1) : outgoing;
      const candidateSlot: 1 | 2 = incoming === a1 ? 1 : 2;
      activeAudioSlotRef.current = candidateSlot;

      // Keep native HTMLAudioElement playback outside the Web Audio CORS security
      // boundary. Cross-origin media can play normally without CORS, but setting
      // crossOrigin='anonymous' and routing it through MediaElementAudioSourceNode
      // makes browsers output silence when the host omits Access-Control-Allow-Origin.
      incoming.removeAttribute('crossOrigin');
      incoming.src = url;
      const nextRate = playbackRateRef.current;
      const nextPreserve = preservesPitchRef.current;
      incoming.playbackRate = nextRate;
      incoming.defaultPlaybackRate = nextRate;
      const pitchAudio = incoming as HTMLAudioElement & {
        preservesPitch?: boolean;
        webkitPreservesPitch?: boolean;
      };
      if ('preservesPitch' in pitchAudio) pitchAudio.preservesPitch = nextPreserve;
      if ('webkitPreservesPitch' in pitchAudio) pitchAudio.webkitPreservesPitch = nextPreserve;
      if (resumeAt > 0) {
        const restorePosition = () => {
          if (playSeq !== playbackSeqRef.current || candidateIdxRef.current !== idx) return;
          try {
            const seekableEnd = Number.isFinite(incoming.duration) ? incoming.duration : resumeAt;
            incoming.currentTime = Math.max(0, Math.min(resumeAt, seekableEnd || resumeAt));
          } catch {
            // Some providers do not expose a seekable range immediately after metadata.
          }
        };
        incoming.addEventListener('loadedmetadata', restorePosition, { once: true });
      }
      const initialTargetVol = Math.max(0, Math.min(1, volumeRef.current / 100));
      // Only start at volume 0 when actively crossfading in the foreground.
      incoming.volume = useCrossfadeSlot ? 0 : initialTargetVol;
      incoming.muted = initialTargetVol === 0;

      // Some hosts leave a media request stalled without firing an error.
      // Advance only if this candidate is still active and playback never began.
      let candidateFailed = false;
      let hasStartedPlaying = false;
      let startupTimer = 0;
      let stallTimer = 0;
      const clearCandidateWatch = () => {
        if (startupTimer) window.clearTimeout(startupTimer);
        if (stallTimer) window.clearTimeout(stallTimer);
        incoming.removeEventListener('playing', onCandidatePlaying);
        incoming.removeEventListener('error', onCandidateError);
        incoming.removeEventListener('waiting', onCandidateWaiting);
        incoming.removeEventListener('stalled', onCandidateWaiting);
      };
      const onCandidatePlaying = () => {
        hasStartedPlaying = true;
        autoSkipStreakRef.current = 0;
        if (startupTimer) window.clearTimeout(startupTimer);
        if (stallTimer) window.clearTimeout(stallTimer);
        startupTimer = 0;
        stallTimer = 0;
        setIsPlaying(true);
        // Keep listening after startup: seeking can emit waiting/stalled followed by
        // playing. That resumed playing event must cancel the stall-recovery timer.
      };
      const onCandidateWaiting = () => {
        // A stream can begin successfully and then stall indefinitely. Give it
        // a recovery window, then move to the next verified source if it stays stuck.
        if (!hasStartedPlaying || candidateFailed || stallTimer) return;
        stallTimer = window.setTimeout(() => {
          stallTimer = 0;
          onCandidateError();
        }, 12_000);
      };
      const onCandidateError = () => {
        if (candidateFailed) return;
        candidateFailed = true;
        clearCandidateWatch();
        if (playSeq !== playbackSeqRef.current) return;
        incoming.pause();
        const resumePosition = Math.max(
          Number.isFinite(incoming.currentTime) ? incoming.currentTime : 0,
          currentTimeRef.current || 0
        );
        if (useCrossfadeSlot) {
          incoming.removeAttribute('src');
          incoming.load();
        }
        loadAndPlayCandidate(idx + 1, playSeq, onAllFailed, resumePosition);
      };
      incoming.addEventListener('playing', onCandidatePlaying);
      incoming.addEventListener('error', onCandidateError, { once: true });
      incoming.addEventListener('waiting', onCandidateWaiting);
      incoming.addEventListener('stalled', onCandidateWaiting);
      startupTimer = window.setTimeout(() => {
        if (
          playSeq !== playbackSeqRef.current ||
          activeAudioSlotRef.current !== candidateSlot ||
          candidateIdxRef.current !== idx
        ) {
          clearCandidateWatch();
          return;
        }
        // A fulfilled play() promise does not guarantee that audio ever reaches
        // the playing state (some providers stall indefinitely). Fail over unless
        // the browser emitted a real playing event.
        if (!hasStartedPlaying) onCandidateError();
        else clearCandidateWatch();
      }, 12_000);

      incoming.play().then(() => {
        if (
          candidateFailed ||
          playSeq !== playbackSeqRef.current ||
          activeAudioSlotRef.current !== candidateSlot ||
          incoming.getAttribute('src') !== url
        ) return;

        const targetVol = Math.max(0, Math.min(1, volumeRef.current / 100));
        const shouldCrossfadeNow =
          useCrossfadeSlot &&
          !(typeof document !== 'undefined' && document.hidden) &&
          outgoing !== incoming &&
          Boolean(outgoing.src) &&
          outgoing.src !== SILENT_WAV_DATA_URI &&
          !outgoing.paused;

        if (!shouldCrossfadeNow) {
          incoming.volume = targetVol;
          incoming.muted = targetVol === 0;
          if (outgoing !== incoming) {
            try {
              outgoing.pause();
              outgoing.removeAttribute('src');
              outgoing.load();
            } catch {}
          }
          return;
        }

        const fadeDurationMs = crossfadeSecondsRef.current * 1000;
        const fadeStart = performance.now();
        const outgoingStartVol = Math.max(0, Math.min(1, outgoing.volume || targetVol));
        incoming.volume = 0;
        incoming.muted = targetVol === 0;
        let fadeCancelled = false;
        let fadeTimer = 0;
        const stopFade = () => {
          if (fadeCancelled) return;
          fadeCancelled = true;
          if (fadeTimer) window.clearInterval(fadeTimer);
          const finalVol = Math.max(0, Math.min(1, volumeRef.current / 100));
          incoming.volume = finalVol;
          incoming.muted = finalVol === 0;
          try {
            outgoing.pause();
            outgoing.removeAttribute('src');
            outgoing.load();
          } catch {}
          if (fadeCancelRef.current === stopFade) fadeCancelRef.current = null;
        };
        fadeCancelRef.current = stopFade;
        const tickFade = () => {
          if (
            fadeCancelled ||
            playSeq !== playbackSeqRef.current ||
            activeAudioSlotRef.current !== candidateSlot ||
            (typeof document !== 'undefined' && document.hidden)
          ) {
            stopFade();
            return;
          }
          const progress = Math.min(1, Math.max(0, (performance.now() - fadeStart) / fadeDurationMs));
          const liveTargetVol = Math.max(0, Math.min(1, volumeRef.current / 100));
          incoming.volume = liveTargetVol * progress;
          incoming.muted = liveTargetVol === 0;
          outgoing.volume = outgoingStartVol * (1 - progress);
          if (progress >= 1) {
            stopFade();
          }
        };
        // Use setInterval instead of requestAnimationFrame so fades never stall when backgrounded.
        fadeTimer = window.setInterval(tickFade, 40);
      }).catch(() => {
        if (!candidateFailed) onCandidateError();
      });
    },
    []
  );

  // Immediately finish any active crossfade when the tab/app moves to the background.
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const onVisibilityChange = () => {
      if (document.hidden && fadeCancelRef.current) {
        fadeCancelRef.current();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, []);

  // Sync initial volume & cleanup both audio slots on unmount
  useEffect(() => {
    const a1 = audioRef.current;
    const a2 = audioRef2.current;
    if (a1) a1.volume = volume / 100;
    if (a2) a2.volume = volume / 100;
    return () => {
      fadeCancelRef.current?.();
      fadeCancelRef.current = null;
      a1?.pause();
      a2?.pause();
      try {
        ytPlayerRef.current?.pauseVideo?.();
      } catch {}
      audioEngine.stopSynthLoop();
    };
  }, []);

  // Initialize invisible YouTube background player for zero-preview full-length studio tracks
  useEffect(() => {
    const initYt = () => {
      if (!window.YT || !window.YT.Player) return;
      if (ytPlayerRef.current) return;
      try {
        ytPlayerRef.current = new window.YT.Player('harmonia-bg-yt-player', {
          height: '200',
          width: '200',
          videoId: 'J7p4bzqLvCw',
          playerVars: {
            autoplay: 0,
            controls: 0,
            disablekb: 1,
            fs: 0,
            playsinline: 1,
            rel: 0,
          },
          events: {
            onReady: (event: any) => {
              isYtReadyRef.current = true;
              try {
                event.target.setVolume(volume);
                if (volume === 0) event.target.mute();
                if (pendingYtVideoIdRef.current) {
                  const vid = pendingYtVideoIdRef.current;
                  pendingYtVideoIdRef.current = null;
                  event.target.loadVideoById(vid);
                  event.target.playVideo();
                  setIsPlaying(true);
                }
              } catch {}
            },
            onStateChange: (event: any) => {
              const state = event.data;
              // The hidden YouTube player is initialized with a placeholder video.
              // Its ENDED event must never advance a track playing on the native audio engine.
              if (activeEngineRef.current !== 'yt') return;
              if (state === 0) {
                const endedTrack = currentTrackRef.current;
                if (endedTrack?.id) recordListeningFeedback(endedTrack.id, 'completion');
                advanceTrackRef.current(1, true);
              } else if (state === 1) {
                setIsPlaying(true);
              }
            },
            onError: (event: any) => {
              // Error 150/101 means this video cannot be embedded. Never retry the
              // same YouTube ID; refresh independent audio providers instead.
              if (activeEngineRef.current !== 'yt') return;
              const errorCode = Number(event?.data) || 0;
              const cur =
                resolvedPlaybackTrackRef.current?.id === currentTrackRef.current?.id
                  ? resolvedPlaybackTrackRef.current
                  : currentTrackRef.current;
              if (!cur) return;

              // A verified result can still reject embedding (101/150) or be unavailable.
              // Try the next independently matched video before refreshing audio providers.
              const nextYoutubeId = (cur.youtubeAlternates || []).find(
                (candidate) => Boolean(candidate) && candidate !== cur.youtubeId
              );
              if (nextYoutubeId && ytPlayerRef.current) {
                const remainingYoutubeIds = (cur.youtubeAlternates || []).filter(
                  (candidate) => candidate !== nextYoutubeId && candidate !== cur.youtubeId
                );
                const nextTrack = {
                  ...cur,
                  youtubeId: nextYoutubeId,
                  youtubeAlternates: remainingYoutubeIds,
                };
                currentTrackRef.current = nextTrack;
                resolvedPlaybackTrackRef.current = nextTrack;
                setQueue((prev) => prev.map((item) => item.id === cur.id ? nextTrack : item));
                try {
                  ytPlayerRef.current.loadVideoById(nextYoutubeId);
                  ytPlayerRef.current.playVideo();
                  setIsPlaying(true);
                  return;
                } catch {
                  // Continue to independent audio fallback below.
                }
              }

              const playRefreshedAudio = (failedUrls: Set<string>) => {
                resolveTrackStreams(cur, { forceRefresh: true })
                  .then((refreshed) => {
                    if (!refreshed || cur.id !== currentTrackRef.current?.id) return;
                    const refreshedTrack = {
                      ...cur,
                      ...refreshed,
                      alternates: refreshed.alternates || [],
                    } as Track;
                    currentTrackRef.current = refreshedTrack;
                    resolvedPlaybackTrackRef.current = refreshedTrack;
                    setQueue((prev) =>
                      prev.map((item) =>
                        item.id === cur.id
                          ? {
                              ...item,
                              streamUrls: refreshed.streamUrls || item.streamUrls,
                              previewUrl: refreshed.previewUrl || item.previewUrl,
                              alternates: refreshed.alternates || [],
                              youtubeId: refreshed.youtubeId || item.youtubeId,
                              youtubeAlternates: refreshed.youtubeAlternates || item.youtubeAlternates,
                              sourceProvider: refreshed.sourceProvider || item.sourceProvider,
                              sourceAvailability: refreshed.sourceAvailability || item.sourceAvailability,
                              sourcePageUrl: refreshed.sourcePageUrl || item.sourcePageUrl,
                              sourceLicense: refreshed.sourceLicense || item.sourceLicense,
                              offlineAvailable: typeof refreshed.offlineAvailable === 'boolean'
                                ? refreshed.offlineAvailable
                                : item.offlineAvailable,
                            } as Track
                          : item
                      )
                    );
                    const fresh = buildStreamCandidates(
                      refreshedTrack,
                      quality,
                      refreshed.alternates || []
                    ).filter((url) => !failedUrls.has(url));
                    if (!fresh.length) {
                      setIsPlaying(false);
                      showToast(
                        `YouTube error ${errorCode || 'unknown'}; no independent audio source is currently playable.`
                      );
                      return;
                    }
                    activeEngineRef.current = 'audio';
                    candidateFailureRef.current = () => {
                      setIsPlaying(false);
                      showToast('All refreshed audio sources failed. Try again later.');
                    };
                    candidateUrlsRef.current = fresh;
                    loadAndPlayCandidate(0, playbackSeqRef.current, candidateFailureRef.current);
                  })
                  .catch(() => {
                    setIsPlaying(false);
                    showToast('YouTube is unavailable and audio sources could not be refreshed.');
                  });
              };

              const candidates = buildStreamCandidates(cur, quality);
              const failed = new Set(candidates);
              if (candidates.length) {
                activeEngineRef.current = 'audio';
                candidateFailureRef.current = () => playRefreshedAudio(failed);
                candidateUrlsRef.current = candidates;
                loadAndPlayCandidate(0, playbackSeqRef.current, candidateFailureRef.current);
              } else {
                activeEngineRef.current = 'audio';
                playRefreshedAudio(failed);
              }
            },
          },
        });
      } catch {}
    };

    if (window.YT && window.YT.Player) {
      initYt();
    } else {
      const prev = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        if (typeof prev === 'function') prev();
        initYt();
      };
    }
  }, [loadAndPlayCandidate, quality, volume]);

  // Pre-resolve current + next track FULL stream URLs so Play / Next starts instantaneously
  useEffect(() => {
    const targets = [queue[currentIndex] || currentTrack, queue[currentIndex + 1]].filter(
      (t): t is Track => Boolean(t && !hasFullPlaybackSource(t))
    );
    if (!targets.length) return;
    let cancelled = false;
    targets.forEach((target) => {
      resolveTrackStreams(target).then((resolved) => {
        if (cancelled) return;
        if (
          (resolved.streamUrls && Object.keys(resolved.streamUrls).length > 0) ||
          resolved.previewUrl
        ) {
          setQueue((prev) =>
            prev.map((qItem) =>
              qItem.id === target.id && !hasFullPlaybackSource(qItem)
                ? {
                    ...qItem,
                    streamUrls: resolved.streamUrls || qItem.streamUrls,
                    previewUrl: resolved.previewUrl || qItem.previewUrl,
                    sourceProvider: resolved.sourceProvider || qItem.sourceProvider,
                    sourceAvailability: resolved.sourceAvailability || qItem.sourceAvailability,
                    sourcePageUrl: resolved.sourcePageUrl || qItem.sourcePageUrl,
                    sourceLicense: resolved.sourceLicense || qItem.sourceLicense,
                    offlineAvailable: typeof resolved.offlineAvailable === 'boolean'
                      ? resolved.offlineAvailable
                      : qItem.offlineAvailable,
                    youtubeAlternates: resolved.youtubeAlternates || qItem.youtubeAlternates,
                  }
                : qItem
            )
          );
        }
      });
    });
    return () => {
      cancelled = true;
    };
  }, [currentTrack?.id, currentIndex, quality]);

  useEffect(() => {
    [audioRef.current, audioRef2.current].forEach((audio) => {
      if (audio) {
        audio.volume = volume / 100;
        audio.muted = volume === 0;
      }
    });
    if (ytPlayerRef.current) {
      try {
        ytPlayerRef.current.setVolume?.(volume);
        if (volume === 0) ytPlayerRef.current.mute?.();
        else ytPlayerRef.current.unMute?.();
      } catch {}
    }
    audioEngine.setVolume(volume / 100);
  }, [volume]);

  useEffect(() => {
    [audioRef.current, audioRef2.current].forEach((audio) => {
      if (!audio) return;
      audio.playbackRate = playbackRate;
      audio.defaultPlaybackRate = playbackRate;
      const pitchAudio = audio as HTMLAudioElement & {
        preservesPitch?: boolean;
        webkitPreservesPitch?: boolean;
      };
      if ('preservesPitch' in pitchAudio) pitchAudio.preservesPitch = preservesPitch;
      if ('webkitPreservesPitch' in pitchAudio) pitchAudio.webkitPreservesPitch = preservesPitch;
    });
  }, [playbackRate, preservesPitch]);

  useEffect(() => {
    audioEngine.applyEqPreset(eqPreset);
  }, [eqPreset]);

  // Sleep Timer countdown
  useEffect(() => {
    if (sleepMinutesLeft === null) return;
    if (sleepMinutesLeft <= 0) {
      setIsPlaying(false);
      audioRef.current?.pause();
      audioRef2.current?.pause();
      try {
        ytPlayerRef.current?.pauseVideo?.();
      } catch {}
      audioEngine.stopSynthLoop();
      setSleepMinutesLeft(null);
      showToast('Sleep timer ended — playback paused.');
      return;
    }
    const timer = window.setTimeout(() => {
      setSleepMinutesLeft((m) => (m !== null ? m - 1 : null));
    }, 60_000);
    return () => window.clearTimeout(timer);
  }, [sleepMinutesLeft, showToast]);

  // Fetch synced lyrics whenever current track changes
  useEffect(() => {
    if (!currentTrack) {
      setLyrics([]);
      setLyricsSynced(false);
      return;
    }
    if (currentTrack.lyrics?.length) {
      setLyrics(currentTrack.lyrics);
      setLyricsSynced(true);
    } else {
      setLyrics([]);
      setLyricsSynced(false);
    }

    let cancelled = false;
    fetchTrackLyrics(currentTrack).then((res) => {
      if (cancelled || !res.lines.length) return;
      if (currentTrack.lyrics?.length && !res.synced) return;
      setLyrics(res.lines);
      setLyricsSynced(res.synced);
    });
    return () => {
      cancelled = true;
    };
  }, [currentTrack?.id]);

  // Dual-Engine Playback: Native <audio> (JioSaavn 320k) + Invisible YouTube Studio Engine (Full Length)
  const startTrackPlayback = useCallback(
    (track: Track, options?: { isAutoAdvance?: boolean }) => {
      const isAutoAdvance = Boolean(options?.isAutoAdvance);
      if (!isAutoAdvance) autoSkipStreakRef.current = 0;
      const audio = activeAudioSlotRef.current === 1 ? audioRef.current : audioRef2.current;
      const playSeq = ++playbackSeqRef.current;
      fadeCancelRef.current?.();
      fadeCancelRef.current = null;
      const isBackgrounded = typeof document !== 'undefined' && document.hidden;
      const shouldKeepOutgoingForFade =
        crossfadeSecondsRef.current > 0 && !isBackgrounded && hasFullAudioStream(track);
      const outgoingSlot = activeAudioSlotRef.current === 1 ? audioRef.current : audioRef2.current;
      // Only clear the INACTIVE slot here; wiping the active slot with removeAttribute('src')
      // + load() drops OS audio focus during background track switches on mobile WebViews.
      [audioRef.current, audioRef2.current].forEach((slot) => {
        if (!slot || slot === outgoingSlot) return;
        slot.pause();
        slot.removeAttribute('src');
        slot.load();
      });
      if (!shouldKeepOutgoingForFade && outgoingSlot && !hasFullAudioStream(track)) {
        outgoingSlot.pause();
      }
      // Keep the active track ref in sync immediately; React state updates below are async.
      // YouTube can fail before the queue update effect runs, and its fallback needs this
      // track's freshly resolved preview/alternate URLs.
      currentTrackRef.current = track;
      resolvedPlaybackTrackRef.current = track;
      audioEngine.stopSynthLoop();
      usingSynthRef.current = false;

      // Update local affinity + recently played + backend event
      setRecentlyPlayed((prev) => [track, ...prev.filter((t) => t.id !== track.id)].slice(0, 20));
      if (tasteResetActive) {
        setTasteRecentTracks((prev) => [track, ...prev.filter((item) => item.id !== track.id)].slice(0, 20));
      }
      setPlayCounts((prev) => ({ ...prev, [track.id]: (prev[track.id] || 0) + 1 }));
      setPlayedTracks((prev) => ({ ...prev, [track.id]: track }));
      const primaryArtist = track.artist.split(',')[0]?.trim();
      if (primaryArtist) {
        setArtistAffinity((prev) => ({
          ...prev,
          [primaryArtist]: (prev[primaryArtist] || 0) + 1,
        }));
      }
      if (track.language && track.language !== 'Other') {
        const lang = track.language;
        setLanguageAffinity((prev) => ({ ...prev, [lang]: (prev[lang] || 0) + 1 }));
      }
      if (track.genre) {
        const genre = track.genre.split(',')[0].trim();
        if (genre) setGenreAffinity((prev) => ({ ...prev, [genre]: (prev[genre] || 0) + 1 }));
      }
      sendUserEvent({ type: 'play', track }).then((nextState) => {
        if (nextState) {
          setArtistAffinity(nextState.artistAffinity);
          setLanguageAffinity(nextState.languageAffinity);
          setGenreAffinity(nextState.genreAffinity);
          setPlayCounts(nextState.playCounts);
        }
      });

      setCurrentTime(0);
      currentTimeRef.current = 0;
      lastProgressUiUpdateRef.current = 0;
      synthTimeRef.current = 0;
      setDuration(track.duration || 200);
      // Do not label a native track as playing until the active media element
      // emits its actual playing event. YouTube paths set this when started.
      setIsPlaying(false);

      let didForceRefresh = false;
      const playNativeAudioCandidates = (urls: string[]) => {
        if (playSeq !== playbackSeqRef.current || !audio) return;
        activeEngineRef.current = 'audio';
        try {
          ytPlayerRef.current?.pauseVideo?.();
        } catch {}
        candidateUrlsRef.current = urls;
        candidateIdxRef.current = 0;
        const handleUnplayableTrack = (message: string) => {
          if (playSeq !== playbackSeqRef.current) return;
          if (isAutoAdvance && autoSkipStreakRef.current < 3) {
            autoSkipStreakRef.current += 1;
            showToast(`Skipped "${track.name}" — trying next track`);
            window.setTimeout(() => {
              if (playSeq === playbackSeqRef.current) {
                advanceTrackRef.current(1, true);
              }
            }, 0);
            return;
          }
          setIsPlaying(false);
          showToast(message);
        };
        if (!urls.length) {
          handleUnplayableTrack(`No playable audio source found for "${track.name}" — try another track`);
          return;
        }
        usingSynthRef.current = false;
        const onCandidatesExhausted = () => {
          if (playSeq !== playbackSeqRef.current) return;
          if (didForceRefresh) {
            handleUnplayableTrack('No playable audio source found for this track');
            return;
          }
          didForceRefresh = true;
          const failedUrls = new Set(urls);
          resolveTrackStreams(track, { forceRefresh: true }).then((refreshed) => {
            if (playSeq !== playbackSeqRef.current) return;
            const refreshedTrack = {
              ...track,
              ...refreshed,
              alternates: refreshed.alternates || [],
            } as Track;
            currentTrackRef.current = refreshedTrack;
            resolvedPlaybackTrackRef.current = refreshedTrack;
            setQueue((prev) =>
              prev.map((item) =>
                item.id === track.id
                  ? {
                      ...item,
                      streamUrls: refreshed.streamUrls,
                      previewUrl: refreshed.previewUrl,
                      youtubeId: refreshed.youtubeId,
                      sourceProvider: refreshed.sourceProvider || item.sourceProvider,
                      sourceAvailability: refreshed.sourceAvailability || item.sourceAvailability,
                      sourcePageUrl: refreshed.sourcePageUrl || item.sourcePageUrl,
                      sourceLicense: refreshed.sourceLicense || item.sourceLicense,
                      offlineAvailable: typeof refreshed.offlineAvailable === 'boolean'
                        ? refreshed.offlineAvailable
                        : item.offlineAvailable,
                    }
                  : item
              )
            );
            const { full, preview } = partitionStreamCandidates(
              refreshedTrack,
              quality,
              refreshed.alternates || [],
              apiUrl
            );
            const freshFull = full.filter((url) => !failedUrls.has(url));
            const freshPreview = preview.filter((url) => !failedUrls.has(url));
            if (freshFull.length) {
              playNativeAudioCandidates(freshFull);
            } else if (freshPreview.length) {
              showToast(`Playing 30s preview · ${refreshedTrack.sourceProvider || 'Catalogue'}`);
              playNativeAudioCandidates(freshPreview);
            } else {
              handleUnplayableTrack('No playable audio source found for this track');
            }
          }).catch(() => {
            if (playSeq === playbackSeqRef.current) {
              handleUnplayableTrack('No playable audio source found for this track');
            }
          });
        };
        candidateFailureRef.current = onCandidatesExhausted;
        loadAndPlayCandidate(0, playSeq, onCandidatesExhausted);
      };


      const startOnlinePlayback = () => {
        if (playSeq !== playbackSeqRef.current) return;
        // 1. Direct full-length audio stream (e.g. JioSaavn 320k or Audius verified)
        if (hasFullAudioStream(track)) {
          const fullCandidates = buildStreamCandidates(track, quality);
          if (fullCandidates.length > 0) {
            playNativeAudioCandidates(fullCandidates);
            return;
          }
        }

        // Preserve the user gesture while authorized audio sources resolve.
        if (audio) {
          audio.src = SILENT_WAV_DATA_URI;
          audio.play().catch(() => {});
        }

        resolveTrackStreams(track).then((resolved) => {
          if (playSeq !== playbackSeqRef.current) return;
          const resolvedTrack = {
            ...track,
            ...resolved,
            alternates: resolved.alternates || [],
          } as Track;
          if (
            (resolved.streamUrls && Object.keys(resolved.streamUrls).length > 0) ||
            resolved.previewUrl
          ) {
            // Keep the resolved track in sync before native audio starts.
            currentTrackRef.current = resolvedTrack;
            resolvedPlaybackTrackRef.current = resolvedTrack;
            setQueue((prev) =>
              prev.map((qItem) =>
                qItem.id === track.id
                  ? {
                      ...qItem,
                      streamUrls: resolved.streamUrls || qItem.streamUrls,
                      previewUrl: resolved.previewUrl || qItem.previewUrl,
                      sourceProvider: resolved.sourceProvider || qItem.sourceProvider,
                      sourceAvailability: resolved.sourceAvailability || qItem.sourceAvailability,
                      sourcePageUrl: resolved.sourcePageUrl || qItem.sourcePageUrl,
                      sourceLicense: resolved.sourceLicense || qItem.sourceLicense,
                      offlineAvailable: typeof resolved.offlineAvailable === 'boolean'
                        ? resolved.offlineAvailable
                        : qItem.offlineAvailable,
                    }
                  : qItem
              )
            );
          }

          const { full, preview } = partitionStreamCandidates(
            resolvedTrack,
            quality,
            resolved.alternates || [],
            apiUrl
          );
          if (full.length > 0) {
            playNativeAudioCandidates(full);
          } else if (preview.length > 0) {
            showToast(`Playing 30s preview · ${resolvedTrack.sourceProvider || 'Catalogue'}`);
            playNativeAudioCandidates(preview);
          } else {
            playNativeAudioCandidates([]);
          }
        }).catch(() => {
          if (playSeq !== playbackSeqRef.current) return;
          const fallbackPreview = buildStreamCandidates(track, quality, [], true);
          if (fallbackPreview.length > 0) {
            showToast(`Playing 30s preview · ${track.sourceProvider || 'Catalogue'}`);
            playNativeAudioCandidates(fallbackPreview);
            return;
          }
          setIsPlaying(false);
          showToast('Could not resolve an authorized audio source for this recording. Try another match.');
        });
      };

      if (downloadedIds.has(track.id)) {
        if (audio) {
          audio.src = SILENT_WAV_DATA_URI;
          audio.play().catch(() => {});
        }
        getOfflineAudioUrl(track.id)
          .then((offlineUrl) => {
            if (playSeq !== playbackSeqRef.current) return;
            if (offlineUrl) {
              playNativeAudioCandidates([offlineUrl]);
            } else {
              startOnlinePlayback();
            }
          })
          .catch(() => {
            if (playSeq === playbackSeqRef.current) startOnlinePlayback();
          });
        return;
      }

      startOnlinePlayback();
    },
    [downloadedIds, quality, showToast, loadAndPlayCandidate, volume, tasteResetActive]
  );

  const playTrackList = useCallback(
    (tracks: Track[], startIndex: number, useShuffle = false) => {
      if (!tracks.length) return;
      const safeIndex = Math.max(0, Math.min(tracks.length - 1, startIndex));
      const shouldShuffle = useShuffle || shuffle;
      shuffleHistoryRef.current = [];
      shuffleFutureRef.current = shouldShuffle
        ? createShuffleBag(tracks, tracks[safeIndex]?.id)
        : [];
      setShuffle(shouldShuffle);
      setQueue(tracks);
      setCurrentIndex(safeIndex);
      startTrackPlayback(tracks[safeIndex]);
    },
    [startTrackPlayback, shuffle]
  );

  const handleToggleShuffle = useCallback(() => {
    if (shuffle) {
      shuffleHistoryRef.current = [];
      shuffleFutureRef.current = [];
      setShuffle(false);
      showToast('Shuffle off');
      return;
    }
    shuffleHistoryRef.current = [];
    shuffleFutureRef.current = createShuffleBag(queue, currentTrack?.id);
    setShuffle(true);
    showToast('Shuffle on — no repeats until the queue cycles');
  }, [shuffle, queue, currentTrack?.id, showToast]);

  const advanceTrack = useCallback(
    (direction: 1 | -1, autoAdvance: boolean) => {
      let nextIdx: number | null;
      const currentTrackForFeedback = queue[currentIndex];
      const currentId = currentTrackForFeedback?.id;
      if (direction === 1 && !autoAdvance && currentTrackForFeedback) {
        const totalDuration = duration || currentTrackForFeedback.duration || 0;
        if (totalDuration > 0 && currentTimeRef.current / totalDuration < 0.65) {
          recordListeningFeedback(currentTrackForFeedback.id, 'skip');
        }
      }

      if (shuffle && queue.length > 1) {
        if (autoAdvance && direction === 1 && repeatMode === 2) {
          nextIdx = currentIndex;
        } else if (direction === -1) {
          let previousId: string | undefined;
          while (shuffleHistoryRef.current.length && !previousId) {
            const candidate = shuffleHistoryRef.current.pop()!;
            if (queue.some((item) => item.id === candidate)) previousId = candidate;
          }
          if (previousId) {
            if (currentId) shuffleFutureRef.current.unshift(currentId);
            nextIdx = queue.findIndex((item) => item.id === previousId);
          } else {
            nextIdx = resolveNextTrackIndex({
              queueLength: queue.length, currentIndex, direction,
              shuffle: false, repeatMode, autoAdvance: false,
            });
            // If shuffle was enabled mid-queue, make the manually selected
            // previous track part of history so Next returns to this track.
            if (nextIdx !== null && currentId) shuffleFutureRef.current.unshift(currentId);
          }
        } else {
          let nextId: string | undefined;
          while (shuffleFutureRef.current.length && !nextId) {
            const candidate = shuffleFutureRef.current.shift()!;
            if (candidate !== currentId && queue.some((item) => item.id === candidate)) {
              nextId = candidate;
            }
          }
          if (!nextId && (repeatMode === 1 || !autoAdvance)) {
            shuffleFutureRef.current = createShuffleBag(queue, currentId);
            nextId = shuffleFutureRef.current.shift();
          }
          if (nextId) {
            if (currentId) shuffleHistoryRef.current.push(currentId);
            nextIdx = queue.findIndex((item) => item.id === nextId);
          } else {
            nextIdx = null;
          }
        }
      } else {
        nextIdx = resolveNextTrackIndex({
          queueLength: queue.length,
          currentIndex,
          direction,
          shuffle: false,
          repeatMode,
          autoAdvance,
        });
      }

      if (nextIdx === null || nextIdx < 0) {
        if (autoAdvance && autoRadioEnabled && currentTrackForFeedback && !autoRadioFetchingRef.current) {
          autoRadioFetchingRef.current = true;
          const seed = currentTrackForFeedback;
          const existingQueue = queue.slice();
          void fetchAiRadio({
            seedTrack: seed,
            region,
            exclude: existingQueue,
            count: 6,
          })
            .then((radio) => {
              if (radio.tracks.length > 0) {
                const startAt = existingQueue.length;
                setQueue((prev) => [...prev, ...radio.tracks]);
                setCurrentIndex(startAt);
                startTrackPlayback(radio.tracks[0]);
                showToast(`AI Radio · ${radio.stationName}`);
              } else {
                setIsPlaying(false);
              }
            })
            .catch(() => {
              const fallbackNext = recommendedTracks.find(
                (t) => !existingQueue.some((q) => q.id === t.id)
              );
              if (fallbackNext) {
                const startAt = existingQueue.length;
                setQueue((prev) => [...prev, fallbackNext]);
                setCurrentIndex(startAt);
                startTrackPlayback(fallbackNext);
              } else {
                setIsPlaying(false);
              }
            })
            .finally(() => {
              autoRadioFetchingRef.current = false;
            });
          return;
        }
        setIsPlaying(false);
        audioRef.current?.pause();
        audioRef2.current?.pause();
        try {
          ytPlayerRef.current?.pauseVideo?.();
        } catch {}
        audioEngine.stopSynthLoop();
        return;
      }
      const prevIndex = currentIndex;
      const prevTrack = queue[prevIndex];
      setCurrentIndex(nextIdx);
      const nextTrack = queue[nextIdx];
      if (nextTrack) {
        startTrackPlayback(nextTrack, { isAutoAdvance: autoAdvance });
        if (direction === 1 && !autoAdvance && prevTrack && nextIdx !== prevIndex && queue.length > 1) {
          showToast(`Skipped "${prevTrack.name}"`, {
            label: 'Undo',
            onAction: () => {
              setCurrentIndex(prevIndex);
              startTrackPlayback(prevTrack);
            },
          });
        }
      }
    },
    [queue, currentIndex, shuffle, repeatMode, startTrackPlayback, duration, recordListeningFeedback, autoRadioEnabled, region, recommendedTracks, showToast]
  );
  advanceTrackRef.current = advanceTrack;

  // External streams remain native HTMLAudioElements. Routing cross-origin media
  // through Web Audio can silently mute playback when a provider omits CORS headers.
  // Keep the shared Web Audio graph for generated audio/visualisation only.

  // Listen to both crossfade slots permanently via refs so React re-renders never
  // detach the `ended` listener mid-song during background playback.
  useEffect(() => {
    const audios = [audioRef.current, audioRef2.current].filter(
      (audio): audio is HTMLAudioElement => Boolean(audio)
    );
    if (!audios.length) return;

    const isActiveAudio = (audio: HTMLAudioElement) =>
      activeAudioSlotRef.current === (audio === audioRef.current ? 1 : 2);

    const cleanups = audios.map((audio) => {
      const onTime = () => {
        if (activeEngineRef.current !== 'audio' || !isActiveAudio(audio)) return;
        if (audio.src === SILENT_WAV_DATA_URI) return;
        if (Number.isFinite(audio.currentTime)) {
          // Keep an exact playback position for recovery/Media Session, but avoid
          // re-rendering the entire app for every native timeupdate event.
          currentTimeRef.current = audio.currentTime;
          const now = Date.now();
          if (now - lastProgressUiUpdateRef.current >= (expandedPlayerOpenRef.current || activeViewRef.current === 'lyrics' ? 250 : 1000)) {
            lastProgressUiUpdateRef.current = now;
            setCurrentTime(audio.currentTime);
          }
          if (Number.isFinite(audio.duration) && audio.duration > 0) setDuration(audio.duration);
        }
      };
      const onEnded = () => {
        if (activeEngineRef.current !== 'audio' || !isActiveAudio(audio)) return;
        if (audio.src === SILENT_WAV_DATA_URI) return;
        const endedTrack = currentTrackRef.current;
        if (endedTrack?.id) recordListeningFeedbackRef.current(endedTrack.id, 'completion');
        advanceTrackRef.current(1, true);
      };
      const onNativePlay = () => {
        if (activeEngineRef.current !== 'audio' || !isActiveAudio(audio)) return;
        if (audio.src === SILENT_WAV_DATA_URI) return;
        setIsPlaying(true);
      };
      const onNativePause = () => {
        if (activeEngineRef.current !== 'audio' || !isActiveAudio(audio)) return;
        if (audio.src === SILENT_WAV_DATA_URI || audio.ended) return;
        setIsPlaying(false);
      };
      audio.addEventListener('timeupdate', onTime);
      audio.addEventListener('ended', onEnded);
      audio.addEventListener('play', onNativePlay);
      audio.addEventListener('pause', onNativePause);
      return () => {
        audio.removeEventListener('timeupdate', onTime);
        audio.removeEventListener('ended', onEnded);
        audio.removeEventListener('play', onNativePlay);
        audio.removeEventListener('pause', onNativePause);
      };
    });
    return () => cleanups.forEach((cleanup) => cleanup());
  }, []);

  const handleTogglePlay = useCallback(() => {
    if (!currentTrack) return;
    const audio = activeAudioSlotRef.current === 1 ? audioRef.current : audioRef2.current;
    if (isPlaying) {
      setIsPlaying(false);
      if (activeEngineRef.current === 'yt') {
        try {
          ytPlayerRef.current?.pauseVideo?.();
        } catch {}
      } else {
        audio?.pause();
        audioEngine.stopSynthLoop();
      }
      return;
    }

    if (activeEngineRef.current === 'yt') {
      try {
        ytPlayerRef.current?.playVideo?.();
        setIsPlaying(true);
      } catch {
        startTrackPlayback(currentTrack);
      }
    } else {
      if (audio && audio.src && audio.src !== SILENT_WAV_DATA_URI && !audio.error) {
        audio
          .play()
          .then(() => setIsPlaying(true))
          .catch(() => startTrackPlayback(currentTrack));
      } else {
        startTrackPlayback(currentTrack);
      }
    }
  }, [currentTrack, isPlaying, startTrackPlayback]);

  const handleSeek = useCallback(
    (seconds: number) => {
      const clamped = Math.max(0, Math.min(duration || 200, seconds));
      currentTimeRef.current = clamped;
      lastProgressUiUpdateRef.current = 0;
      setCurrentTime(clamped);
      synthTimeRef.current = clamped;
      if (activeEngineRef.current === 'yt') {
        try {
          ytPlayerRef.current?.seekTo?.(clamped, true);
        } catch {}
      } else if (!usingSynthRef.current) {
        const activeAudio =
          activeAudioSlotRef.current === 1 ? audioRef.current : audioRef2.current;
        if (activeAudio && Number.isFinite(activeAudio.duration) && activeAudio.duration > 0) {
          try {
            activeAudio.currentTime = clamped;
          } catch {
            // Some streams are not seekable until their media metadata is ready.
          }
        }
      }
    },
    [duration]
  );

  const currentTimeRef = useRef(currentTime);
  const durationRef = useRef(duration);
  const lastProgressUiUpdateRef = useRef(0);
  useEffect(() => {
    currentTimeRef.current = currentTime;
    durationRef.current = duration;
  }, [currentTime, duration]);

  // Expose playback to Android's lock screen, notification shade, and headset controls.
  // Media Session is optional, so unsupported browsers keep the normal in-app player.
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    const session = navigator.mediaSession;
    if (typeof MediaMetadata !== 'undefined' && currentTrack) {
      let artwork: Array<{ src: string; sizes?: string; type?: string }> = [];
      if (currentTrack.image) {
        try {
          const proxiedArt = apiUrl(
            `/api/music/image?url=${encodeURIComponent(new URL(currentTrack.image, window.location.href).href)}&title=${encodeURIComponent(currentTrack.name)}`
          );
          const fullArtUrl = new URL(proxiedArt, window.location.href).href;
          artwork = [
            { src: fullArtUrl, sizes: '96x96', type: 'image/jpeg' },
            { src: fullArtUrl, sizes: '192x192', type: 'image/jpeg' },
            { src: fullArtUrl, sizes: '512x512', type: 'image/jpeg' },
          ];
        } catch {
          artwork = [];
        }
      } else {
        const iconUrl = new URL('/pwa-512x512.png', window.location.href).href;
        artwork = [{ src: iconUrl, sizes: '512x512', type: 'image/png' }];
      }
      session.metadata = new MediaMetadata({
        title: currentTrack.name,
        artist: currentTrack.artist,
        album: currentTrack.albumName,
        artwork,
      });
    } else {
      session.metadata = null;
    }
  }, [currentTrack?.id, currentTrack?.name, currentTrack?.artist, currentTrack?.albumName, currentTrack?.image]);

  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    const session = navigator.mediaSession;
    const register = (
      action: MediaSessionAction,
      handler: MediaSessionActionHandler | null
    ) => {
      try {
        session.setActionHandler(action, handler);
      } catch {
        // Some browsers expose Media Session but do not support every action.
      }
    };

    register('play', () => {
      if (!isPlayingRef.current) handleTogglePlay();
    });
    register('pause', () => {
      if (isPlayingRef.current) handleTogglePlay();
    });
    register('stop', () => {
      if (isPlayingRef.current) handleTogglePlay();
    });
    register('previoustrack', () => advanceTrack(-1, false));
    register('nexttrack', () => advanceTrack(1, false));
    register('seekbackward', (details) => {
      const offset = details.seekOffset ?? 10;
      handleSeek(Math.max(0, currentTimeRef.current - offset));
    });
    register('seekforward', (details) => {
      const offset = details.seekOffset ?? 10;
      handleSeek(Math.min(durationRef.current || 200, currentTimeRef.current + offset));
    });
    register('seekto', (details) => {
      if (typeof details.seekTime === 'number') handleSeek(details.seekTime);
    });

    return () => {
      register('play', null);
      register('pause', null);
      register('stop', null);
      register('previoustrack', null);
      register('nexttrack', null);
      register('seekbackward', null);
      register('seekforward', null);
      register('seekto', null);
    };
  }, [handleTogglePlay, advanceTrack, handleSeek]);

  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    const session = navigator.mediaSession;
    session.playbackState = currentTrack ? (isPlaying ? 'playing' : 'paused') : 'none';
    if (!currentTrack) {
      try { session.setPositionState(); } catch {}
      return;
    }
    if (duration > 0 && Number.isFinite(duration)) {
      try {
        session.setPositionState({
          duration,
          playbackRate: playbackRateRef.current || 1,
          position: Math.max(0, Math.min(duration, currentTime)),
        });
      } catch {
        // Position state is not implemented consistently across mobile browsers.
      }
    }
  }, [isPlaying, currentTime, duration, playbackRate]);

  // Keep native notification handlers registered for the app lifetime.
  // Their ref is refreshed with current React callbacks without unregistering
  // the Android media session on every queue/progress update.
  const nativeMediaActionsRef = useRef({ handleTogglePlay, advanceTrack, handleSeek });
  useEffect(() => {
    nativeMediaActionsRef.current = { handleTogglePlay, advanceTrack, handleSeek };
  }, [handleTogglePlay, advanceTrack, handleSeek]);

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    const register = (
      action: 'play' | 'pause' | 'stop' | 'previoustrack' | 'nexttrack' | 'seekbackward' | 'seekforward' | 'seekto',
      handler: ((details: { seekTime?: number | null }) => void) | null
    ) => {
      void MediaSession.setActionHandler({ action }, handler).catch(() => {
        // Keep in-app playback available if Android declines a media action.
      });
    };
    register('play', () => {
      if (!isPlayingRef.current) nativeMediaActionsRef.current.handleTogglePlay();
    });
    register('pause', () => {
      if (isPlayingRef.current) nativeMediaActionsRef.current.handleTogglePlay();
    });
    register('stop', () => {
      if (isPlayingRef.current) nativeMediaActionsRef.current.handleTogglePlay();
    });
    register('previoustrack', () => nativeMediaActionsRef.current.advanceTrack(-1, false));
    register('nexttrack', () => nativeMediaActionsRef.current.advanceTrack(1, false));
    register('seekbackward', () => nativeMediaActionsRef.current.handleSeek(Math.max(0, currentTimeRef.current - 10)));
    register('seekforward', () => nativeMediaActionsRef.current.handleSeek(Math.min(durationRef.current || 200, currentTimeRef.current + 10)));
    register('seekto', (details) => {
      if (typeof details.seekTime === 'number') nativeMediaActionsRef.current.handleSeek(details.seekTime);
    });
    void requestNativeNotificationPermission();
    return () => {
      register('play', null);
      register('pause', null);
      register('stop', null);
      register('previoustrack', null);
      register('nexttrack', null);
      register('seekbackward', null);
      register('seekforward', null);
      register('seekto', null);
      void setNativeKeepAlive(false);
      void MediaSession.setPlaybackState({ playbackState: 'none' }).catch(() => {});
    };
  }, []);

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    const updateNativeMetadata = async () => {
      try {
        if (!currentTrack) {
          await MediaSession.setMetadata({ title: '', artist: '', album: '', artwork: [] });
          return;
        }
        let artwork: Array<{ src: string }> = [];
        if (currentTrack.image) {
          const proxiedArt = apiUrl(
            `/api/music/image?url=${encodeURIComponent(new URL(currentTrack.image, window.location.href).href)}&title=${encodeURIComponent(currentTrack.name)}`
          );
          artwork = [{ src: new URL(proxiedArt, window.location.href).href }];
        } else {
          artwork = [{ src: new URL('/pwa-512x512.png', window.location.href).href }];
        }
        await MediaSession.setMetadata({
          title: currentTrack.name,
          artist: currentTrack.artist,
          album: currentTrack.albumName || '',
          artwork,
        });
      } catch {
        // Metadata failures must never interrupt playback.
      }
    };
    void updateNativeMetadata();
  }, [currentTrack?.id, currentTrack?.name, currentTrack?.artist, currentTrack?.albumName, currentTrack?.image]);

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    void setNativeKeepAlive(Boolean(currentTrack && isPlaying));
    void MediaSession.setPlaybackState({
      playbackState: currentTrack ? (isPlaying ? 'playing' : 'paused') : 'none',
    }).catch(() => {
      // Native media UI is optional; in-app playback remains available.
    });
  }, [currentTrack?.id, isPlaying]);

  useEffect(() => {
    if (!Capacitor.isNativePlatform() || !currentTrack || duration <= 0 || !Number.isFinite(duration)) return;
    void MediaSession.setPositionState({
      duration,
      playbackRate: playbackRateRef.current || 1,
      position: Math.max(0, Math.min(duration, currentTime)),
    }).catch(() => {
      // Position reporting is optional on older Android versions.
    });
  }, [currentTrack?.id, currentTime, duration, playbackRate]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
        if (e.key === 'Escape') (e.target as HTMLElement).blur();
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        handleTogglePlay();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleSeek(currentTime + 10);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handleSeek(currentTime - 10);
      } else if (e.key.toLowerCase() === 'm') {
        setVolume((v) => (v === 0 ? 85 : 0));
      } else if (e.key.toLowerCase() === 'l') {
        if (activeView === 'lyrics') handleGoBack();
        else navigateTo('lyrics', null);
      } else if (e.key === 'Escape') {
        setExpandedPlayerOpen(false);
        setCreatePlaylistOpen(false);
        setAddToPlaylistTrack(null);
        setSpotifyImportOpen(false);
        setVideoModalOpen(false);
        setMobileMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleTogglePlay, handleSeek, currentTime, activeView, handleGoBack, navigateTo]);

  // Likes, Playlists, Queue Actions
  const handleToggleLike = useCallback(
    (track: Track) => {
      const { nextMap, added } = toggleTrackInLiked(likedMap, track);
      const now = Date.now();
      setLikedMap(nextMap);
      setLikedTimestamps((prev) => {
        const next = { ...prev };
        if (added) next[track.id] = now;
        else delete next[track.id];
        return next;
      });
      setDeletedLikedIds((prev) => {
        const next = { ...prev };
        if (added) delete next[track.id];
        else next[track.id] = now;
        return next;
      });
      if (tasteResetActive) {
        setTasteLikedMap((previous) => {
          const next = { ...previous };
          if (added) next[track.id] = track;
          else delete next[track.id];
          return next;
        });
      }
      sendUserEvent({ type: added ? 'like' : 'unlike', track }).then((st) => {
        if (st) {
          setArtistAffinity(st.artistAffinity);
          setLanguageAffinity(st.languageAffinity);
        }
      });
      showToast(added ? `Saved "${track.name}" to Liked Songs` : `Removed from Liked Songs`);
    },
    [likedMap, showToast, tasteResetActive]
  );

  const handleEnqueue = useCallback(
    (track: Track) => {
      setQueue((prev) => [...prev, track]);
      if (shuffle && !shuffleFutureRef.current.includes(track.id) && !shuffleHistoryRef.current.includes(track.id)) {
        shuffleFutureRef.current.push(track.id);
      }
      showToast(`Added "${track.name}" to Queue`);
    },
    [showToast, shuffle]
  );

  const handleCreatePlaylist = useCallback(
    (name: string, includeQueue: boolean, initialTrack?: Track) => {
      const tracks = initialTrack
        ? [initialTrack]
        : includeQueue
          ? queue.slice()
          : [];
      const now = Date.now();
      const newPl: CuratedPlaylist = {
        id: `user-pl-${now}`,
        name,
        description: 'Created by you on MusicKK',
        image: tracks[0]?.image || ARTWORK.englishVinyl,
        language: 'Mixed',
        tracks,
        isUserCreated: true,
      };
      setUserPlaylists((prev) => {
        const next = [newPl, ...prev];
        syncBackendPlaylists(next);
        return next;
      });
      setPlaylistUpdatedAtMs((prev) => ({ ...prev, [newPl.id]: now }));
      setDeletedPlaylistIds((prev) => {
        if (!prev[newPl.id]) return prev;
        const next = { ...prev };
        delete next[newPl.id];
        return next;
      });
      showToast(`Created playlist "${name}"`);
    },
    [queue, showToast]
  );

  const handleSaveAiPlaylist = useCallback(
    (name: string, description: string, tracks: Track[]) => {
      if (!tracks.length) return;
      const now = Date.now();
      const newPl: CuratedPlaylist = {
        id: `ai-pl-${now}`,
        name: name.trim().slice(0, 80) || 'AI Mix',
        description: description.trim().slice(0, 200) || 'Curated by MusicKK AI',
        image: tracks[0]?.image || ARTWORK.englishVinyl,
        language: 'Mixed',
        tracks,
        isUserCreated: true,
      };
      setUserPlaylists((prev) => {
        const next = [newPl, ...prev];
        syncBackendPlaylists(next);
        return next;
      });
      setPlaylistUpdatedAtMs((prev) => ({ ...prev, [newPl.id]: now }));
      showToast(`Saved AI playlist "${newPl.name}" (${tracks.length} tracks)`);
    },
    [showToast]
  );

  const handleToggleAutoRadio = useCallback(() => {
    const next = !autoRadioEnabled;
    setAutoRadioEnabled(next);
    try {
      localStorage.setItem('musickk_auto_radio_v1', String(next));
    } catch {}
    showToast(next ? 'AI Auto Radio enabled' : 'AI Auto Radio paused');
  }, [autoRadioEnabled, showToast]);

  const handleStartAiRadio = useCallback(
    (seed: Track) => {
      showToast(`Tuning AI Radio around "${seed.name}"…`);
      void fetchAiRadio({
        seedTrack: seed,
        region,
        exclude: [seed],
        count: 8,
      })
        .then((radio) => {
          if (!radio.tracks.length) {
            showToast('No matching radio tracks found right now.');
            return;
          }
          setQueue((prev) => {
            const head = prev.slice(0, Math.max(0, currentIndex + 1));
            const seen = new Set(head.map((t) => t.id));
            const fresh = radio.tracks.filter((t) => !seen.has(t.id));
            return [...head, ...fresh];
          });
          setRightPanelMode('queue');
          showToast(`Queued ${radio.tracks.length} tracks · ${radio.stationName}`);
        })
        .catch((err) => {
          showToast(err instanceof Error ? err.message : 'AI Radio unavailable right now.');
        });
    },
    [region, currentIndex, showToast]
  );

  const handleAddTrackToPlaylist = useCallback(
    (playlistId: string, track: Track) => {
      const now = Date.now();
      setUserPlaylists((prev) => {
        const { playlists, added } = addTrackToPlaylist(prev, playlistId, track);
        syncBackendPlaylists(playlists);
        if (added) {
          setPlaylistUpdatedAtMs((tsPrev) => ({ ...tsPrev, [playlistId]: now }));
        }
        showToast(added ? `Added "${track.name}" to playlist` : `Already in playlist`);
        return playlists;
      });
    },
    [showToast]
  );

  const handleDeletePlaylist = useCallback(
    (playlistId: string) => {
      const now = Date.now();
      const deletedPlaylist = userPlaylists.find((p) => p.id === playlistId);
      setUserPlaylists((prev) => {
        const next = prev.filter((p) => p.id !== playlistId);
        syncBackendPlaylists(next);
        return next;
      });
      setDeletedPlaylistIds((prev) => ({ ...prev, [playlistId]: now }));
      showToast(
        deletedPlaylist ? `Deleted "${deletedPlaylist.name}"` : 'Playlist deleted',
        deletedPlaylist
          ? {
              label: 'Undo',
              onAction: () => {
                setUserPlaylists((prev) => {
                  if (prev.some((p) => p.id === deletedPlaylist.id)) return prev;
                  const next = [deletedPlaylist, ...prev];
                  syncBackendPlaylists(next);
                  return next;
                });
                setDeletedPlaylistIds((prev) => {
                  const next = { ...prev };
                  delete next[deletedPlaylist.id];
                  return next;
                });
              },
            }
          : undefined
      );
    },
    [showToast, userPlaylists]
  );

  const handleMovePlaylistTrack = useCallback(
    (playlistId: string, fromIndex: number, toIndex: number) => {
      const now = Date.now();
      setUserPlaylists((prev) => {
        const { playlists: next, moved } = movePlaylistTrack(prev, playlistId, fromIndex, toIndex);
        if (!moved) return prev;
        syncBackendPlaylists(next);
        setPlaylistUpdatedAtMs((tsPrev) => ({ ...tsPrev, [playlistId]: now }));
        return next;
      });
    },
    []
  );

  const handleRemovePlaylistTrack = useCallback(
    (playlistId: string, removeIndex: number) => {
      const target = userPlaylists.find((p) => p.id === playlistId);
      if (!target) return;
      const snapshotTracks = target.tracks.slice();
      const { playlists: updatedPlaylists, removedTrack } = removePlaylistTrack(
        userPlaylists,
        playlistId,
        removeIndex
      );
      if (!removedTrack) return;
      const now = Date.now();
      setUserPlaylists(updatedPlaylists);
      syncBackendPlaylists(updatedPlaylists);
      setPlaylistUpdatedAtMs((tsPrev) => ({ ...tsPrev, [playlistId]: now }));
      showToast(`Removed "${removedTrack.name}"`, {
        label: 'Undo',
        onAction: () => {
          setUserPlaylists((prev) => {
            const restored = prev.map((pl) =>
              pl.id === playlistId
                ? { ...pl, tracks: snapshotTracks, image: snapshotTracks[0]?.image || pl.image }
                : pl
            );
            syncBackendPlaylists(restored);
            return restored;
          });
          setPlaylistUpdatedAtMs((tsPrev) => ({ ...tsPrev, [playlistId]: Date.now() }));
        },
      });
    },
    [showToast, userPlaylists]
  );

  const handleChangePlaybackRate = useCallback(
    (nextRate: number) => {
      const clamped = normalizePlaybackSpeed(nextRate);
      setPlaybackRate(clamped);
      try {
        localStorage.setItem('musick_playback_speed_v1', String(clamped));
      } catch {}
      showToast(`Playback speed: ${clamped}x`);
    },
    [showToast]
  );

  const handleCyclePlaybackSpeed = useCallback(() => {
    const nextRate = cyclePlaybackSpeed(playbackRate);
    handleChangePlaybackRate(nextRate);
  }, [handleChangePlaybackRate, playbackRate]);

  const handleChangeCrossfadeSeconds = useCallback(
    (seconds: number) => {
      const normalized = normalizeCrossfadeSeconds(seconds);
      setCrossfadeSeconds(normalized);
      try {
        localStorage.setItem('musick_crossfade_sec_v1', String(normalized));
      } catch {}
      showToast(normalized > 0 ? `Smooth crossfade: ${normalized}s` : 'Crossfade off');
    },
    [showToast]
  );

  const handleTogglePreservesPitch = useCallback(() => {
    const next = !preservesPitch;
    setPreservesPitch(next);
    try {
      localStorage.setItem('musick_preserves_pitch_v1', String(next));
    } catch {}
    showToast(next ? 'Vocal pitch preservation on' : 'Vocal pitch preservation off');
  }, [preservesPitch, showToast]);

  // Location & Language handlers
  const handleChangeRegion = useCallback(
    (nextRegion: MusicRegion) => {
      setRegion(nextRegion);
      sendUserEvent({ type: 'region', region: nextRegion });
      showToast(`Location set to ${REGION_LABELS[nextRegion]}`);
    },
    [showToast]
  );

  const handleDetectLocation = useCallback(() => {
    if (!navigator.geolocation) {
      showToast('Geolocation not supported in this browser.');
      return;
    }
    setDetectingLocation(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const mapped = mapCoordsToRegion(pos.coords.latitude, pos.coords.longitude);
        setDetectingLocation(false);
        handleChangeRegion(mapped);
      },
      () => {
        setDetectingLocation(false);
        showToast('GPS permission declined — pick your region from the list.');
      },
      { timeout: 6000 }
    );
  }, [handleChangeRegion, showToast]);

  const handleTogglePreferredLanguage = useCallback(
    (lang: MusicLanguage) => {
      setPreferredLanguages((prev) => {
        const exists = prev.includes(lang);
        const next = exists
          ? prev.length > 1
            ? prev.filter((l) => l !== lang)
            : prev
          : [...prev, lang];
        sendUserEvent({ type: 'languages', languages: next });
        return next;
      });
    },
    []
  );

  const handleSavePersonalisation = useCallback(
    (settings: PersonalisationSettings) => {
      setDisplayName(settings.displayName);
      setRegion(settings.region);
      setPreferredLanguages(sanitizeLanguageSelection(settings.preferredLanguages));
      setFavoriteArtists(settings.favoriteArtists);
      setPreferredMoods(settings.preferredMoods);
      setPrioritizeLyrics(settings.prioritizeLyrics);

      showToast(`Personalised feed updated for ${settings.displayName}`);
    },
    [showToast]
  );

  const handleToggleStrictJunkFilter = useCallback((next: boolean) => {
    setStrictJunkFilter(next);
    try {
      localStorage.setItem('musick_strict_junk_v1', String(next));
    } catch {
      // Ignore storage errors
    }
  }, []);

  const handleHideFromDiscover = useCallback(
    (track: Track) => {
      if (!track?.id) return;
      setHiddenDiscoverIds((prev) => {
        if (prev.includes(track.id)) return prev;
        const next = [track.id, ...prev].slice(0, 300);
        try {
          localStorage.setItem('musick_hidden_discover_v1', JSON.stringify(next));
        } catch {
          // Ignore storage errors
        }
        return next;
      });
      showToast(`Hidden "${track.name}" from Discover`, {
        label: 'Undo',
        onAction: () => {
          setHiddenDiscoverIds((prev) => {
            const next = prev.filter((id) => id !== track.id);
            try {
              localStorage.setItem('musick_hidden_discover_v1', JSON.stringify(next));
            } catch {
              // Ignore storage errors
            }
            return next;
          });
        },
      });
    },
    [showToast]
  );

  const handleClearHiddenDiscover = useCallback(() => {
    setHiddenDiscoverIds([]);
    try {
      localStorage.removeItem('musick_hidden_discover_v1');
    } catch {
      // Ignore storage errors
    }
    showToast('Restored hidden tracks in Discover');
  }, [showToast]);

  const handleResetPersonalisation = useCallback(() => {
    setDisplayName('Listener');
    setRegion('IN');
    setPreferredLanguages([]);
    setFavoriteArtists([]);
    setPreferredMoods([]);
    setArtistAffinity({});
    setLanguageAffinity({});
    setGenreAffinity({});
    setPlayCounts({});
    setPrioritizeLyrics(true);
    setTasteResetActive(true);
    setTasteLikedMap({});
    setTasteRecentTracks([]);
    showToast('Local taste profile reset. Your Library was kept intact.');
  }, [showToast]);

  const handleClearCacheAndRefresh = useCallback(async (
    options: ClearCacheOptions = {}
  ): Promise<ClearCacheSummary> => {
    const storage = clearDiscoveryAndSearchCachesDetailed(window.localStorage, options);
    const session = options.includeSessionStorage === false
      ? { count: 0, bytes: 0 }
      : clearSessionAppStorage(window.sessionStorage);
    const memoryEntries = clearMusicApiMemoryCaches();
    const browser = options.includeBrowserCaches === false
      ? { deletedCaches: 0, deletedEntries: 0, freedBytes: 0 }
      : await clearBrowserRuntimeCaches(window.caches);

    const includeHidden = options.includeHidden ?? true;
    const includeRecentSearches = options.includeRecentSearches ?? true;
    window.dispatchEvent(new CustomEvent<CacheClearedEventDetail>(CACHE_CLEARED_EVENT, {
      detail: { includeHidden, includeRecentSearches },
    }));

    if (includeHidden) setHiddenDiscoverIds([]);
    setRegionalTracks([]);
    setPersonalizedFeedTracks([]);
    setGlobalTracks([]);

    let refreshedDiscovery = false;
    try {
      const [freshGlobal, freshRegional] = await Promise.all([
        fetchPlayableDiscoveries('GLOBAL', true),
        fetchPlayableDiscoveries(region, true),
      ]);
      setGlobalTracks(freshGlobal);
      setGlobalTracksLoaded(true);
      setRegionalTracks(freshRegional);
      refreshedDiscovery = true;
    } catch {
      setGlobalTracksLoaded(true);
    }

    const summary: ClearCacheSummary = {
      removedStorageKeys: storage.count,
      removedSessionKeys: session.count,
      removedMemoryEntries: memoryEntries,
      removedBrowserCaches: browser.deletedCaches,
      removedBrowserEntries: browser.deletedEntries,
      freedBytes: storage.bytes + session.bytes + browser.freedBytes,
      clearedHidden: includeHidden,
      clearedRecentSearches: includeRecentSearches,
      refreshedDiscovery,
    };
    showToast(formatClearCacheSummary(summary));
    return summary;
  }, [region, showToast]);

  const handleResetEverything = useCallback(async () => {
    playbackSeqRef.current += 1;
    fadeCancelRef.current?.();
    fadeCancelRef.current = null;
    currentTrackRef.current = null;
    resolvedPlaybackTrackRef.current = null;
    pendingYtVideoIdRef.current = null;
    candidateUrlsRef.current = [];
    candidateIdxRef.current = 0;
    candidateFailureRef.current = () => {};
    activeEngineRef.current = 'audio';
    activeAudioSlotRef.current = 1;
    [audioRef.current, audioRef2.current].forEach((audio) => {
      if (!audio) return;
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
    });
    try {
      ytPlayerRef.current?.pauseVideo?.();
      ytPlayerRef.current?.stopVideo?.();
    } catch {
      // Ignore YT cleanup errors
    }
    audioEngine.stopSynthLoop();
    usingSynthRef.current = false;
    setQueue([]);
    setCurrentIndex(0);
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(0);
    setLyrics([]);
    setExpandedPlayerOpen(false);

    try {
      await clearAllOfflineTracks();
      setDownloadedIds(new Set());
      window.dispatchEvent(new Event('harmonia-offline-library-change'));
    } catch {
      // Continue reset even if IndexedDB is restricted
    }

    await cloudSync.resetEverything();

    try {
      localStorage.setItem('musick_mood_setup_complete_v1', 'true');
    } catch {
      // Ignore storage errors
    }
    saveThemePrefs(DEFAULT_THEME_PREFS);

    setLanguageFilter('All');
    setSearchQuery('');
    setHiddenDiscoverIds([]);
    setStrictJunkFilter(true);
    setAutoRadioEnabled(true);
    setPlaybackRate(1);
    setPreservesPitch(true);
    setCrossfadeSeconds(0);
    setSleepMinutesLeft(null);
    setRegionalTracks([]);
    setPersonalizedFeedTracks([]);
    setGlobalTracks([]);
    setGlobalTracksLoaded(false);
    setNavState(INITIAL_NAV_STATE);

    try {
      const [freshGlobal, freshRegional] = await Promise.all([
        fetchPlayableDiscoveries('GLOBAL', true),
        fetchPlayableDiscoveries('IN', true),
      ]);
      setGlobalTracks(freshGlobal);
      setGlobalTracksLoaded(true);
      setRegionalTracks(freshRegional);
    } catch {
      setGlobalTracksLoaded(true);
    }

    showToast('Everything cleared and reset.');
  }, [cloudSync, showToast]);

  // Collection openers
  const openPlaylistCollection = useCallback(
    (pl: CuratedPlaylist) => {
      navigateTo('collection', {
        kind: 'playlist',
        id: pl.id,
        title: pl.name,
        subtitle: pl.description,
        image: pl.image || pl.tracks[0]?.image || ARTWORK.englishVinyl,
        tracks: pl.tracks,
        sourcePageUrl: pl.sourcePageUrl,
        sourceEntriesReceived: pl.sourceEntriesReceived,
        matchedTrackCount: pl.matchedTrackCount,
        unmatchedTrackCount: pl.unmatchedTrackCount,
        spotifyEmbedUrl: pl.id.startsWith('spotify-pl-')
          ? `https://open.spotify.com/embed/playlist/${pl.id.slice('spotify-pl-'.length)}`
          : undefined,
      });
    },
    [navigateTo]
  );

  const openLikedCollection = useCallback(() => {
    const likedTracks = Object.values(likedMap || {});
    navigateTo('collection', {
      kind: 'liked',
      id: 'liked-songs',
      title: 'Liked Songs',
      subtitle: 'Your saved vocal tracks and synced favorites',
      image: likedTracks[0]?.image || SEED_PLAYLISTS[4].image,
      tracks: likedTracks,
    });
  }, [likedMap, navigateTo]);

  const openRecentCollection = useCallback(() => {
    navigateTo('collection', {
      kind: 'recent',
      id: 'recently-played',
      title: 'Recently Played',
      subtitle: 'Songs you listened to recently',
      image: recentlyPlayed[0]?.image || SEED_TRACKS[8]?.image || SEED_PLAYLISTS[0].image,
      tracks: recentlyPlayed,
    });
  }, [recentlyPlayed, navigateTo]);

  const openShelfCollection = useCallback(
    (title: string, subtitle: string, tracks: Track[]) => {
      const safeTracks = tracks.filter((t) => Boolean(t?.id));
      if (!safeTracks.length) return;
      const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      navigateTo('collection', {
        kind: 'recommendations',
        id: `shelf-${slug || 'collection'}`,
        title,
        subtitle,
        image: safeTracks[0]?.image || SEED_PLAYLISTS[0].image,
        tracks: safeTracks,
      });
    },
    [navigateTo]
  );

  const openArtist = useCallback(
    (artist: ArtistTarget) => {
      navigateTo('artist', null, artist);
    },
    [navigateTo]
  );

  const openArtistByName = useCallback(
    (artistName: string) => {
      const cleanName = String(artistName || '').trim();
      if (!cleanName) return;
      const targetKey = normalizeArtistNameKey(cleanName);
      const matchedFollowed = Object.values(followedArtists || {}).find(
        (a) => normalizeArtistNameKey(a.name) === targetKey
      );
      if (matchedFollowed) {
        navigateTo('artist', null, matchedFollowed);
        return;
      }
      const matchedSeed = SEED_ARTISTS.find(
        (a) => normalizeArtistNameKey(a.name) === targetKey
      );
      if (matchedSeed) {
        navigateTo('artist', null, matchedSeed);
        return;
      }
      navigateTo('artist', null, {
        id: `artist-name:${targetKey.replace(/\s+/g, '-') || 'artist'}`,
        name: cleanName,
      });
    },
    [followedArtists, navigateTo]
  );

  const handleToggleFollowArtist = useCallback(
    (target: ArtistTarget) => {
      const now = Date.now();
      const { nextMap, followed, entryKey } = toggleFollowedArtistMap(followedArtists, target, now);
      const nameKey = target.name.trim().toLowerCase();
      setFollowedArtists(nextMap);
      setDeletedFollowedArtistIds((prev) => {
        const next = { ...prev };
        if (followed) {
          delete next[entryKey];
          if (target.id) delete next[target.id];
          if (nameKey) delete next[`name:${nameKey}`];
        } else {
          next[entryKey] = now;
          if (target.id) next[target.id] = now;
          if (nameKey) next[`name:${nameKey}`] = now;
        }
        return next;
      });
      showToast(followed ? `Following ${target.name}` : `Unfollowed ${target.name}`);
    },
    [followedArtists, showToast]
  );

  const openAlbumCollection = useCallback(
    async (album: ArtistAlbumSummary) => {
      if (album.tracks.length > 0) {
        navigateTo('collection', {
          kind: 'album',
          id: album.id,
          title: album.name,
          subtitle: `${album.artist}${album.year ? ` · ${album.year}` : ''} · ${album.tracks.length} tracks`,
          image: album.image || album.tracks[0]?.image || ARTWORK.englishVinyl,
          tracks: album.tracks,
        });
        return;
      }
      if (album.id.startsWith('saavn-alb:') || album.id.startsWith('dz-alb:') || album.id.startsWith('alb-')) {
        const loaded = await loadCollectionTracks('albums', album.id);
        if (loaded.tracks.length > 0) {
          navigateTo('collection', {
            kind: 'album',
            id: album.id,
            title: loaded.title || album.name,
            subtitle: loaded.subtitle || `${album.artist}${album.year ? ` · ${album.year}` : ''}`,
            image: loaded.image || album.image || ARTWORK.englishVinyl,
            tracks: loaded.tracks,
          });
          return;
        }
      }
      showToast(`No playable tracks found for "${album.name}".`);
    },
    [navigateTo, showToast]
  );

  // Zero-API Spotify link streaming handler
  const handleImportSpotifyUrl = useCallback(
    async (rawUrl: string): Promise<{ ok: boolean; error?: string }> => {
      const res = await resolveSpotifyUrl(rawUrl);
      if (!res.ok || res.kind !== 'playlist' || !res.tracks?.length) {
        return { ok: false, error: res.error || 'This link did not return an importable Spotify playlist.' };
      }
      const importedTracks: Track[] = [];
      for (let offset = 0; offset < res.tracks.length; offset += 4) {
        const batch = res.tracks.slice(offset, offset + 4);
        const matchedBatch = await Promise.all(batch.map(async (spotifyTrack, batchIndex) => {
          try {
            const found = await searchSongs(`${spotifyTrack.name} ${spotifyTrack.artist}`, { region, prioritizeLyrics: false });
            const candidates = found.tracks
              .map((candidate) => ({
                track: candidate,
                score: scoreAuthenticTrackCandidate({
                  itemTitle: candidate.name,
                  itemArtist: candidate.artist,
                  requestedTitle: spotifyTrack.name,
                  requestedArtist: spotifyTrack.artist,
                  itemDurationSec: candidate.duration,
                  targetDurationSec: spotifyTrack.duration,
                }),
              }))
              .filter((item): item is { track: Track; score: number } => item.score !== null)
              .sort((a, b) =>
                (b.score + (hasFullAudioStream(b.track) ? 40 : 0)) -
                (a.score + (hasFullAudioStream(a.track) ? 40 : 0))
              );
            if (candidates[0]) return candidates[0].track;
          } catch {
            // Preserve the Spotify metadata if a provider search fails.
          }
          return {
            ...spotifyTrack,
            id: `spotify-meta-${res.id || 'playlist'}-${offset + batchIndex}-${spotifyTrack.id}`,
            metadataOnly: true,
            sourceProvider: 'Spotify',
            sourceAvailability: 'metadata' as const,
            streamUrls: undefined,
            previewUrl: undefined,
          };
        }));
        importedTracks.push(...matchedBatch);
      }
      const playlistId = `spotify-import-${res.id || Date.now()}`;
      const importedPlaylist: CuratedPlaylist = {
        id: playlistId,
        name: res.title || 'Imported Spotify Playlist',
        description: `Imported from Spotify · ${res.sourceEntriesReceived ?? res.tracks.length} source entries received · ${importedTracks.filter((track) => !track.metadataOnly).length} matched · ${importedTracks.filter((track) => track.metadataOnly).length} unmatched`,
        image: res.image || res.tracks[0]?.image || ARTWORK.englishVinyl,
        language: 'Mixed',
        tracks: importedTracks,
        isUserCreated: true,
        sourceEntriesReceived: res.sourceEntriesReceived ?? res.tracks.length,
        matchedTrackCount: importedTracks.filter((track) => !track.metadataOnly).length,
        unmatchedTrackCount: importedTracks.filter((track) => track.metadataOnly).length,
        importedAt: new Date().toISOString(),
        sourcePageUrl: res.id ? `https://open.spotify.com/playlist/${res.id}` : undefined,
      };
      setUserPlaylists((previous) => {
        const alreadyImported = previous.some((playlist) => playlist.id === playlistId);
        const next = alreadyImported
          ? previous.map((playlist) => playlist.id === playlistId ? importedPlaylist : playlist)
          : [importedPlaylist, ...previous];
        syncBackendPlaylists(next);
        showToast(alreadyImported
          ? `Updated “${importedPlaylist.name}” · ${importedTracks.length} source entries`
          : `Added “${importedPlaylist.name}” to your Library`);
        return next;
      });
      const matchedCount = importedTracks.filter((track) => !track.metadataOnly).length;
      const unmatchedCount = importedTracks.length - matchedCount;
      showToast(`Imported “${importedPlaylist.name}” · ${matchedCount} matched · ${unmatchedCount} kept as metadata`);
      return { ok: true };
    },
    [region, showToast]
  );

  // Video search uses request sequencing so slower older searches cannot overwrite newer results.
  const openVideosForQuery = useCallback(
    async (queryText: string) => {
      const query = queryText.trim();
      const requestId = ++videoSearchRequestRef.current;
      setVideoModalOpen(true);
      setVideoSearchQuery(query);
      setVideoSearchLoading(true);
      setVideoSearchError('');
      setVideos([]);
      setSelectedVideoId(null);
      if (!query) {
        setVideoSearchLoading(false);
        setVideoSearchError('Enter a song, artist, or video title to search.');
        return;
      }
      try {
        const found = await searchVideos(query);
        if (requestId !== videoSearchRequestRef.current) return;
        setVideos(found);
        setSelectedVideoId(found[0]?.id || null);
        if (!found.length) setVideoSearchError('No relevant videos found. Try the song title and artist, or a different search phrase.');
      } catch {
        if (requestId === videoSearchRequestRef.current) {
          setVideoSearchError('Video search is temporarily unavailable. Please try again.');
        }
      } finally {
        if (requestId === videoSearchRequestRef.current) setVideoSearchLoading(false);
      }
    },
    []
  );

  const likedTracks = useMemo(() => Object.values(likedMap || {}), [likedMap]);
  const playedTracksForHome = useMemo(() => Object.values(playedTracks || {}), [playedTracks]);
  const statsSummary = useMemo(
    () =>
      computeListeningStats({
        playCounts: playCounts || {},
        playedTracks: playedTracks || {},
        likedTracks,
        playlists: userPlaylists || [],
        recentlyPlayed: recentlyPlayed || [],
        preferredLanguages: preferredLanguages || [],
      }),
    [playCounts, playedTracks, likedTracks, userPlaylists, recentlyPlayed, preferredLanguages]
  );
  // Keep the modal's initial settings reference stable across unrelated app renders.
  // Otherwise playback progress updates can reset the modal's in-progress selections.
  const personalisationSettings = useMemo<PersonalisationSettings>(
    () => ({ displayName, region, preferredLanguages, favoriteArtists, preferredMoods, prioritizeLyrics }),
    [displayName, region, preferredLanguages, favoriteArtists, preferredMoods, prioritizeLyrics]
  );
  const openPersonalise = useCallback(() => navigateTo('personalise', null), [navigateTo]);

  const handleSaveQueueAsPlaylist = useCallback(() => {
    if (!queue.length) {
      showToast('Queue is empty.');
      return;
    }
    const name = `Queue Mix #${userPlaylists.length + 1}`;
    const tracks = queue.slice();
    const now = Date.now();
    const newPl: CuratedPlaylist = {
      id: `user-pl-${now}`,
      name,
      description: `Saved from Up Next queue · ${tracks.length} tracks`,
      image: tracks[0]?.image || ARTWORK.englishVinyl,
      language: 'Mixed',
      tracks,
      isUserCreated: true,
    };
    setUserPlaylists((prev) => {
      const next = [newPl, ...prev];
      syncBackendPlaylists(next);
      return next;
    });
    setPlaylistUpdatedAtMs((prev) => ({ ...prev, [newPl.id]: now }));
    showToast(`Saved ${tracks.length} track${tracks.length === 1 ? '' : 's'} to "${name}"`, {
      label: 'Open',
      onAction: () => openPlaylistCollection(newPl),
    });
  }, [openPlaylistCollection, queue, showToast, userPlaylists.length]);


  const findPlaylistByAssistantQuery = useCallback((rawName: string): CuratedPlaylist | null => {
    const norm = (value: string) => value.toLowerCase().replace(/[^a-z0-9\\s]+/g, ' ').replace(/\\s+/g, ' ').trim();
    const target = norm(rawName);
    if (!target) return null;
    return userPlaylists.find((p) => norm(p.name) === target)
      || userPlaylists.find((p) => norm(p.name).startsWith(target))
      || userPlaylists.find((p) => norm(p.name).includes(target))
      || null;
  }, [userPlaylists]);

  const executeAssistantIntent = useCallback(async (intent: AssistantIntent) => {
    const maybeShuffle = (items: Track[], enabled?: boolean) =>
      enabled ? [...items].sort(() => Math.random() - 0.5) : items;
    switch (intent.type) {
      case 'play_liked': {
        if (!likedTracks.length) { openLikedCollection(); showToast('No liked songs yet'); return; }
        playTrackList(maybeShuffle(likedTracks, intent.shuffle), 0);
        if (intent.shuffle) setShuffle(true);
        openLikedCollection();
        return;
      }
      case 'play_recent': {
        if (!recentlyPlayed.length) { openRecentCollection(); showToast('No recent songs yet'); return; }
        playTrackList(maybeShuffle(recentlyPlayed, intent.shuffle), 0);
        if (intent.shuffle) setShuffle(true);
        openRecentCollection();
        return;
      }
      case 'play_playlist': {
        const playlist = findPlaylistByAssistantQuery(intent.name);
        if (!playlist) { setSearchQuery(intent.name); navigateTo('search', null); showToast('Playlist not found'); return; }
        openPlaylistCollection(playlist);
        if (playlist.tracks.length) playTrackList(maybeShuffle(playlist.tracks, intent.shuffle), 0);
        else showToast('This playlist is empty');
        if (intent.shuffle) setShuffle(true);
        return;
      }
      case 'play_artist': {
        openArtistByName(intent.name);
        const tracks = await fetchTracksByArtist(intent.name, region, false).catch(() => []);
        if (tracks.length) playTrackList(maybeShuffle(tracks, intent.shuffle), 0);
        return;
      }
      case 'play_query': {
        setSearchQuery(intent.query);
        navigateTo('search', null);
        const result = await searchSongs(intent.query, { region }).catch(() => ({ tracks: [] as Track[] }));
        if (result.tracks.length) playTrackList(maybeShuffle(result.tracks, intent.shuffle), 0);
        else showToast('No matching tracks found');
        return;
      }
      case 'search':
        setSearchQuery(intent.query); navigateTo('search', null); return;
      case 'open':
        if (intent.target === 'liked') openLikedCollection();
        else if (intent.target === 'recent') openRecentCollection();
        else if (intent.target === 'videos') openVideosForQuery(intent.query || 'trending music videos');
        else if (intent.target === 'queue') setRightPanelMode('queue');
        else if (intent.target === 'player') setExpandedPlayerOpen(true);
        else navigateTo(intent.target, null);
        if (intent.query && intent.target === 'search') setSearchQuery(intent.query);
        return;
      case 'control':
        if (intent.command === 'play' || intent.command === 'toggle') handleTogglePlay();
        else if (intent.command === 'pause' && isPlaying) handleTogglePlay();
        else if (intent.command === 'next') advanceTrack(1, false);
        else if (intent.command === 'previous') advanceTrack(-1, false);
        else if (intent.command === 'shuffle_on' && !shuffle) handleToggleShuffle();
        else if (intent.command === 'shuffle_off' && shuffle) handleToggleShuffle();
        else if (intent.command === 'repeat_all') setRepeatMode(1);
        else if (intent.command === 'repeat_one') setRepeatMode(2);
        else if (intent.command === 'repeat_off') setRepeatMode(0);
        else if (intent.command === 'radio_on' && currentTrack) handleStartAiRadio(currentTrack);
        return;
      case 'eq': setEqPreset(intent.preset); return;
      case 'sleep': setSleepMinutesLeft(intent.minutes); return;
    }
  }, [
    advanceTrack, currentTrack, findPlaylistByAssistantQuery, handleStartAiRadio,
    handleTogglePlay, handleToggleShuffle, isPlaying, likedTracks, navigateTo,
    openArtistByName, openLikedCollection, openPlaylistCollection, openRecentCollection,
    openVideosForQuery, playTrackList, recentlyPlayed, region, searchSongs,
    setEqPreset, setRepeatMode, setSleepMinutesLeft, setShuffle, setRightPanelMode,
    setExpandedPlayerOpen, setSearchQuery, setWelcomeVisible, showToast, shuffle,
    userPlaylists,
  ]);

  const executeAssistantIntentRef = useRef(executeAssistantIntent);
  executeAssistantIntentRef.current = executeAssistantIntent;

  useEffect(() => {
    const parsePayload = (raw: string): AssistantIntent | null => {
      try {
        const data = JSON.parse(raw) as { url?: string; query?: string; focus?: string; artist?: string; title?: string; playlist?: string };
        if (data.url) return parseAssistantUrl(data.url);
        if (data.query || data.artist || data.title || data.playlist) {
          return parseVoiceQuery(data.query || '', { focus: data.focus, artist: data.artist, title: data.title, playlist: data.playlist });
        }
      } catch {
        return parseAssistantUrl(raw) || parseVoiceQuery(raw);
      }
      return null;
    };
    let lastKey = '';
    let lastAt = 0;
    const timers: number[] = [];
    const run = (intent: AssistantIntent | null) => {
      if (!intent) return;
      const key = JSON.stringify(intent);
      const now = Date.now();
      if (key === lastKey && now - lastAt < 1500) return;
      lastKey = key; lastAt = now;
      setWelcomeVisible(false);
      timers.push(window.setTimeout(() => { void executeAssistantIntentRef.current(intent); }, 120));
    };
    if (window.location.search || window.location.protocol === 'musickk:') {
      const intent = parseAssistantUrl(window.location.href);
      if (intent) {
        run(intent);
        try {
          const clean = new URL(window.location.href);
          ['action','play','q','query','name','target','view','feature','cmd','command','preset','minutes','mins','shuffle'].forEach((key) => clean.searchParams.delete(key));
          if (clean.protocol !== 'musickk:') window.history.replaceState({}, '', clean.pathname + clean.search + clean.hash);
        } catch { /* Ignore URL cleanup failures. */ }
      }
    }
    const onIntent = (event: Event) => {
      const detail = (event as CustomEvent<string>).detail;
      if (typeof detail === 'string') run(parsePayload(detail));
    };
    window.addEventListener('musickk-assistant-intent', onIntent);
    let mediaHandle: { remove: () => Promise<void> } | null = null;
    void MusicKKPlayback.getPendingMediaSearch().then((request) => {
      if (request) run(parseVoiceQuery(request.query || '', { focus: request.focus, artist: request.artist, title: request.title, playlist: request.playlist }));
    }).catch(() => {});
    void MusicKKPlayback.addListener('mediaPlayFromSearch', (request) => {
      run(parseVoiceQuery(request.query || '', { focus: request.focus, artist: request.artist, title: request.title, playlist: request.playlist }));
    }).then((handle) => { mediaHandle = handle; }).catch(() => {});
    return () => {
      timers.forEach((timer) => window.clearTimeout(timer));
      window.removeEventListener('musickk-assistant-intent', onIntent);
      if (mediaHandle) void mediaHandle.remove().catch(() => {});
    };
  }, []);

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-[var(--bg-shell)] text-white">
      <audio ref={audioRef} preload="auto" playsInline className="hidden" />
      <audio ref={audioRef2} preload="auto" playsInline className="hidden" />
      <div
        id="harmonia-bg-yt-container"
        aria-hidden="true"
        style={{
          position: 'fixed',
          bottom: -9999,
          right: -9999,
          width: 200,
          height: 200,
          opacity: 0.001,
          pointerEvents: 'none',
        }}
      >
        <div id="harmonia-bg-yt-player" />
      </div>
      {/* Spotify Full-Width Global Top Bar */}
      <Header
        activeView={activeView}
        canGoBack={canGoBack}
        canGoForward={canGoForward}
        onGoBack={handleGoBack}
        onGoForward={handleGoForward}
        onGoHome={() => navigateTo('home', null)}
        onOpenSearch={() => navigateTo('search', null)}
        onOpenMobileMenu={() => setMobileMenuOpen(true)}
        searchQuery={searchQuery}
        onQuickSearchChange={(q) => {
          setSearchQuery(q);
          if (q.trim() && activeView !== 'search' && !isSpotifyLinkOrUri(q)) {
            navigateTo('search', null);
          }
        }}
        onSubmitSearch={() => {
          if (isSpotifyLinkOrUri(searchQuery)) {
            handleImportSpotifyUrl(searchQuery);
            return;
          }
          if (activeView !== 'search') navigateTo('search', null);
        }}
        region={region}
        onChangeRegion={handleChangeRegion}
        onDetectLocation={handleDetectLocation}
        detectingLocation={detectingLocation}
        preferredLanguages={preferredLanguages}
        onTogglePreferredLanguage={handleTogglePreferredLanguage}
        eqPreset={eqPreset}
        onChangeEqPreset={(preset) => {
          setEqPreset(preset);
          showToast(`Equalizer: ${preset}`);
        }}
        sleepMinutesLeft={sleepMinutesLeft}
        onSetSleepTimer={(mins) => {
          setSleepMinutesLeft(mins);
          showToast(mins ? `Sleep timer set for ${mins} minutes` : 'Sleep timer off');
        }}
        recentDrops={recommendedTracks}
        onPlayTrack={(t) => playTrackList([t, ...recommendedTracks.filter((x) => x.id !== t.id)], 0)}
        displayName={displayName}
        onOpenProfile={() => navigateTo('profile', null)}
      />

      {/* Main 3-Pane Desktop Shell */}
      <div className="flex min-h-0 flex-1 gap-0 px-0 sm:gap-2 sm:px-2">
        <Sidebar
          activeView={activeView}
          activeCollectionId={activeCollection?.id}
          activeArtistId={activeArtist?.id}
          onSelectView={(v) => navigateTo(v, null)}
          onOpenPlaylist={openPlaylistCollection}
          onOpenLiked={openLikedCollection}
          onOpenArtist={openArtist}
          onOpenCreatePlaylist={() => setCreatePlaylistOpen(true)}
          onOpenSpotifyImport={() => setSpotifyImportOpen(true)}
          onOpenVideos={() =>
            openVideosForQuery(
              currentTrack ? `${currentTrack.name} ${currentTrack.artist} official video` : 'Kesariya Arijit Singh'
            )
          }
          likedTracks={likedTracks}
          userPlaylists={userPlaylists}
          followedArtists={Object.values(followedArtists || {})}
          mobileOpen={mobileMenuOpen}
          onCloseMobile={() => setMobileMenuOpen(false)}
        />

        {/* Compact Tablet Navigation Rail (md to lg) */}
        <nav
          aria-label="Tablet navigation"
          className="hidden w-[72px] shrink-0 flex-col items-center justify-between rounded-xl border border-violet-300/12 bg-[var(--bg-shell)] py-3 md:flex lg:hidden"
        >
          <div className="flex w-full flex-col items-center gap-1.5 px-1.5">
            {(
              [
                { id: 'home', label: 'Home', Icon: Home },
                { id: 'discover', label: 'Discover', Icon: Compass },
                { id: 'search', label: 'Search', Icon: Search },
                { id: 'library', label: 'Library', Icon: Library },
                { id: 'profile', label: 'Profile', Icon: UserRound },
              ] as const
            ).map(({ id, label, Icon }) => {
              const isActive = id === activeTab;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => navigateTo(id, null)}
                  aria-current={isActive ? 'page' : undefined}
                  data-active={isActive ? 'true' : 'false'}
                  title={label}
                  className={`relative flex w-full flex-col items-center justify-center gap-1 rounded-xl py-2.5 text-[10px] font-semibold transition-colors ${
                    isActive
                      ? 'bg-[#8B5CF6]/16 text-[#DDD6FE]'
                      : 'text-zinc-400 hover:bg-white/[0.04] hover:text-white'
                  }`}
                >
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute left-0 top-2.5 bottom-2.5 w-[3px] rounded-r-full bg-[#8B5CF6]"
                    />
                  )}
                  <Icon className="h-5 w-5" strokeWidth={isActive ? 2.4 : 1.9} />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setCreatePlaylistOpen(true)}
            title="Create playlist"
            aria-label="Create playlist"
            className="flex h-10 w-10 items-center justify-center rounded-full bg-white/[0.08] text-zinc-200 transition hover:bg-[#8B5CF6]/30 hover:text-white"
          >
            <Plus className="h-4 w-4" />
          </button>
        </nav>

        <main className="harmonia-main-panel relative isolate flex min-w-0 flex-1 flex-col overflow-hidden rounded-none border-0 bg-[var(--bg-shell)] sm:rounded-xl">
          <div ref={mainScrollRef} className="relative min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-y-contain bg-[var(--bg-shell)] px-4 pt-2 sm:px-6 sm:pt-3">
            {activeView === 'home' && (
              <HomeView
                displayName={displayName}
                currentTrack={currentTrack}
                isPlaying={isPlaying}
                currentTime={currentTime}
                duration={duration}
                onTogglePlay={handleTogglePlay}
                personalizedFeedTracks={verifiedPersonalizedTracks}
                region={region}
                languageFilter={languageFilter}
                onLanguageFilterChange={setLanguageFilter}
                preferredLanguages={preferredLanguages}
                recommendedTracks={recommendedTracks}
                recommendationReason={recommendationReason}
                regionalTracks={verifiedRegionalTracks}
                recentlyPlayed={recentlyPlayed}
                likedCount={likedTracks.length}
                likedTracks={likedTracks}
                playCounts={playCounts}
                playedTracks={playedTracksForHome}
                downloadedIds={downloadedIds}
                downloadingIds={downloadingIds}
                onPlayTrackList={playTrackList}
                onToggleDownload={handleToggleDownload}
                onOpenLiked={openLikedCollection}
                onOpenRecent={openRecentCollection}
                onOpenCollection={openShelfCollection}
                onOpenPersonalise={openPersonalise}
                onOpenArtistName={openArtistByName}
              />
            )}

            {activeView === 'discover' && (
              <DiscoverView
                tracks={discoverTracks}
                globalTracks={verifiedGlobalTracks}
                globalTracksLoading={globalTracksLoading}
                regionalTracks={verifiedRegionalTracks}
                recentlyPlayed={recommendationRecentTracks}
                downloadedIds={downloadedIds}
                downloadingIds={downloadingIds}
                onPlayTrackList={playTrackList}
                onToggleDownload={handleToggleDownload}
                onOpenArtistName={openArtistByName}
                onOpenPersonalise={openPersonalise}
                hiddenTrackIds={hiddenDiscoverSet}
                strictJunkFilter={strictJunkFilter}
                onHideTrack={handleHideFromDiscover}
                onClearHiddenTracks={handleClearHiddenDiscover}
                onRefresh={async () => {
                  const [freshGlobal, freshRegional] = await Promise.all([
                    fetchPlayableDiscoveries('GLOBAL', true),
                    fetchPlayableDiscoveries(region, true),
                  ]);
                  setGlobalTracks(freshGlobal);
                  setGlobalTracksLoaded(true);
                  setRegionalTracks(freshRegional);
                }}
                likedTracks={Object.values(recommendationLikedMap || {})}
                playCounts={playCounts}
                listeningFeedback={listeningFeedback}
                artistAffinity={artistAffinity}
                genreAffinity={genreAffinity}
                preferredLanguages={preferredLanguages}
                favoriteArtists={effectiveFavoriteArtists}
                preferredMoods={preferredMoods}
                region={region}
                onSaveAiPlaylist={handleSaveAiPlaylist}
              />
            )}

            {activeView === 'search' && (
              <SearchView
                query={searchQuery}
                onQueryChange={setSearchQuery}
                activeTab={searchTab}
                onTabChange={setSearchTab}
                region={region}
                languageFilter={languageFilter}
                onLanguageFilterChange={setLanguageFilter}
                drillCollection={drillCollection}
                onClearDrill={() => setDrillCollection(null)}
                onOpenDrill={(kind, id) => setDrillCollection({ kind, id })}
                followedArtists={followedArtists}
                onOpenArtist={openArtist}
                onToggleFollowArtist={handleToggleFollowArtist}
                onOpenArtistName={openArtistByName}
                currentTrackId={currentTrack?.id}
                isPlaying={isPlaying}
                likedIds={likedMap}
                downloadedIds={downloadedIds}
                downloadingIds={downloadingIds}
                onToggleDownload={handleToggleDownload}
                onPlayList={playTrackList}
                onEnqueue={handleEnqueue}
                onToggleLike={handleToggleLike}
                onAddToPlaylist={(t) => setAddToPlaylistTrack(t)}
                onOpenVideoQuery={openVideosForQuery}
                onOpenVideoModal={(vids, selectedId) => {
                  setVideos(vids);
                  setSelectedVideoId(selectedId);
                  setVideoModalOpen(true);
                }}
              />
            )}

            {activeView === 'library' && (
              <LibraryView
                likedMap={likedMap}
                playlists={userPlaylists}
                recentlyPlayed={recentlyPlayed}
                followedArtists={Object.values(followedArtists || {})}
                currentTrackId={currentTrack?.id}
                isPlaying={isPlaying}
                downloadedIds={downloadedIds}
                downloadingIds={downloadingIds}
                onToggleDownload={handleToggleDownload}
                onDownloadAll={handleDownloadAll}
                onPlayList={playTrackList}
                onOpenPlaylist={openPlaylistCollection}
                onEnqueue={handleEnqueue}
                onToggleLike={handleToggleLike}
                onAddToPlaylist={(t) => setAddToPlaylistTrack(t)}
                onOpenCreatePlaylist={() => setCreatePlaylistOpen(true)}
                onDeletePlaylist={handleDeletePlaylist}
                onOpenVideoQuery={openVideosForQuery}
                onOpenArtist={openArtist}
                onToggleFollowArtist={handleToggleFollowArtist}
              />
            )}

            {activeView === 'collection' && activeCollection && (() => {
              const matchedUserPlaylist =
                activeCollection.kind === 'playlist'
                  ? userPlaylists.find((p) => p.id === activeCollection.id)
                  : undefined;
              const liveCollection =
                activeCollection.kind === 'liked'
                  ? { ...activeCollection, tracks: likedTracks }
                  : matchedUserPlaylist
                    ? {
                        ...activeCollection,
                        title: matchedUserPlaylist.name,
                        image: matchedUserPlaylist.image || matchedUserPlaylist.tracks[0]?.image || activeCollection.image,
                        tracks: matchedUserPlaylist.tracks,
                      }
                    : activeCollection;
              return (
                <CollectionView
                  collection={liveCollection}
                  currentTrackId={currentTrack?.id}
                  isPlaying={isPlaying}
                  likedMap={likedMap}
                  downloadedIds={downloadedIds}
                  downloadingIds={downloadingIds}
                  onPlayList={playTrackList}
                  onToggleLike={handleToggleLike}
                  onToggleDownload={handleToggleDownload}
                  onDownloadAll={handleDownloadAll}
                  onEnqueue={handleEnqueue}
                  onAddToPlaylist={(t) => setAddToPlaylistTrack(t)}
                  onOpenVideo={(t) => openVideosForQuery(`${t.name} ${t.artist} official video`)}
                  onOpenArtistName={openArtistByName}
                  isUserEditable={Boolean(matchedUserPlaylist)}
                  onMoveTrack={
                    matchedUserPlaylist
                      ? (fromIdx, toIdx) => handleMovePlaylistTrack(matchedUserPlaylist.id, fromIdx, toIdx)
                      : undefined
                  }
                  onRemoveTrack={
                    matchedUserPlaylist
                      ? (removeIdx) => handleRemovePlaylistTrack(matchedUserPlaylist.id, removeIdx)
                      : undefined
                  }
                  suggestionCandidates={suggestionCandidates}
                />
              );
            })()}

            {activeView === 'artist' && activeArtist && (
              <ArtistView
                target={activeArtist}
                region={region}
                localHistoryTracks={suggestionCandidates}
                followedArtists={followedArtists}
                currentTrackId={currentTrack?.id}
                isPlaying={isPlaying}
                likedMap={likedMap}
                downloadedIds={downloadedIds}
                downloadingIds={downloadingIds}
                onToggleFollow={handleToggleFollowArtist}
                onPlayList={playTrackList}
                onToggleLike={handleToggleLike}
                onToggleDownload={handleToggleDownload}
                onDownloadAll={handleDownloadAll}
                onEnqueue={handleEnqueue}
                onAddToPlaylist={(t) => setAddToPlaylistTrack(t)}
                onOpenVideo={(t) => openVideosForQuery(`${t.name} ${t.artist} official video`)}
                onOpenVideoQuery={openVideosForQuery}
                onOpenAlbum={(album) => void openAlbumCollection(album)}
                onSelectArtist={openArtist}
              />
            )}

            {activeView === 'downloads' && (
              <OfflineDownloadsView
                likedTracks={likedTracks}
                playlists={userPlaylists}
                downloadedIds={downloadedIds}
                downloadingIds={downloadingIds}
                onDownloadAll={handleDownloadAll}
                onPlayList={playTrackList}
                onToast={showToast}
              />
            )}

            {activeView === 'lyrics' && (
              <LyricsView
                track={currentTrack}
                lyrics={lyrics}
                lyricsSynced={lyricsSynced}
                currentTime={currentTime}
                duration={duration}
                onSeekTo={handleSeek}
              />
            )}

            {(activeView === 'profile' || activeView === 'settings') && (
              <ProfileView
                mode={activeView === 'settings' ? 'settings' : 'profile'}
                displayName={displayName}
                region={region}
                preferredLanguages={preferredLanguages}
                favoriteArtists={favoriteArtists}
                preferredMoods={preferredMoods}
                totalPlays={statsSummary.totalPlays}
                uniqueTracks={statsSummary.uniqueTracks}
                likedCount={likedTracks.length}
                user={cloudSync.user}
                isOnline={cloudSync.isOnline}
                syncState={cloudSync.syncState}
                lastSyncedAtMs={cloudSync.lastSyncedAtMs}
                pendingQueueCount={cloudSync.pendingQueueCount}
                syncError={cloudSync.syncError}
                backups={cloudSync.backups}
                eqPreset={eqPreset}
                onChangeEqPreset={(preset) => {
                  setEqPreset(preset);
                  showToast(`Equalizer: ${preset}`);
                }}
                sleepMinutesLeft={sleepMinutesLeft}
                onSetSleepTimer={(mins) => {
                  setSleepMinutesLeft(mins);
                  showToast(mins ? `Sleep timer set for ${mins} minutes` : 'Sleep timer off');
                }}
                quality={quality}
                onChangeQuality={(q) => {
                  setQuality(q);
                  showToast(`Audio quality: ${q}`);
                }}
                playbackRate={playbackRate}
                onChangePlaybackRate={handleChangePlaybackRate}
                crossfadeSeconds={crossfadeSeconds}
                onChangeCrossfadeSeconds={handleChangeCrossfadeSeconds}
                preservesPitch={preservesPitch}
                onTogglePreservesPitch={handleTogglePreservesPitch}
                autoRadioEnabled={autoRadioEnabled}
                onToggleAutoRadio={handleToggleAutoRadio}
                statsSummary={statsSummary}
                onOpenArtistName={openArtistByName}
                onPlayTrack={(t) => playTrackList([t, ...recommendedTracks.filter((x) => x.id !== t.id)], 0)}
                onManualSync={cloudSync.manualSync}
                onCreateBackup={cloudSync.createManualBackup}
                onRestoreBackup={cloudSync.restoreBackup}
                onReviewMigration={cloudSync.openMigrationPreviewIfPending}
                onRunAssistantIntent={(intent) => void executeAssistantIntent(intent)}
                onOpenSettings={() => navigateTo('settings', null)}
                onBackToProfile={() => navigateTo('profile', null)}
                onOpenPersonalise={() => navigateTo('personalise', null)}
                onOpenDownloads={() => navigateTo('downloads', null)}
                onClearCache={handleClearCacheAndRefresh}
                onResetEverything={handleResetEverything}
              />
            )}

            {activeView === 'personalise' && (
              <PersonaliseView
                initialSettings={personalisationSettings}
                detectingLocation={detectingLocation}
                onDetectLocation={handleDetectLocation}
                onBack={handleGoBack}
                onSave={handleSavePersonalisation}
                onReset={handleResetPersonalisation}
                strictJunkFilter={strictJunkFilter}
                onToggleStrictJunkFilter={handleToggleStrictJunkFilter}
                knownArtistNames={[
                  ...new Set(
                    [
                      ...Object.entries(artistAffinity || {})
                        .filter(([, w]) => w > 0)
                        .sort((a, b) => b[1] - a[1])
                        .map(([name]) => name),
                      ...followedArtistNames,
                    ].filter(Boolean)
                  ),
                ]}
              />
            )}
          </div>
        </main>

        <RightPanel
          mode={rightPanelMode}
          onChangeMode={setRightPanelMode}
          currentTrack={currentTrack}
          isPlaying={isPlaying}
          queue={queue}
          suggestedTracks={recommendedTracks}
          currentIndex={currentIndex}
          lyrics={lyrics}
          currentTime={currentTime}
          duration={duration}
          downloadedIds={downloadedIds}
          downloadingIds={downloadingIds}
          onToggleDownload={handleToggleDownload}
          onOpenFullLyrics={() => navigateTo('lyrics', null)}
          onOpenArtistName={openArtistByName}
          onPlayIndex={(idx) => {
            if (queue[idx]) {
              setCurrentIndex(idx);
              startTrackPlayback(queue[idx]);
            }
          }}
          onRemoveIndex={(idx) => {
            const snapshotQueue = queue.slice();
            const snapshotIndex = currentIndex;
            const result = removeQueueItem(queue, currentIndex, idx);
            if (result.queue === queue) return;
            const removedTrack = queue[idx];
            setQueue(result.queue);
            setCurrentIndex(result.currentIndex);
            if (removedTrack) {
              showToast(`Removed "${removedTrack.name}" from queue`, {
                label: 'Undo',
                onAction: () => {
                  setQueue(snapshotQueue);
                  setCurrentIndex(snapshotIndex);
                  if (result.removedCurrent) startTrackPlayback(removedTrack);
                },
              });
            }
            if (!result.removedCurrent) return;

            // Invalidate pending resolver/playback callbacks and stop every engine
            // when the final queued track is removed.
            const nextTrack = result.queue[result.currentIndex] || null;
            if (nextTrack) {
              startTrackPlayback(nextTrack);
              return;
            }

            playbackSeqRef.current += 1;
            fadeCancelRef.current?.();
            fadeCancelRef.current = null;
            currentTrackRef.current = null;
            resolvedPlaybackTrackRef.current = null;
            pendingYtVideoIdRef.current = null;
            candidateUrlsRef.current = [];
            candidateIdxRef.current = 0;
            candidateFailureRef.current = () => {};
            activeEngineRef.current = 'audio';
            activeAudioSlotRef.current = 1;
            [audioRef.current, audioRef2.current].forEach((audio) => {
              if (!audio) return;
              audio.pause();
              audio.removeAttribute('src');
              audio.load();
            });
            try {
              ytPlayerRef.current?.pauseVideo?.();
              ytPlayerRef.current?.stopVideo?.();
            } catch {}
            audioEngine.stopSynthLoop();
            usingSynthRef.current = false;
            setIsPlaying(false);
            setCurrentTime(0);
            setDuration(0);
          }}
          onMoveItem={(fromIdx, toIdx) => {
            const res = reorderQueueItem(queue, currentIndex, fromIdx, toIdx);
            setQueue(res.queue);
            setCurrentIndex(res.currentIndex);
          }}
          onClearQueue={() => {
            if (queue.length <= 1) return;
            const snapshotQueue = queue.slice();
            const snapshotIndex = currentIndex;
            setQueue(currentTrack ? [currentTrack] : []);
            setCurrentIndex(0);
            showToast('Cleared upcoming queue', {
              label: 'Undo',
              onAction: () => {
                setQueue(snapshotQueue);
                setCurrentIndex(snapshotIndex);
              },
            });
          }}
          onSaveQueueAsPlaylist={handleSaveQueueAsPlaylist}
          region={region}
          autoRadioEnabled={autoRadioEnabled}
          onToggleAutoRadio={handleToggleAutoRadio}
          onStartAiRadio={handleStartAiRadio}
          onPlayTrack={(track) => playTrackList([track, ...queue.filter((t) => t.id !== track.id)], 0)}
        />
      </div>

      {/* Bottom Edge-to-Edge Spotify Playback Bar */}
      <PlayerBar
        currentTrack={currentTrack}
        queueLength={queue.length}
        isPlaying={isPlaying}
        currentTime={currentTime}
        duration={duration}
        shuffle={shuffle}
        repeatMode={repeatMode}
        isLiked={Boolean(currentTrack && likedMap[currentTrack.id])}
        isDownloaded={Boolean(currentTrack && downloadedIds.has(currentTrack.id))}
        isDownloading={Boolean(currentTrack && downloadingIds.has(currentTrack.id))}
        volume={volume}
        quality={quality}
        playbackRate={playbackRate}
        lyricsOpen={activeView === 'lyrics'}
        rightPanelMode={rightPanelMode}
        onTogglePlay={handleTogglePlay}
        onPrev={() => advanceTrack(-1, false)}
        onNext={() => advanceTrack(1, false)}
        onToggleShuffle={handleToggleShuffle}
        onCycleRepeat={() => setRepeatMode((r) => ((r + 1) % 3) as RepeatMode)}
        onToggleLike={() => currentTrack && handleToggleLike(currentTrack)}
        onShare={() => {
          if (!currentTrack) return;
          const text = `${currentTrack.name} — ${currentTrack.artist} on MusicKK`;
          navigator.clipboard?.writeText(text).catch(() => {});
          showToast('Track info copied to clipboard');
        }}
        onToggleLyrics={() => {
          if (activeView === 'lyrics') handleGoBack();
          else navigateTo('lyrics', null);
        }}
        onToggleRightPanel={(target) => {
          setRightPanelMode((prev) => (prev === target ? 'closed' : target));
        }}
        onOpenExpanded={() => setExpandedPlayerOpen(true)}
        onOpenVideo={() =>
          openVideosForQuery(
            currentTrack ? `${currentTrack.name} ${currentTrack.artist} official video` : 'Kesariya Arijit Singh'
          )
        }
        onSeek={handleSeek}
        onVolumeChange={setVolume}
        onCycleQuality={() => {
          const nextQ = cycleQuality(quality);
          setQuality(nextQ);
          showToast(`Audio quality: ${nextQ}`);
        }}
        onCyclePlaybackSpeed={handleCyclePlaybackSpeed}
        onDownload={() => currentTrack && void handleToggleDownload(currentTrack)}
        onOpenArtistName={openArtistByName}
      />

      {/* Expandable Full-Screen Spotify Now Playing Overlay */}
      <ExpandedPlayer
        open={expandedPlayerOpen}
        track={currentTrack}
        isPlaying={isPlaying}
        currentTime={currentTime}
        duration={duration}
        shuffle={shuffle}
        repeatMode={repeatMode}
        isLiked={Boolean(currentTrack && likedMap[currentTrack.id])}
        isDownloaded={Boolean(currentTrack && downloadedIds.has(currentTrack.id))}
        isDownloading={Boolean(currentTrack && downloadingIds.has(currentTrack.id))}
        quality={quality}
        playbackRate={playbackRate}
        queueCount={queue.length}
        lyrics={lyrics}
        lyricsSynced={lyricsSynced}
        onClose={() => setExpandedPlayerOpen(false)}
        onTogglePlay={handleTogglePlay}
        onPrev={() => advanceTrack(-1, false)}
        onNext={() => advanceTrack(1, false)}
        onToggleShuffle={handleToggleShuffle}
        onCycleRepeat={() => setRepeatMode((r) => ((r + 1) % 3) as RepeatMode)}
        onToggleLike={() => currentTrack && handleToggleLike(currentTrack)}
        onToggleDownload={() => currentTrack && handleToggleDownload(currentTrack)}
        onSeek={handleSeek}
        onOpenQueue={() => {
          setRightPanelMode('queue');
        }}
        onOpenVideo={() =>
          openVideosForQuery(
            currentTrack ? `${currentTrack.name} ${currentTrack.artist} official video` : 'Kesariya Arijit Singh'
          )
        }
        onShare={() => {
          if (!currentTrack) return;
          const text = `${currentTrack.name} — ${currentTrack.artist} on MusicKK`;
          navigator.clipboard?.writeText(text).catch(() => {});
          showToast('Track info copied to clipboard');
        }}
        onCycleQuality={() => {
          const nextQ = cycleQuality(quality);
          setQuality(nextQ);
          showToast(`Audio quality: ${nextQ}`);
        }}
        onCyclePlaybackSpeed={handleCyclePlaybackSpeed}
        onSaveQueueAsPlaylist={handleSaveQueueAsPlaylist}
        suggestionCandidates={suggestionCandidates}
        onPlaySuggested={(track) => {
          playTrackList([track], 0);
          setExpandedPlayerOpen(true);
        }}
        onEnqueueSuggested={handleEnqueue}
        onAddSuggestedToPlaylist={(track) => setAddToPlaylistTrack(track)}
        onOpenArtistName={openArtistByName}
      />

      {/* Mobile 5-Tab Bottom Navigation Bar — hidden on tablet (md+) where rail takes over */}
      <nav
        aria-label="Mobile navigation"
        className="relative z-30 grid shrink-0 grid-cols-5 border-t border-violet-300/12 bg-[var(--bg-shell)] py-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))] md:hidden"
      >
        {(
          [
            { id: 'home', label: 'Home', Icon: Home },
            { id: 'discover', label: 'Discover', Icon: Compass },
            { id: 'search', label: 'Search', Icon: Search },
            { id: 'library', label: 'Library', Icon: Library },
            { id: 'profile', label: 'Profile', Icon: UserRound },
          ] as const
        ).map(({ id, label, Icon }) => {
          const isActive = id === activeTab;
          return (
            <button
              key={id}
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                navigateTo(id, null);
              }}
              aria-current={isActive ? 'page' : undefined}
              data-active={isActive ? 'true' : 'false'}
              className={`relative flex min-h-[44px] flex-col items-center justify-center gap-0.5 border-0 text-[10px] font-semibold no-underline transition-colors focus-visible:outline-offset-[-2px] active:scale-95 ${
                isActive ? 'text-[#A78BFA]' : 'text-zinc-400 hover:text-white'
              }`}
            >
              {id === activeTab ? (
                <span
                  key={`indicator-${activeTab}`}
                  aria-hidden="true"
                  data-nav-indicator="active"
                  className="pointer-events-none absolute top-0 h-[2.5px] w-7 rounded-full bg-gradient-to-r from-[#8B5CF6] to-[#DDD6FE] shadow-[0_0_10px_rgba(139,92,246,0.75)]"
                />
              ) : null}
              <Icon className="h-5 w-5" strokeWidth={isActive ? 2.4 : 1.9} />
              <span className={isActive ? 'font-bold text-[#DDD6FE]' : 'font-medium text-zinc-400'}>
                {label}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Modals */}
      <CreatePlaylistModal
        open={createPlaylistOpen}
        defaultName={`My Mix #${userPlaylists.length + 1}`}
        queueCount={queue.length}
        onClose={() => setCreatePlaylistOpen(false)}
        onCreate={(name, includeQueue) => handleCreatePlaylist(name, includeQueue)}
      />

      <AddToPlaylistModal
        track={addToPlaylistTrack}
        playlists={userPlaylists}
        onClose={() => setAddToPlaylistTrack(null)}
        onAdd={handleAddTrackToPlaylist}
        onCreateAndAdd={(name, track) => handleCreatePlaylist(name, false, track)}
      />

      <SpotifyImportModal
        open={spotifyImportOpen}
        onClose={() => setSpotifyImportOpen(false)}
        onImportSpotifyUrl={handleImportSpotifyUrl}
      />

      <VideoModal
        open={videoModalOpen}
        videos={videos}
        selectedId={selectedVideoId}
        query={videoSearchQuery}
        loading={videoSearchLoading}
        error={videoSearchError}
        onSearch={openVideosForQuery}
        onSelectVideo={setSelectedVideoId}
        onClose={() => setVideoModalOpen(false)}
      />

      <MigrationPreviewModal
        open={Boolean(cloudSync.migrationPrompt)}
        email={cloudSync.migrationPrompt?.email || null}
        diff={cloudSync.migrationPrompt?.diff || null}
        onResolve={cloudSync.resolveMigration}
      />

      {welcomeVisible && (
        <WelcomeExperience
          hasCompletedSetup={welcomeSetupComplete}
          initialMoods={preferredMoods}
          onComplete={(moods) => {
            setPreferredMoods(moods);
            try {
              localStorage.setItem('musick_mood_setup_complete_v1', 'true');
            } catch {
              // Continue into the app even when local storage is unavailable.
            }
            setWelcomeVisible(false);
          }}
        />
      )}

      <OfflineIndicator />

      {/* Subtle Interactive Toast with optional Undo */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-32 left-1/2 z-50 flex max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-3 rounded-full border border-violet-300/25 bg-[#19112b]/95 px-4 py-2 text-xs font-semibold text-white shadow-2xl backdrop-blur-md md:bottom-24 ${
            toast.actionLabel ? 'pointer-events-auto' : 'pointer-events-none'
          }`}
        >
          <span className="truncate">{toast.message}</span>
          {toast.actionLabel && toast.onAction && (
            <button
              type="button"
              onClick={() => {
                const action = toast.onAction;
                setToast(null);
                action?.();
              }}
              className="shrink-0 rounded-full bg-[#8B5CF6] px-2.5 py-0.5 text-[11px] font-bold text-white transition hover:bg-[#A78BFA]"
            >
              {toast.actionLabel}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
