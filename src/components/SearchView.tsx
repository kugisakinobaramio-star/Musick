import {
  ArrowLeft,
  ChevronRight,
  Disc3,
  ListMusic,
  Music2,
  Play,
  Search as SearchIcon,
  Sparkles,
  Trash2,
  UserCheck,
  UserPlus,
  UserRound,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ARTWORK, QUICK_SEARCH_CHIPS } from '../data/catalog';
import type {
  ArtistTarget,
  FollowedArtist,
  MusicLanguage,
  MusicRegion,
  SearchTab,
  Track,
  VideoResult,
} from '../types/music';
import { fetchAiSearch, filterTracksWithAi } from '../utils/aiApi';
import { CACHE_CLEARED_EVENT, type CacheClearedEventDetail } from '../utils/appReset';
import {
  areArtistNamesEquivalent,
  dedupeCanonicalTracks,
  doesTrackBelongToArtist,
  isArtistFollowed,
} from '../utils/artistProfile';
import {
  applyAiTrackClassifications,
  buildTrackMetaCacheKey,
  getArtistInitials,
  loadAiTrackMetaCache,
  mergeAiTrackMetaCache,
  saveAiTrackMetaCache,
  scoreSearchCandidateSmart,
  type AiTrackMetaEntry,
} from '../utils/artistSearch';
import {
  fetchTracksByArtist,
  loadCollectionTracks,
  searchAlbums,
  searchArtists,
  searchPlaylists,
  searchSongs,
  searchVideos,
} from '../utils/musicApi';
import { normalizeDiscoverLanguage } from '../utils/playerEngine';
import { CoverImage } from './CoverImage';
import { TrackRow } from './TrackRow';

interface SearchViewProps {
  query: string;
  onQueryChange: (q: string) => void;
  activeTab: SearchTab;
  onTabChange: (tab: SearchTab) => void;
  region: MusicRegion;
  languageFilter: MusicLanguage | 'All';
  onLanguageFilterChange: (lang: MusicLanguage | 'All') => void;
  drillCollection: { kind: 'albums' | 'playlists' | 'artists'; id: string } | null;
  onClearDrill: () => void;
  onOpenDrill: (kind: 'albums' | 'playlists' | 'artists', id: string) => void;
  followedArtists?: Record<string, FollowedArtist>;
  onOpenArtist?: (artist: ArtistTarget) => void;
  onToggleFollowArtist?: (artist: ArtistTarget) => void;
  onOpenArtistName?: (artistName: string) => void;
  currentTrackId?: string;
  isPlaying: boolean;
  likedIds: Record<string, Track>;
  downloadedIds: Set<string>;
  downloadingIds: Set<string>;
  onPlayList: (tracks: Track[], startIndex: number) => void;
  onEnqueue: (track: Track) => void;
  onToggleLike: (track: Track) => void;
  onToggleDownload: (track: Track) => void;
  onAddToPlaylist: (track: Track) => void;
  onOpenVideoQuery: (query: string) => void;
  onOpenVideoModal: (videos: VideoResult[], selectedId: string) => void;
}

const RECENT_SEARCHES_KEY = 'musick_recent_searches_v1';

const TABS: Array<{ id: SearchTab; label: string }> = [
  { id: 'songs', label: 'Songs' },
  { id: 'artists', label: 'Artists' },
  { id: 'albums', label: 'Albums' },
  { id: 'playlists', label: 'Playlists' },
  { id: 'videos', label: 'Videos' },
];

const SUGGESTION_ROWS = [
  {
    id: 'anime',
    title: 'Anime songs',
    subtitle: 'Popular J-Pop & OST picks',
    query: 'Anime OST J-Pop hits',
    image: ARTWORK.jpopTokyo,
  },
  {
    id: 'lofi',
    title: 'LoFi chill',
    subtitle: 'Relax & late-night vibe',
    query: 'LoFi chill night study',
    image: ARTWORK.nightStudy,
  },
  {
    id: 'hindi-night',
    title: 'Late night Hindi',
    subtitle: 'Soulful vocals with lyrics',
    query: 'Arijit Singh midnight romantic',
    image: ARTWORK.hindiMidnight,
  },
  {
    id: 'gaming',
    title: 'Energy & workout',
    subtitle: 'Power up your mood',
    query: 'Workout high energy hits',
    image: ARTWORK.workoutFocus,
  },
];

const AI_PROMPTS = [
  'Late night Hindi drive in the rain',
  'Sad anime OST with soaring vocals',
  'Upbeat 2000s English road trip',
  'Dark moody synthwave for coding',
  'Soulful Punjabi acoustic chill',
];

function loadRecentSearches(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_SEARCHES_KEY);
    if (!raw) return ['anime', 'lofi', 'arijit', 'midnight'];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.filter((x): x is string => typeof x === 'string' && x.trim().length > 0).slice(0, 8);
    }
  } catch {
    // Ignore storage read errors.
  }
  return [];
}

function saveRecentSearches(items: string[]) {
  try {
    localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(items.slice(0, 8)));
  } catch {
    // Ignore storage write errors.
  }
}

export function SearchView({
  query,
  onQueryChange,
  activeTab,
  onTabChange,
  region,
  languageFilter,
  onLanguageFilterChange,
  drillCollection,
  onClearDrill,
  onOpenDrill,
  followedArtists = {},
  onOpenArtist,
  onToggleFollowArtist,
  onOpenArtistName,
  currentTrackId,
  isPlaying,
  likedIds,
  downloadedIds,
  downloadingIds,
  onPlayList,
  onEnqueue,
  onToggleLike,
  onToggleDownload,
  onAddToPlaylist,
  onOpenVideoQuery,
  onOpenVideoModal,
}: SearchViewProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const seqRef = useRef(0);

  const [prioritizeLyrics, setPrioritizeLyrics] = useState(true);
  const [includeCatalogue, setIncludeCatalogue] = useState(false);
  const [songPage, setSongPage] = useState(0);
  const [canLoadMoreSongs, setCanLoadMoreSongs] = useState(false);
  const [loadingMoreSongs, setLoadingMoreSongs] = useState(false);
  const [loadMoreError, setLoadMoreError] = useState('');
  const [loading, setLoading] = useState(false);
  const [songs, setSongs] = useState<Track[]>([]);
  const [albums, setAlbums] = useState<
    Array<{ id: string; name: string; subtitle: string; image: string }>
  >([]);
  const [playlists, setPlaylists] = useState<
    Array<{ id: string; name: string; subtitle: string; image: string }>
  >([]);
  const [artists, setArtists] = useState<
    Array<{ id: string; name: string; subtitle: string; image: string }>
  >([]);
  const [videos, setVideos] = useState<VideoResult[]>([]);
  const [drillMeta, setDrillMeta] = useState<{ title: string; subtitle: string } | null>(null);
  const [matchedTopArtist, setMatchedTopArtist] = useState<{
    id: string;
    name: string;
    subtitle: string;
    image: string;
  } | null>(null);
  const [searchError, setSearchError] = useState('');
  const [aiMode, setAiMode] = useState(false);
  const [aiInterpretation, setAiInterpretation] = useState('');
  const [aiVibeTags, setAiVibeTags] = useState<string[]>([]);
  const [recentSearches, setRecentSearches] = useState<string[]>(() => loadRecentSearches());
  const [showFilters, setShowFilters] = useState(false);
  const [aiMetaCache, setAiMetaCache] = useState<Record<string, AiTrackMetaEntry>>(() =>
    loadAiTrackMetaCache()
  );
  const aiMetaCacheRef = useRef(aiMetaCache);
  aiMetaCacheRef.current = aiMetaCache;
  const [homonymTracks, setHomonymTracks] = useState<Track[]>([]);
  const [showHomonymTracks, setShowHomonymTracks] = useState(false);

  const knownArtistNames = useMemo(
    () => Object.values(followedArtists || {}).map((a) => a?.name).filter(Boolean),
    [followedArtists]
  );

  useEffect(() => {
    const onCacheCleared = (event: Event) => {
      const detail = (event as CustomEvent<CacheClearedEventDetail | undefined>).detail;
      setAiMetaCache({});
      aiMetaCacheRef.current = {};
      if (!detail || detail.includeRecentSearches !== false) {
        setRecentSearches([]);
      }
    };
    window.addEventListener(CACHE_CLEARED_EVENT, onCacheCleared);
    return () => window.removeEventListener(CACHE_CLEARED_EVENT, onCacheCleared);
  }, []);

  const pushRecentSearch = (term: string) => {
    const clean = term.trim();
    if (clean.length < 2) return;
    setRecentSearches((prev) => {
      const next = [clean, ...prev.filter((item) => item.toLowerCase() !== clean.toLowerCase())].slice(0, 8);
      saveRecentSearches(next);
      return next;
    });
  };

  const runAiSearch = async (promptText: string) => {
    const clean = promptText.trim();
    if (!clean) return;
    pushRecentSearch(clean);
    const seq = ++seqRef.current;
    onClearDrill();
    if (activeTab !== 'songs') onTabChange('songs');
    setLoading(true);
    setSearchError('');
    setAiInterpretation('');
    setAiVibeTags([]);
    try {
      const res = await fetchAiSearch({ query: clean, region, language: languageFilter });
      if (seq !== seqRef.current) return;
      setSongs(res.tracks);
      setAiInterpretation(res.interpretation);
      setAiVibeTags(res.vibeTags);
      setCanLoadMoreSongs(false);
    } catch (err) {
      if (seq === seqRef.current) {
        setSongs([]);
        setSearchError(err instanceof Error ? err.message : 'AI search failed. Try again.');
      }
    } finally {
      if (seq === seqRef.current) setLoading(false);
    }
  };

  useEffect(() => {
    if (aiMode && !drillCollection) {
      return;
    }
    const seq = ++seqRef.current;
    const rawQuery = query.trim();
    if (!drillCollection && activeTab === 'videos' && !rawQuery) {
      setVideos([]);
      setSearchError('');
      setLoading(false);
      return;
    }

    const timer = window.setTimeout(async () => {
      setLoading(true);
      setSearchError('');
      setHomonymTracks([]);
      setShowHomonymTracks(false);
      try {
        if (drillCollection) {
          const detail = await loadCollectionTracks(drillCollection.kind, drillCollection.id);
          if (seq !== seqRef.current) return;
          setDrillMeta({ title: detail.title, subtitle: detail.subtitle });
          setSongs(detail.tracks);
        } else {
          setDrillMeta(null);
          if (activeTab === 'songs') {
            const wordCount = rawQuery ? rawQuery.split(/\s+/).length : 0;
            const shouldProbeArtist = rawQuery.length >= 2 && wordCount <= 4;

            const [songRes, artistRes] = await Promise.all([
              searchSongs(rawQuery, {
                region,
                prioritizeLyrics,
                languageFilter,
                includeCatalogue,
                page: 0,
                knownArtistNames,
              }),
              shouldProbeArtist ? searchArtists(rawQuery) : Promise.resolve({ artists: [] }),
            ]);
            if (seq !== seqRef.current) return;

            const exactCandidate = artistRes.artists.find(
              (a) => areArtistNamesEquivalent(a.name, rawQuery) && !a.id.startsWith('mb-art:')
            );
            const exactFanMatch = exactCandidate?.subtitle?.match(/^(\d+(?:\.\d+)?)\s*([KM])?\s*fans/i);
            const exactFans = exactFanMatch
              ? Number(exactFanMatch[1]) *
                (exactFanMatch[2]?.toUpperCase() === 'M'
                  ? 1_000_000
                  : exactFanMatch[2]?.toUpperCase() === 'K'
                    ? 1_000
                    : 1)
              : null;
            const topNonMbArtist = artistRes.artists.find((a) => !a.id.startsWith('mb-art:')) || null;
            const exactArtistHit =
              exactCandidate && (exactCandidate === topNonMbArtist || (exactFans !== null && exactFans >= 10_000))
                ? exactCandidate
                : topNonMbArtist || exactCandidate || null;

            const equivalentArtistIds = artistRes.artists
              .filter(
                (a) => !a.id.startsWith('mb-art:') && areArtistNamesEquivalent(a.name, rawQuery)
              )
              .map((a) => a.id);

            setMatchedTopArtist(exactArtistHit || null);

            let initialTracks = songRes.tracks;
            const preferArtistMode = Boolean(exactArtistHit || songRes.matchedArtistQuery);
            const artistTargetName = exactArtistHit?.name || rawQuery;

            if (preferArtistMode && rawQuery) {
              try {
                const artistDiscog = await fetchTracksByArtist(
                  artistTargetName,
                  region,
                  prioritizeLyrics,
                  equivalentArtistIds
                );
                if (seq !== seqRef.current) return;
                if (artistDiscog.length > 0) {
                  const langNorm = languageFilter === 'All'
                    ? null
                    : normalizeDiscoverLanguage(languageFilter) || languageFilter;
                  const mergedTracks = dedupeCanonicalTracks([...artistDiscog, ...initialTracks])
                    .filter(
                      (t) =>
                        !langNorm ||
                        (normalizeDiscoverLanguage(t.language) || t.language) === langNorm
                    )
                    .sort((a, b) =>
                      scoreSearchCandidateSmart(b, artistTargetName, { preferArtistMatch: true }) -
                      scoreSearchCandidateSmart(a, artistTargetName, { preferArtistMatch: true })
                    );
                  initialTracks = mergedTracks;
                }
              } catch {
                // Keep initial searchSongs results when artist profile lookup fails.
              }
            }

            const cleanedInitial = applyAiTrackClassifications(initialTracks, aiMetaCacheRef.current, {
              dropJunk: true,
            });
            const partitionArtistResults = (list: Track[]) => {
              if (!preferArtistMode || !rawQuery) {
                return { primary: list, homonyms: [] as Track[] };
              }
              const owned = list.filter((t) => doesTrackBelongToArtist(t, artistTargetName));
              const unrelated = list.filter((t) => !doesTrackBelongToArtist(t, artistTargetName));
              if (owned.length >= 1) {
                return { primary: owned, homonyms: unrelated };
              }
              return { primary: list, homonyms: [] as Track[] };
            };

            const partitioned = partitionArtistResults(cleanedInitial);
            setSongs(partitioned.primary);
            setHomonymTracks(partitioned.homonyms);
            setSongPage(0);
            setCanLoadMoreSongs(Boolean(rawQuery) && partitioned.primary.length > 0);
            setLoadingMoreSongs(false);
            setLoadMoreError('');

            // Always run Gemini relevance & artist-intent verification on non-empty song searches
            if (rawQuery && cleanedInitial.length > 0) {
              filterTracksWithAi({
                tracks: cleanedInitial.slice(0, 28),
                targetArtist: preferArtistMode ? artistTargetName : undefined,
                targetLanguage: languageFilter !== 'All' ? languageFilter : undefined,
                requireRelevance: true,
              })
                .then((aiRes) => {
                  if (seq !== seqRef.current || !aiRes.results.length) return;
                  const byId = new Map(cleanedInitial.map((t) => [t.id, t]));
                  const incoming = aiRes.results
                    .filter((item) => !aiRes.fallback || item.isJunk)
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
                  if (incoming.length) {
                    setAiMetaCache((prev) => {
                      const next = mergeAiTrackMetaCache(prev, incoming);
                      saveAiTrackMetaCache(next);
                      return next;
                    });
                  }

                  const aiMap = Object.fromEntries(aiRes.results.map((item) => [item.id, item]));
                  const verified = applyAiTrackClassifications(cleanedInitial, aiMap, {
                    dropJunk: true,
                    requireArtistMatch: preferArtistMode,
                  });
                  const targetLang =
                    languageFilter !== 'All'
                      ? normalizeDiscoverLanguage(languageFilter) || languageFilter
                      : null;
                  const filteredByLang = targetLang
                    ? verified.filter(
                        (t) =>
                          (normalizeDiscoverLanguage(t.language) || t.language) === targetLang
                      )
                    : verified;

                  const reranked = aiRes.fallback
                    ? filteredByLang
                    : [...filteredByLang].sort((a, b) => {
                        if (preferArtistMode) {
                          const aMatch = aiMap[a.id]?.artistMatch ? 1 : 0;
                          const bMatch = aiMap[b.id]?.artistMatch ? 1 : 0;
                          if (aMatch !== bMatch) return bMatch - aMatch;
                        }
                        const aRel = aiMap[a.id]?.relevance ?? 50;
                        const bRel = aiMap[b.id]?.relevance ?? 50;
                        return bRel - aRel;
                      });

                  if (reranked.length >= 2 || languageFilter !== 'All') {
                    const nextPartition = partitionArtistResults(reranked);
                    setSongs(nextPartition.primary);
                    if (nextPartition.homonyms.length > 0 || reranked.length === 0) {
                      setHomonymTracks(nextPartition.homonyms);
                    }
                  }
                })
                .catch(() => {
                  // Deterministic ranking remains active if Gemini AI call fails.
                });
            }

            // Auto-enrich descriptive multi-word searches when regular catalog lookup is sparse
            if (wordCount >= 4 && partitioned.primary.length < 4 && !aiMode) {
              fetchAiSearch({ query: rawQuery, region, language: languageFilter, silent: true })
                .then((aiRes) => {
                  if (seq !== seqRef.current || !aiRes.tracks.length) return;
                  setSongs((prev) => dedupeCanonicalTracks([...prev, ...aiRes.tracks]));
                  if (!aiInterpretation && aiRes.interpretation) {
                    setAiInterpretation(aiRes.interpretation);
                  }
                  if (aiRes.vibeTags?.length) {
                    setAiVibeTags(aiRes.vibeTags);
                  }
                })
                .catch(() => {
                  // Keep normal results silently if AI search enrichment fails.
                });
            }
          } else if (activeTab === 'albums') {
            setMatchedTopArtist(null);
            const res = await searchAlbums(rawQuery);
            if (seq !== seqRef.current) return;
            setAlbums(res.albums);
          } else if (activeTab === 'playlists') {
            setMatchedTopArtist(null);
            const res = await searchPlaylists(rawQuery);
            if (seq !== seqRef.current) return;
            setPlaylists(res.playlists);
          } else if (activeTab === 'artists') {
            setMatchedTopArtist(null);
            const res = await searchArtists(rawQuery);
            if (seq !== seqRef.current) return;
            setArtists(res.artists);
          } else if (activeTab === 'videos') {
            setMatchedTopArtist(null);
            const res = await searchVideos(rawQuery);
            if (seq !== seqRef.current) return;
            setVideos(res);
          }
        }
      } catch {
        if (seq === seqRef.current) {
          setSearchError('Search is temporarily unavailable. Check your connection and try again.');
          setSongs([]);
          setAlbums([]);
          setPlaylists([]);
          setArtists([]);
          setVideos([]);
          setDrillMeta(null);
          setMatchedTopArtist(null);
          setCanLoadMoreSongs(false);
          setLoadMoreError('');
        }
      } finally {
        if (seq === seqRef.current) setLoading(false);
      }
    }, 180);

    return () => window.clearTimeout(timer);
  }, [query, activeTab, drillCollection, region, prioritizeLyrics, languageFilter, includeCatalogue, aiMode, knownArtistNames]);

  const handleLoadMoreSongs = async () => {
    const rawQuery = query.trim();
    if (!rawQuery || loadingMoreSongs || !canLoadMoreSongs || drillCollection) return;
    const requestSeq = seqRef.current;
    const nextPage = songPage + 1;
    setLoadingMoreSongs(true);
    setLoadMoreError('');
    try {
      const result = await searchSongs(rawQuery, {
        region,
        prioritizeLyrics,
        languageFilter,
        includeCatalogue,
        page: nextPage,
        knownArtistNames,
      });
      if (requestSeq !== seqRef.current) return;

      const existingIds = new Set(songs.map((track) => track.id));
      const existingKeys = new Set(
        songs.map((track) =>
          track.name.toLowerCase().trim() + '::' + track.artist.toLowerCase().trim()
        )
      );
      const newTracks = result.tracks.filter((track) => {
        if (!track?.id || existingIds.has(track.id)) return false;
        const key = track.name.toLowerCase().trim() + '::' + track.artist.toLowerCase().trim();
        if (existingKeys.has(key)) return false;
        existingIds.add(track.id);
        existingKeys.add(key);
        return true;
      });
      setSongs((previous) => [...previous, ...newTracks]);
      setSongPage(nextPage);
      setCanLoadMoreSongs(newTracks.length > 0);
      if (newTracks.length === 0) setLoadMoreError('There are no additional matches for this search.');
    } catch {
      if (requestSeq === seqRef.current) {
        setCanLoadMoreSongs(false);
        setLoadMoreError('Could not load more results. Try the search again.');
      }
    } finally {
      if (requestSeq === seqRef.current) setLoadingMoreSongs(false);
    }
  };

  const hasActiveQuery = query.trim().length > 0 || Boolean(drillCollection);
  const showLandingDiscovery = !hasActiveQuery && !aiMode && activeTab === 'songs';

  return (
    <section aria-label="Search music and videos" className="mx-auto w-full max-w-5xl space-y-6 pb-12 pt-1">
      {/* Bold Minimal Header matching Screen 3 */}
      <div className="flex items-end justify-between gap-3 px-0.5">
        <h1 className="text-3xl font-extrabold tracking-tight text-white sm:text-4xl">Search</h1>
        <button
          type="button"
          onClick={() => setShowFilters((v) => !v)}
          className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
            showFilters || languageFilter !== 'All' || includeCatalogue
              ? 'bg-[#8B5CF6]/20 text-[#DDD6FE] ring-1 ring-violet-400/35'
              : 'text-zinc-400 hover:bg-white/[0.06] hover:text-white'
          }`}
        >
          {languageFilter !== 'All' ? languageFilter : 'Filters'}
        </button>
      </div>

      {/* Sleek Rounded Search Pill with Integrated AI Search Toggle */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onClearDrill();
          if (query.trim()) pushRecentSearch(query);
          if (aiMode) void runAiSearch(query);
        }}
        className={`flex h-13 items-center gap-2.5 rounded-2xl border px-3.5 transition-all sm:h-14 sm:px-4 ${
          aiMode
            ? 'border-violet-400/60 bg-[#1a1033] shadow-[0_0_24px_rgba(139,92,246,0.22)]'
            : 'border-violet-200/10 bg-[#151120] focus-within:border-violet-400/45 focus-within:bg-[#191328]'
        }`}
      >
        {aiMode ? (
          <Sparkles className="h-5 w-5 shrink-0 text-[#A78BFA]" />
        ) : (
          <SearchIcon className="h-5 w-5 shrink-0 text-zinc-400" />
        )}
        <label htmlFor="harmonia-search-input" className="sr-only">
          Search songs, artists, albums, or describe a vibe
        </label>
        <input
          id="harmonia-search-input"
          ref={inputRef}
          type="text"
          value={query}
          onChange={(e) => {
            onClearDrill();
            onQueryChange(e.target.value);
          }}
          placeholder={
            aiMode
              ? 'Describe a mood, vibe, or "songs like..."'
              : 'Search songs, artists, albums...'
          }
          autoComplete="off"
          className="min-w-0 flex-1 bg-transparent text-sm font-medium text-white placeholder-zinc-400 focus:outline-none sm:text-[15px]"
        />
        {query && (
          <button
            type="button"
            onClick={() => {
              onClearDrill();
              onQueryChange('');
              setAiInterpretation('');
              setAiVibeTags([]);
              inputRef.current?.focus();
            }}
            aria-label="Clear search query"
            className="rounded-full p-1.5 text-zinc-400 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        )}
        <button
          type="button"
          onClick={() => {
            const next = !aiMode;
            setAiMode(next);
            setSearchError('');
            if (!next) {
              setAiInterpretation('');
              setAiVibeTags([]);
            } else if (query.trim().length >= 3) {
              void runAiSearch(query);
            }
          }}
          aria-pressed={aiMode}
          className={`inline-flex shrink-0 items-center gap-1 rounded-full px-3 py-1.5 text-xs font-bold transition-all ${
            aiMode
              ? 'musickk-glow-btn'
              : 'bg-white/[0.08] text-zinc-200 hover:bg-violet-500/25 hover:text-white'
          }`}
        >
          <Sparkles className="h-3.5 w-3.5" />
          <span>AI</span>
        </button>
      </form>

      {/* Expandable Language & Search Filters */}
      {showFilters && (
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-violet-200/10 bg-[#120d1f] p-3">
          {(['All', 'Hindi', 'English', 'J-Pop'] as const).map((lang) => (
            <button
              key={lang}
              type="button"
              onClick={() => onLanguageFilterChange(lang)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors ${
                languageFilter === lang
                  ? 'musickk-glow-btn'
                  : 'bg-white/[0.06] text-zinc-300 hover:bg-white/[0.12] hover:text-white'
              }`}
            >
              {lang}
            </button>
          ))}
          <label className="ml-auto flex cursor-pointer items-center gap-1.5 rounded-full bg-white/[0.05] px-3 py-1.5 text-[11px] font-semibold text-zinc-300">
            <input
              type="checkbox"
              checked={prioritizeLyrics}
              onChange={(e) => setPrioritizeLyrics(e.target.checked)}
              className="h-3.5 w-3.5 accent-[#8B5CF6]"
            />
            <span>Lyrics priority</span>
          </label>
          {activeTab === 'songs' && (
            <label
              title="Adds a broader metadata catalogue. Some entries may not have a playable stream."
              className="flex cursor-pointer items-center gap-1.5 rounded-full bg-white/[0.05] px-3 py-1.5 text-[11px] font-semibold text-zinc-300"
            >
              <input
                type="checkbox"
                checked={includeCatalogue}
                onChange={(event) => setIncludeCatalogue(event.target.checked)}
                className="h-3.5 w-3.5 accent-[#8B5CF6]"
              />
              <span>Wider catalogue</span>
            </label>
          )}
        </div>
      )}

      {/* Landing Discovery Layout matching Screen 3 */}
      {showLandingDiscovery ? (
        <div className="space-y-7">
          {/* Suggestions Vertical Rows */}
          <div>
            <div className="mb-3 flex items-center justify-between px-0.5">
              <h2 className="text-base font-bold text-white">Suggestions</h2>
              <button
                type="button"
                onClick={() => {
                  setAiMode(true);
                  inputRef.current?.focus();
                }}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#A78BFA] hover:text-[#DDD6FE]"
              >
                AI Mode <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="space-y-1">
              {SUGGESTION_ROWS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onClearDrill();
                    onQueryChange(item.query);
                    pushRecentSearch(item.title);
                  }}
                  className="group flex w-full items-center gap-3.5 rounded-2xl px-2 py-2.5 text-left transition-colors hover:bg-white/[0.06]"
                >
                  <div className="h-12 w-12 shrink-0 overflow-hidden rounded-xl bg-[#181228] ring-1 ring-white/10">
                    <CoverImage
                      src={item.image}
                      alt={item.title}
                      className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-bold text-white">{item.title}</div>
                    <div className="truncate text-xs text-zinc-400">{item.subtitle}</div>
                  </div>
                  <ChevronRight className="h-4 w-4 shrink-0 text-zinc-500 transition-transform group-hover:translate-x-0.5 group-hover:text-white" />
                </button>
              ))}
            </div>
          </div>

          {/* Recent Searches Chips */}
          {recentSearches.length > 0 && (
            <div>
              <div className="mb-3 flex items-center justify-between px-0.5">
                <h2 className="text-base font-bold text-white">Recent Searches</h2>
                <button
                  type="button"
                  onClick={() => {
                    setRecentSearches([]);
                    saveRecentSearches([]);
                  }}
                  aria-label="Clear recent searches"
                  className="rounded-full p-1.5 text-zinc-500 transition-colors hover:bg-white/[0.06] hover:text-zinc-200"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                {recentSearches.map((term) => (
                  <button
                    key={term}
                    type="button"
                    onClick={() => {
                      onClearDrill();
                      onQueryChange(term);
                    }}
                    className="rounded-full border border-violet-300/15 bg-[#151024] px-4 py-1.5 text-xs font-semibold text-zinc-200 transition-colors hover:border-violet-400/45 hover:bg-[#211838] hover:text-white"
                  >
                    {term}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Quick Filters 4-Card Icon Grid */}
          <div>
            <h2 className="mb-3 px-0.5 text-base font-bold text-white">Quick Filters</h2>
            <div className="grid grid-cols-4 gap-2.5 sm:gap-3.5">
              {(
                [
                  { id: 'songs' as const, label: 'Songs', Icon: Music2 },
                  { id: 'artists' as const, label: 'Artists', Icon: UserRound },
                  { id: 'albums' as const, label: 'Albums', Icon: Disc3 },
                  { id: 'playlists' as const, label: 'Playlists', Icon: ListMusic },
                ] as const
              ).map(({ id, label, Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    onClearDrill();
                    onTabChange(id);
                    inputRef.current?.focus();
                  }}
                  className="group flex flex-col items-center justify-center gap-2 rounded-2xl border border-violet-300/12 bg-gradient-to-b from-[#1a1230] to-[#100b1d] px-2 py-4 transition-all hover:border-violet-400/40 hover:from-[#261945] sm:py-5"
                >
                  <span className="grid h-10 w-10 place-items-center rounded-xl bg-[#8B5CF6]/18 text-[#DDD6FE] transition-transform group-hover:scale-105 group-hover:bg-[#8B5CF6] group-hover:text-white">
                    <Icon className="h-5 w-5" />
                  </span>
                  <span className="text-xs font-bold text-zinc-200 group-hover:text-white">
                    {label}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Popular Curated Chips */}
          <div>
            <h2 className="mb-3 px-0.5 text-base font-bold text-white">Explore More</h2>
            <div className="flex flex-wrap gap-2">
              {QUICK_SEARCH_CHIPS.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => {
                    onClearDrill();
                    onQueryChange(chip);
                    pushRecentSearch(chip);
                  }}
                  className="rounded-full bg-white/[0.06] px-3.5 py-1.5 text-xs font-medium text-zinc-300 transition-colors hover:bg-violet-500/20 hover:text-white"
                >
                  {chip}
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : (
        /* Active Search / AI Mode / Category Results */
        <div className="space-y-5">
          {/* Category Pill Tabs */}
          {!aiMode && (
            <div
              className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]"
              role="tablist"
              aria-label="Search categories"
            >
              {TABS.map((tab) => {
                const active = !drillCollection && activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => {
                      onClearDrill();
                      onTabChange(tab.id);
                    }}
                    className={`shrink-0 rounded-full px-4 py-1.5 text-xs font-bold transition-all ${
                      active
                        ? 'musickk-glow-btn'
                        : 'border border-white/10 bg-[#151024] text-zinc-300 hover:bg-[#22193a] hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          )}

          {/* AI Prompts when AI mode has no query yet */}
          {aiMode && !aiInterpretation && (
            <div className="flex flex-wrap gap-2">
              {AI_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => {
                    onClearDrill();
                    onQueryChange(prompt);
                    void runAiSearch(prompt);
                  }}
                  className="rounded-full border border-violet-400/25 bg-[#1b1133] px-3.5 py-1.5 text-xs font-semibold text-[#DDD6FE] transition-colors hover:border-violet-400/60 hover:bg-[#28184d]"
                >
                  {prompt}
                </button>
              ))}
            </div>
          )}

          {aiMode && aiInterpretation && !loading && (
            <div className="rounded-2xl border border-violet-400/30 bg-gradient-to-r from-[#24134a]/80 to-[#110b22] p-4">
              <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#A78BFA]">
                <Sparkles className="h-3.5 w-3.5" />
                AI Search Match
              </div>
              <p className="mt-1 text-sm font-semibold text-white">{aiInterpretation}</p>
              {aiVibeTags.length > 0 && (
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {aiVibeTags.map((tag) => (
                    <span
                      key={tag}
                      className="rounded-full bg-[#8B5CF6]/20 px-2.5 py-0.5 text-[11px] font-semibold text-[#DDD6FE]"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              {drillCollection && (
                <button
                  type="button"
                  onClick={onClearDrill}
                  className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.08] px-3 py-1.5 text-xs font-bold text-white hover:bg-white/[0.15]"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Back
                </button>
              )}
              <div>
                <h2 className="text-lg font-extrabold text-white">
                  {drillMeta
                    ? drillMeta.title
                    : TABS.find((t) => t.id === activeTab)?.label || 'Songs'}
                </h2>
                <p className="text-xs text-zinc-400">
                  {drillMeta
                    ? drillMeta.subtitle
                    : query.trim()
                      ? `Results for "${query.trim()}"`
                      : 'Browse top vocal matches'}
                </p>
              </div>
            </div>

            {(activeTab === 'songs' || drillCollection) && songs.length > 0 && !loading && (
              <button
                type="button"
                onClick={() => onPlayList(showHomonymTracks ? [...songs, ...homonymTracks] : songs, 0)}
                className="musickk-glow-btn inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-extrabold active:scale-95"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                Play all ({(showHomonymTracks ? [...songs, ...homonymTracks] : songs).length})
              </button>
            )}
          </div>

          {activeTab === 'songs' && !drillCollection && !aiMode && matchedTopArtist && !loading && (
            <div className="flex items-center justify-between gap-3 rounded-2xl border border-violet-300/15 bg-gradient-to-r from-[#1e123a]/85 to-[#120c22] p-3">
              <button
                type="button"
                onClick={() => {
                  if (onOpenArtist) {
                    onOpenArtist({
                      id: matchedTopArtist.id,
                      name: matchedTopArtist.name,
                      image: matchedTopArtist.image,
                    });
                  } else if (onOpenArtistName) {
                    onOpenArtistName(matchedTopArtist.name);
                  } else {
                    onOpenDrill('artists', matchedTopArtist.id);
                  }
                }}
                className="flex min-w-0 flex-1 items-center gap-3.5 text-left"
              >
                <CoverImage
                  src={matchedTopArtist.image}
                  alt={matchedTopArtist.name}
                  initials={getArtistInitials(matchedTopArtist.name)}
                  className="h-12 w-12 shrink-0 rounded-full object-cover text-sm ring-1 ring-violet-300/30"
                />
                <div className="min-w-0">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#A78BFA]">
                    Artist
                  </div>
                  <div className="truncate text-sm font-extrabold text-white">
                    {matchedTopArtist.name}
                  </div>
                  <div className="truncate text-xs text-zinc-400">{matchedTopArtist.subtitle}</div>
                </div>
              </button>
              <div className="flex shrink-0 items-center gap-2">
                {onToggleFollowArtist && (
                  <button
                    type="button"
                    onClick={() =>
                      onToggleFollowArtist({
                        id: matchedTopArtist.id,
                        name: matchedTopArtist.name,
                        image: matchedTopArtist.image,
                      })
                    }
                    className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                      isArtistFollowed(followedArtists, matchedTopArtist.id, matchedTopArtist.name)
                        ? 'bg-[#8B5CF6]/25 text-[#DDD6FE] ring-1 ring-violet-400/50'
                        : 'border border-white/15 bg-white/[0.06] text-white hover:bg-white/[0.12]'
                    }`}
                  >
                    {isArtistFollowed(followedArtists, matchedTopArtist.id, matchedTopArtist.name) ? (
                      <>
                        <UserCheck className="h-3.5 w-3.5" />
                        Following
                      </>
                    ) : (
                      <>
                        <UserPlus className="h-3.5 w-3.5" />
                        Follow
                      </>
                    )}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    if (onOpenArtist) {
                      onOpenArtist({
                        id: matchedTopArtist.id,
                        name: matchedTopArtist.name,
                        image: matchedTopArtist.image,
                      });
                    } else if (onOpenArtistName) {
                      onOpenArtistName(matchedTopArtist.name);
                    } else {
                      onOpenDrill('artists', matchedTopArtist.id);
                    }
                  }}
                  aria-label={`Open ${matchedTopArtist.name} profile`}
                  className="grid h-8 w-8 place-items-center rounded-full text-zinc-400 hover:bg-white/10 hover:text-white"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}

          {loading ? (
            <div className="space-y-2" aria-busy="true" aria-label="Loading search results">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="h-14 animate-pulse rounded-xl bg-white/[0.04]" />
              ))}
            </div>
          ) : searchError ? (
            <div role="alert" className="rounded-2xl border border-amber-500/20 bg-amber-500/[0.06] p-4 text-sm text-amber-200">
              {searchError}
            </div>
          ) : activeTab === 'songs' || drillCollection ? (
            songs.length === 0 ? (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white/[0.04] p-4 text-sm text-zinc-400">
                <span>No matching songs found. Try another keyword or clear language filter.</span>
                <div className="flex flex-wrap items-center gap-2">
                  {languageFilter !== 'All' && (
                    <button
                      type="button"
                      onClick={() => onLanguageFilterChange('All')}
                      className="rounded-full border border-white/15 bg-white/[0.06] px-3.5 py-1.5 text-xs font-bold text-white hover:bg-white/[0.12]"
                    >
                      Show all languages
                    </button>
                  )}
                  {query.trim() && !drillCollection && (
                    <button
                      type="button"
                      onClick={() => onTabChange('videos')}
                      className="rounded-full bg-[#8B5CF6]/20 px-3.5 py-1.5 text-xs font-bold text-[#DDD6FE] hover:bg-[#8B5CF6]/35"
                    >
                      Search in Videos
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="space-y-1">
                {(showHomonymTracks ? [...songs, ...homonymTracks] : songs).map((track, idx, displayedList) => (
                  <div key={track.id} className="space-y-0.5">
                    <TrackRow
                      track={track}
                      index={idx}
                      isCurrent={track.id === currentTrackId}
                      isPlaying={isPlaying}
                      isLiked={Boolean(likedIds[track.id])}
                      isDownloaded={downloadedIds.has(track.id)}
                      isDownloading={downloadingIds.has(track.id)}
                      onPlay={() => onPlayList(displayedList, idx)}
                      onEnqueue={() => onEnqueue(track)}
                      onToggleLike={() => onToggleLike(track)}
                      onToggleDownload={() => onToggleDownload(track)}
                      onAddToPlaylist={() => onAddToPlaylist(track)}
                      onOpenVideo={() =>
                        onOpenVideoQuery(`${track.name} ${track.artist} official music video`)
                      }
                      onOpenArtistName={onOpenArtistName}
                    />
                    {aiMode && track.aiReason && (
                      <p className="pb-1 pl-14 pr-2 text-[11px] text-[#A78BFA]">{track.aiReason}</p>
                    )}
                  </div>
                ))}
                {!drillCollection && homonymTracks.length > 0 && !showHomonymTracks && (
                  <div className="flex justify-center pt-2">
                    <button
                      type="button"
                      onClick={() => setShowHomonymTracks(true)}
                      className="rounded-full border border-white/10 bg-white/[0.04] px-4 py-1.5 text-xs font-semibold text-zinc-400 transition hover:border-violet-400/35 hover:text-zinc-200"
                    >
                      Show {homonymTracks.length} {homonymTracks.length === 1 ? 'song' : 'songs'} titled “{query.trim()}” by other artists
                    </button>
                  </div>
                )}
                {!drillCollection && canLoadMoreSongs && (
                  <div className="flex justify-center pt-4">
                    <button
                      type="button"
                      onClick={() => void handleLoadMoreSongs()}
                      disabled={loadingMoreSongs}
                      className="rounded-full border border-violet-300/20 bg-[#181228] px-5 py-2 text-xs font-bold text-zinc-200 hover:bg-[#241b3d] disabled:cursor-wait disabled:opacity-60"
                    >
                      {loadingMoreSongs ? 'Loading more songs…' : 'Load more results'}
                    </button>
                  </div>
                )}
                {loadMoreError && (
                  <p className="pt-2 text-center text-xs text-zinc-500" role="status">
                    {loadMoreError}
                  </p>
                )}
              </div>
            )
          ) : activeTab === 'albums' ? (
            albums.length === 0 ? (
              <div className="rounded-2xl bg-white/[0.04] p-4 text-sm text-zinc-400" role="status">
                No matching albums found. Try Songs or Videos for this query.
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4">
                {albums.map((album) => (
                  <button
                    key={album.id}
                    type="button"
                    onClick={() => onOpenDrill('albums', album.id)}
                    className="group text-left"
                  >
                    <div className="relative aspect-square overflow-hidden rounded-2xl bg-[#140e24] ring-1 ring-white/[0.06]">
                      <CoverImage
                        src={album.image}
                        alt={album.name}
                        className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                      />
                      <span className="musickk-glow-btn absolute bottom-2.5 right-2.5 grid h-10 w-10 place-items-center rounded-full opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
                        <Play className="h-4 w-4 fill-current pl-0.5" />
                      </span>
                    </div>
                    <div className="mt-2 truncate text-sm font-bold text-white">{album.name}</div>
                    <div className="truncate text-xs text-zinc-400">{album.subtitle}</div>
                  </button>
                ))}
              </div>
            )
          ) : activeTab === 'playlists' ? (
            playlists.length === 0 ? (
              <div className="rounded-2xl bg-white/[0.04] p-4 text-sm text-zinc-400" role="status">
                No matching playlists found.
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4">
                {playlists.map((pl) => (
                  <button
                    key={pl.id}
                    type="button"
                    onClick={() => onOpenDrill('playlists', pl.id)}
                    className="group text-left"
                  >
                    <div className="relative aspect-square overflow-hidden rounded-2xl bg-[#140e24] ring-1 ring-white/[0.06]">
                      <CoverImage
                        src={pl.image}
                        alt={pl.name}
                        className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                      />
                      <span className="musickk-glow-btn absolute bottom-2.5 right-2.5 grid h-10 w-10 place-items-center rounded-full opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
                        <Play className="h-4 w-4 fill-current pl-0.5" />
                      </span>
                    </div>
                    <div className="mt-2 truncate text-sm font-bold text-white">{pl.name}</div>
                    <div className="truncate text-xs text-zinc-400">{pl.subtitle}</div>
                  </button>
                ))}
              </div>
            )
          ) : activeTab === 'artists' ? (
            artists.length === 0 ? (
              <div className="rounded-2xl bg-white/[0.04] p-4 text-sm text-zinc-400" role="status">
                No matching artists found.
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4">
                {artists.map((art) => {
                  const target: ArtistTarget = {
                    id: art.id,
                    name: art.name,
                    image: art.image,
                    genre: art.subtitle,
                  };
                  const followed = isArtistFollowed(followedArtists, art.id, art.name);
                  return (
                    <article key={art.id} className="group flex flex-col items-center text-center">
                      <button
                        type="button"
                        onClick={() =>
                          onOpenArtist ? onOpenArtist(target) : onOpenDrill('artists', art.id)
                        }
                        className="w-full focus:outline-none"
                      >
                        <div className="relative mx-auto aspect-square w-full max-w-[160px] overflow-hidden rounded-full bg-[#140e24] ring-1 ring-white/10">
                          <CoverImage
                            src={art.image}
                            alt={art.name}
                            initials={getArtistInitials(art.name)}
                            className="h-full w-full object-cover text-2xl transition duration-300 group-hover:scale-105"
                          />
                        </div>
                        <div className="mt-2.5 truncate text-sm font-bold text-white">{art.name}</div>
                        <div className="truncate text-xs text-zinc-400">{art.subtitle}</div>
                      </button>
                      {onToggleFollowArtist && (
                        <button
                          type="button"
                          onClick={() => onToggleFollowArtist(target)}
                          aria-pressed={followed}
                          className={`mt-2 inline-flex items-center justify-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-bold transition ${
                            followed
                              ? 'bg-[#8B5CF6]/20 text-[#DDD6FE] ring-1 ring-violet-400/40'
                              : 'border border-white/15 text-zinc-200 hover:border-white'
                          }`}
                        >
                          {followed ? (
                            <>
                              <UserCheck className="h-3.5 w-3.5" />
                              Following
                            </>
                          ) : (
                            <>
                              <UserPlus className="h-3.5 w-3.5" />
                              Follow
                            </>
                          )}
                        </button>
                      )}
                    </article>
                  );
                })}
              </div>
            )
          ) : videos.length === 0 ? (
            <div className="rounded-2xl bg-white/[0.04] p-4 text-sm text-zinc-400" role="status">
              {query.trim()
                ? 'No videos found for this search. Try another title or artist.'
                : 'Search for a song, artist, or music video to see results here.'}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3">
              {videos.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => onOpenVideoModal(videos, v.id)}
                  className="group text-left"
                >
                  <div className="relative aspect-video overflow-hidden rounded-2xl bg-black ring-1 ring-white/[0.07]">
                    <CoverImage
                      src={v.thumbnail || `https://i.ytimg.com/vi/${v.id}/hqdefault.jpg`}
                      alt={v.title}
                      className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                    />
                    <span className="musickk-glow-btn absolute bottom-2.5 right-2.5 grid h-10 w-10 place-items-center rounded-full">
                      <Play className="h-4 w-4 fill-current pl-0.5" />
                    </span>
                  </div>
                  <div className="mt-2 line-clamp-2 text-sm font-bold text-white">{v.title}</div>
                  <div className="truncate text-xs text-zinc-400">
                    {v.channel}
                    {v.dur ? ` · ${v.dur}` : ''}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
