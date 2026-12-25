import {
  Compass,
  EyeOff,
  Flame,
  ListPlus,
  Play,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { curateAIRecommendations } from '../ai';
import type { MusicLanguage, MusicRegion, Track } from '../types/music';
import { fetchAiDiscover, filterTracksWithAi } from '../utils/aiApi';
import { CACHE_CLEARED_EVENT } from '../utils/appReset';
import { dedupeCanonicalTracks, extractPrimaryArtistName } from '../utils/artistProfile';
import {
  applyAiTrackClassifications,
  buildTrackMetaCacheKey,
  formatTrackCardMeta,
  loadAiTrackMetaCache,
  mergeAiTrackMetaCache,
  saveAiTrackMetaCache,
  type AiTrackMetaEntry,
} from '../utils/artistSearch';
import { fetchTracksByArtist, searchSongs } from '../utils/musicApi';
import {
  normalizeDiscoverLanguage,
  REGION_LABELS,
} from '../utils/playerEngine';
import {
  buildOrderedLanguageFilter,
  CLEAN_ARTISTS_BY_LANGUAGE,
  diversifyDiscoverTracks,
  filterDiscoverTracks,
  isDiscoverPlayableTrack,
  isJunkTrack,
  MUSIC_GENRES,
  MUSIC_MOODS,
  partitionPreferences,
  type GenreId,
  type MoodId,
} from '../utils/tasteTaxonomy';
import { formatTrackArtist, formatTrackTitle } from '../utils/trackMetadata';
import { CoverImage } from './CoverImage';
import { DownloadButton } from './DownloadButton';

interface DiscoverViewProps {
  tracks: Track[];
  globalTracks: Track[];
  globalTracksLoading: boolean;
  regionalTracks: Track[];
  recentlyPlayed: Track[];
  downloadedIds: Set<string>;
  downloadingIds: Set<string>;
  onPlayTrackList: (tracks: Track[], startIndex: number) => void;
  onToggleDownload: (track: Track) => void;
  onRefresh: () => Promise<void>;
  onOpenArtistName?: (artistName: string) => void;
  onOpenPersonalise?: () => void;
  hiddenTrackIds?: Set<string>;
  strictJunkFilter?: boolean;
  onHideTrack?: (track: Track) => void;
  onClearHiddenTracks?: () => void;
  likedTracks: Track[];
  playCounts: Record<string, number>;
  listeningFeedback: Record<string, { skips: number; completions: number }>;
  artistAffinity: Record<string, number>;
  genreAffinity: Record<string, number>;
  preferredLanguages: MusicLanguage[];
  favoriteArtists: string[];
  preferredMoods: string[];
  region?: MusicRegion;
  onSaveAiPlaylist?: (name: string, description: string, tracks: Track[]) => void;
}

const TABS = [
  { id: 'for-you', label: 'For You' },
  { id: 'explore', label: 'Explore' },
  { id: 'trending', label: 'Trending' },
  { id: 'regional', label: 'Regional' },
] as const;

type DiscoverTab = (typeof TABS)[number]['id'];

const AI_VIBES = [
  'Midnight Tokyo Drive',
  'Late Night Rain',
  'Deep Focus',
  'Gym Rush',
  'Hidden Hindi Gems',
  'Acoustic Evening',
];

const autoDiscoverCache = new Map<string, { title: string; subtitle: string; tracks: Track[] }>();

export function DiscoverView({
  tracks,
  globalTracks,
  globalTracksLoading,
  regionalTracks,
  recentlyPlayed,
  downloadedIds,
  downloadingIds,
  onPlayTrackList,
  onToggleDownload,
  onRefresh,
  onOpenArtistName,
  onOpenPersonalise,
  hiddenTrackIds,
  strictJunkFilter = true,
  onHideTrack,
  onClearHiddenTracks,
  likedTracks,
  playCounts,
  listeningFeedback,
  artistAffinity,
  genreAffinity,
  preferredLanguages,
  favoriteArtists,
  preferredMoods,
  region = 'IN',
  onSaveAiPlaylist,
}: DiscoverViewProps) {
  const [tab, setTab] = useState<DiscoverTab>('for-you');
  const [language, setLanguage] = useState<MusicLanguage | 'All'>('All');
  const [genre, setGenre] = useState<GenreId | 'All'>('All');
  const [mood, setMood] = useState<MoodId | 'All'>('All');
  const [rotation, setRotation] = useState(0);
  const [refreshing, setRefreshing] = useState(false);

  // Live fallback fetch when a cross-filter combination yields no cached tracks
  const [liveExtraTracks, setLiveExtraTracks] = useState<Track[]>([]);
  const [searchingLive, setSearchingLive] = useState(false);
  const [aiMetaCache, setAiMetaCache] = useState<Record<string, AiTrackMetaEntry>>(() =>
    loadAiTrackMetaCache()
  );
  const attemptedFilterKeysRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    const onCacheCleared = () => {
      setAiMetaCache({});
      setLiveExtraTracks([]);
      autoDiscoverCache.clear();
      attemptedFilterKeysRef.current.clear();
    };
    window.addEventListener(CACHE_CLEARED_EVENT, onCacheCleared);
    return () => window.removeEventListener(CACHE_CLEARED_EVENT, onCacheCleared);
  }, []);

  // AI Vibe Mix state (preserved cleanly on For You)
  const [aiExpanded, setAiExpanded] = useState(false);
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');
  const [aiMix, setAiMix] = useState<{ title: string; subtitle: string; tracks: Track[] } | null>(null);

  const orderedLanguages = useMemo(
    () => buildOrderedLanguageFilter(preferredLanguages),
    [preferredLanguages]
  );

  const { genres: userGenres, moods: userMoods } = useMemo(
    () => partitionPreferences(preferredMoods),
    [preferredMoods]
  );

  const activeFilterCount =
    (language !== 'All' ? 1 : 0) +
    (genre !== 'All' ? 1 : 0) +
    (mood !== 'All' ? 1 : 0);

  const clearFilters = () => {
    setLanguage('All');
    setGenre('All');
    setMood('All');
  };

  const autoDiscoverKey = useMemo(
    () =>
      `${region}::${preferredLanguages.slice(0, 4).join(',')}::${favoriteArtists
        .slice(0, 4)
        .join(',')
        .toLowerCase()}`,
    [region, preferredLanguages, favoriteArtists]
  );

  const runAiDiscover = useCallback(
    async (
      customPrompt?: string,
      customMood?: string,
      options?: { refresh?: boolean; silent?: boolean; cacheKey?: string }
    ) => {
      const prompt = (customPrompt ?? aiPrompt).trim();
      if (!prompt && !customMood && !options?.silent) return;
      if (!options?.refresh && options?.cacheKey) {
        const cached = autoDiscoverCache.get(options.cacheKey);
        if (cached && cached.tracks.length > 0) {
          setAiMix(cached);
          return;
        }
      }
      setAiLoading(true);
      if (!options?.silent) setAiError('');
      try {
        const res = await fetchAiDiscover({
          prompt: prompt || undefined,
          mood: customMood,
          region,
          languages: preferredLanguages,
          favoriteArtists,
          likedSample: likedTracks,
          recentSample: recentlyPlayed,
          refresh: options?.refresh,
          silent: Boolean(options?.silent),
        });
        const filtered = {
          ...res,
          tracks: res.tracks.filter((t) => {
            if (hiddenTrackIds?.has(t.id)) return false;
            return strictJunkFilter ? !isJunkTrack(t) : true;
          }),
        };
        if (filtered.tracks.length > 0) {
          if (options?.cacheKey) {
            autoDiscoverCache.set(options.cacheKey, filtered);
          }
          setAiMix(filtered);
          if (!options?.silent) setAiExpanded(true);
        }
      } catch (err) {
        if (!options?.silent) {
          setAiError(err instanceof Error ? err.message : 'Vibe Mix is unavailable right now.');
        }
      } finally {
        setAiLoading(false);
      }
    },
    [
      aiPrompt,
      region,
      preferredLanguages,
      favoriteArtists,
      likedTracks,
      recentlyPlayed,
      hiddenTrackIds,
      strictJunkFilter,
    ]
  );

  const autoAttemptedRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (tab !== 'for-you' || activeFilterCount > 0 || aiMix || aiLoading) return;
    const cached = autoDiscoverCache.get(autoDiscoverKey);
    if (cached && cached.tracks.length > 0) {
      setAiMix(cached);
      return;
    }
    if (autoAttemptedRef.current.has(autoDiscoverKey)) return;
    autoAttemptedRef.current.add(autoDiscoverKey);
    const timer = window.setTimeout(() => {
      void runAiDiscover(
        'Personalized fresh mix matching my languages, favorite artists, and listening history',
        undefined,
        { silent: true, cacheKey: autoDiscoverKey }
      );
    }, 350);
    return () => window.clearTimeout(timer);
  }, [tab, activeFilterCount, aiMix, aiLoading, autoDiscoverKey, runAiDiscover]);

  const runLiveFilterSearch = useCallback(async () => {
    const keywordQueries: string[] = [];
    const artistSeeds: string[] = [];
    if (genre !== 'All') {
      const def = MUSIC_GENRES.find((g) => g.id === genre);
      if (def) keywordQueries.push(...def.seedQueries.slice(0, 2));
    }
    if (mood !== 'All') {
      const def = MUSIC_MOODS.find((m) => m.id === mood);
      if (def) keywordQueries.push(...def.seedQueries.slice(0, 2));
    }
    if (language !== 'All') {
      const artists = CLEAN_ARTISTS_BY_LANGUAGE[language];
      if (artists) artistSeeds.push(...artists.slice(0, 3));
    }
    const uniqueKeywords = [...new Set(keywordQueries)].slice(0, 3);
    const uniqueArtists = [...new Set(artistSeeds)].slice(0, 3);
    if (!uniqueKeywords.length && !uniqueArtists.length) return;

    setSearchingLive(true);
    try {
      const [artistSettled, keywordSettled] = await Promise.all([
        Promise.allSettled(
          uniqueArtists.map((artistName) => fetchTracksByArtist(artistName, region, true))
        ),
        Promise.allSettled(
          uniqueKeywords.map((q) => searchSongs(q, { region, prioritizeLyrics: true }))
        ),
      ]);
      const fetched = [
        ...artistSettled.flatMap((res) => (res.status === 'fulfilled' ? res.value : [])),
        ...keywordSettled.flatMap((res) => (res.status === 'fulfilled' ? res.value.tracks : [])),
      ];
      let clean = dedupeCanonicalTracks(
        fetched.filter((t) => isDiscoverPlayableTrack(t, { strictJunkFilter }))
      );

      // Verify language & strip junk with Gemini on freshly fetched live matches
      if (clean.length > 0) {
        try {
          const aiRes = await filterTracksWithAi({
            tracks: clean.slice(0, 30),
            targetLanguage: language !== 'All' ? language : undefined,
            favoriteArtists,
            preferredLanguages,
            recentSample: recentlyPlayed,
            requireRelevance: genre !== 'All' || mood !== 'All',
          });
          if (aiRes.results.length > 0) {
            const byId = new Map(clean.map((t) => [t.id, t]));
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
            const byTrackId = Object.fromEntries(aiRes.results.map((item) => [item.id, item]));
            clean = applyAiTrackClassifications(clean, byTrackId, {
              dropJunk: strictJunkFilter,
            });
            if (genre !== 'All' || mood !== 'All') {
              clean = [...clean].sort(
                (a, b) => (byTrackId[b.id]?.relevance ?? 50) - (byTrackId[a.id]?.relevance ?? 50)
              );
            }
          }
        } catch {
          // Keep metadata-verified tracks when AI route is busy.
        }
      }

      if (clean.length) {
        setLiveExtraTracks((prev) => dedupeCanonicalTracks([...clean, ...prev]).slice(0, 140));
      }
    } finally {
      setSearchingLive(false);
    }
  }, [genre, mood, language, region, strictJunkFilter, favoriteArtists, preferredLanguages, recentlyPlayed]);

  // Base pool per tab (strictly clean + deduplicated + AI metadata corrected)
  const basePool = useMemo(() => {
    const rawPool =
      tab === 'trending'
        ? globalTracks
        : tab === 'regional'
          ? regionalTracks
          : [...liveExtraTracks, ...tracks, ...regionalTracks, ...globalTracks];
    const cleanPool = dedupeCanonicalTracks(
      rawPool.filter((t) => {
        if (!t?.id || hiddenTrackIds?.has(t.id)) return false;
        return isDiscoverPlayableTrack(t, { strictJunkFilter });
      })
    );
    return applyAiTrackClassifications(cleanPool, aiMetaCache, { dropJunk: strictJunkFilter });
  }, [tab, globalTracks, regionalTracks, tracks, liveExtraTracks, hiddenTrackIds, strictJunkFilter, aiMetaCache]);

  // Rank pool with listener taste signals
  const rankedPool = useMemo(
    () =>
      curateAIRecommendations(basePool, likedTracks, recentlyPlayed, 120, {
        preferredMoods,
        favoriteArtists,
        preferredLanguages,
        genreAffinity,
        artistAffinity,
        playCounts,
        listeningFeedback,
        rotation,
      }).map((rec) => rec.track),
    [
      basePool,
      likedTracks,
      recentlyPlayed,
      preferredMoods,
      favoriteArtists,
      preferredLanguages,
      genreAffinity,
      artistAffinity,
      playCounts,
      listeningFeedback,
      rotation,
    ]
  );

  // Real hard cross-filtering (Language AND Genre AND Mood)
  const filteredTracks = useMemo(
    () =>
      dedupeCanonicalTracks(
        filterDiscoverTracks(rankedPool, {
          language,
          genre,
          mood,
          hiddenTrackIds,
          strictJunkFilter,
          requireFullStream: false,
        })
      ),
    [rankedPool, language, genre, mood, hiddenTrackIds, strictJunkFilter]
  );

  // Automatically hydrate live artist/AI matches when active filters find fewer than 6 tracks
  useEffect(() => {
    if (activeFilterCount === 0 || searchingLive || filteredTracks.length >= 6) return;
    const key = `${tab}::${language}::${genre}::${mood}`;
    if (attemptedFilterKeysRef.current.has(key)) return;
    attemptedFilterKeysRef.current.add(key);
    void runLiveFilterSearch();
  }, [activeFilterCount, searchingLive, filteredTracks.length, tab, language, genre, mood, runLiveFilterSearch]);

  const visibleTracks = useMemo(() => {
    if (tab === 'for-you' && aiMix?.tracks?.length && activeFilterCount === 0) {
      return aiMix.tracks;
    }
    return diversifyDiscoverTracks(filteredTracks).slice(0, 40);
  }, [tab, aiMix, activeFilterCount, filteredTracks]);

  // Dynamic, truthful heading & subtitle (never stuck on "Trending Now")
  const sectionHeader = useMemo(() => {
    if (tab === 'for-you' && aiMix?.title && activeFilterCount === 0) {
      return {
        title: aiMix.title,
        subtitle: `${visibleTracks.length} curated tracks · ${aiMix.subtitle}`,
      };
    }
    const filterParts = [
      language !== 'All' ? language : null,
      genre !== 'All' ? genre : null,
      mood !== 'All' ? mood : null,
    ].filter(Boolean);

    if (filterParts.length > 0) {
      return {
        title: filterParts.join(' · '),
        subtitle: `${visibleTracks.length} matching playable song${visibleTracks.length === 1 ? '' : 's'}`,
      };
    }

    switch (tab) {
      case 'explore':
        return {
          title: 'Browse All Sounds',
          subtitle: `${visibleTracks.length} clean tracks across languages, genres & moods`,
        };
      case 'trending':
        return {
          title: 'Trending Worldwide',
          subtitle: globalTracksLoading
            ? 'Loading chart pool…'
            : `${visibleTracks.length} popular full-length songs`,
        };
      case 'regional':
        return {
          title: `Popular in ${REGION_LABELS[region]}`,
          subtitle: `${visibleTracks.length} regional picks`,
        };
      case 'for-you':
      default: {
        const tasteHints = [
          ...preferredLanguages.slice(0, 2),
          ...userGenres.slice(0, 2),
          ...userMoods.slice(0, 1),
        ];
        return {
          title: 'Picked For You',
          subtitle: tasteHints.length
            ? `Tuned to ${tasteHints.join(' · ')}`
            : 'Clean vocal tracks ranked by your listening',
        };
      }
    }
  }, [
    tab,
    aiMix,
    activeFilterCount,
    visibleTracks.length,
    language,
    genre,
    mood,
    globalTracksLoading,
    region,
    preferredLanguages,
    userGenres,
    userMoods,
  ]);

  const hiddenCount = hiddenTrackIds?.size || 0;

  return (
    <section className="space-y-6 pb-12" aria-label="Discover music">
      {/* Clean Editorial Header */}
      <header className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <div className="min-w-0">
          <h1 className="text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
            Discover
          </h1>
          <p className="mt-0.5 text-xs text-zinc-400">
            {strictJunkFilter
              ? 'Clean catalog · Mixes, rips & filler filtered out'
              : 'All playable tracks · Strict junk filter off'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {onOpenPersonalise && (
            <button
              type="button"
              onClick={onOpenPersonalise}
              className="inline-flex min-h-10 items-center gap-1.5 whitespace-nowrap rounded-full border border-violet-300/20 bg-[#150f27] px-3.5 text-xs font-bold text-[#EDE9FE] transition hover:border-violet-300/45 hover:bg-[#1e1535]"
            >
              <SlidersHorizontal className="h-3.5 w-3.5 text-[#A78BFA]" />
              Tune Taste
            </button>
          )}
          <button
            type="button"
            disabled={refreshing}
            onClick={async () => {
              setRefreshing(true);
              try {
                await onRefresh();
                setRotation((v) => v + 7);
              } finally {
                setRefreshing(false);
              }
            }}
            aria-label="Refresh discoveries"
            className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-white/10 bg-[#150f27] text-zinc-200 transition hover:border-white/25 hover:text-white disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </header>

      {/* Primary Mode Tabs */}
      <nav
        aria-label="Discover sections"
        className="-mx-4 flex items-center gap-1.5 overflow-x-auto border-b border-white/[0.08] px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:mx-0 sm:px-0"
      >
        {TABS.map((item) => {
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              aria-pressed={active}
              onClick={() => setTab(item.id)}
              className={`relative min-h-11 shrink-0 whitespace-nowrap px-4 text-sm font-bold transition ${
                active ? 'text-white' : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {item.label}
              {active && (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-[#8B5CF6]"
                />
              )}
            </button>
          );
        })}
      </nav>

      {/* For You: Sleek Collapsible AI Vibe Mix Bar */}
      {tab === 'for-you' && (
        <div className="space-y-3 rounded-2xl border border-violet-300/15 bg-[#110c21] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[#A78BFA]" />
              <span className="text-sm font-bold text-white">Vibe Mix</span>
              <span className="hidden text-xs text-zinc-400 sm:inline">
                Describe a mood to build a clean instant playlist
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={aiLoading}
                onClick={() =>
                  void runAiDiscover(
                    aiPrompt.trim() ||
                      'Personalized fresh mix matching my languages, favorite artists, and listening history',
                    undefined,
                    { refresh: true, cacheKey: aiPrompt.trim() ? undefined : autoDiscoverKey }
                  )
                }
                className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-semibold text-zinc-300 hover:text-white disabled:opacity-50"
              >
                <RefreshCw className={`h-3 w-3 ${aiLoading ? 'animate-spin' : ''}`} />
                {aiLoading ? 'Curating…' : 'Refresh'}
              </button>
              {aiMix && (
                <button
                  type="button"
                  onClick={() => setAiMix(null)}
                  className="whitespace-nowrap text-xs font-semibold text-zinc-400 hover:text-white"
                >
                  Clear mix
                </button>
              )}
              <button
                type="button"
                onClick={() => setAiExpanded((v) => !v)}
                className="whitespace-nowrap text-xs font-semibold text-[#C4B5FD] hover:text-white"
              >
                {aiExpanded ? 'Hide' : 'Custom prompt'}
              </button>
            </div>
          </div>

          <div className="-mx-1 flex gap-1.5 overflow-x-auto pl-1 pr-8 [mask-image:linear-gradient(to_right,black_82%,transparent_100%)] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:flex-wrap sm:overflow-visible sm:px-1 sm:[mask-image:none]">
            {AI_VIBES.map((vibe) => (
              <button
                key={vibe}
                type="button"
                disabled={aiLoading}
                onClick={() => {
                  setAiPrompt(vibe);
                  void runAiDiscover(vibe, vibe);
                }}
                className="min-h-8 shrink-0 whitespace-nowrap rounded-full border border-white/10 bg-white/[0.04] px-3 text-xs font-semibold text-zinc-200 transition hover:border-violet-400/50 hover:bg-[#8B5CF6]/20 hover:text-white disabled:opacity-50"
              >
                {vibe}
              </button>
            ))}
          </div>

          {aiExpanded && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void runAiDiscover(aiPrompt);
              }}
              className="flex flex-col gap-2 pt-1 sm:flex-row"
            >
              <input
                type="text"
                value={aiPrompt}
                onChange={(e) => setAiPrompt(e.target.value)}
                placeholder="e.g., Calm indie rain songs in Hindi & English…"
                aria-label="Describe a vibe mix"
                className="min-h-11 min-w-0 flex-1 rounded-xl border border-white/12 bg-black/40 px-4 text-sm text-white placeholder-zinc-500 focus:border-violet-400 focus:outline-none"
              />
              <div className="flex gap-2">
                <button
                  type="submit"
                  disabled={aiLoading || !aiPrompt.trim()}
                  className="musickk-glow-btn inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-5 text-xs font-extrabold disabled:opacity-50"
                >
                  <Sparkles className="h-4 w-4" />
                  {aiLoading ? 'Curating…' : 'Generate'}
                </button>
                {aiMix && aiMix.tracks.length > 0 && onSaveAiPlaylist && (
                  <button
                    type="button"
                    onClick={() => onSaveAiPlaylist(aiMix.title, aiMix.subtitle, aiMix.tracks)}
                    className="inline-flex min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-white/15 bg-white/10 px-3.5 text-xs font-bold text-white hover:bg-white/20"
                  >
                    <ListPlus className="h-4 w-4" />
                    Save
                  </button>
                )}
              </div>
            </form>
          )}

          {aiError && (
            <div role="alert" className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
              {aiError}
            </div>
          )}
        </div>
      )}

      {/* Real Cross-Filter Workspace (Full matrix on Explore; compact Language strip on others) */}
      <div className="space-y-3">
        {/* Language Row */}
        <div className="flex items-start gap-2">
          <span className="w-16 shrink-0 pt-2 text-xs font-semibold text-zinc-400">Language</span>
          <div className="flex min-w-0 flex-1 gap-1.5 overflow-x-auto pb-0.5 pr-8 [mask-image:linear-gradient(to_right,black_80%,transparent_100%)] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:flex-wrap sm:overflow-visible sm:pr-0 sm:[mask-image:none]">
            {(['All', ...orderedLanguages] as const).map((item) => {
              const active = language === item;
              return (
                <button
                  key={item}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setLanguage(item)}
                  className={`min-h-8 shrink-0 whitespace-nowrap rounded-full border px-3 text-xs font-semibold transition ${
                    active
                      ? 'border-white bg-white text-[#0b0714]'
                      : 'border-white/10 bg-[#120d22] text-zinc-300 hover:border-white/25 hover:text-white'
                  }`}
                >
                  {item}
                </button>
              );
            })}
          </div>
        </div>

        {/* Genre & Mood Rows (always shown on Explore, or when user has picked a genre/mood filter) */}
        {(tab === 'explore' || genre !== 'All' || mood !== 'All') && (
          <>
            <div className="flex items-start gap-2">
              <span className="w-16 shrink-0 pt-2 text-xs font-semibold text-zinc-400">Genre</span>
              <div className="flex min-w-0 flex-1 gap-1.5 overflow-x-auto pb-0.5 pr-8 [mask-image:linear-gradient(to_right,black_80%,transparent_100%)] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:flex-wrap sm:overflow-visible sm:pr-0 sm:[mask-image:none]">
                <button
                  type="button"
                  aria-pressed={genre === 'All'}
                  onClick={() => setGenre('All')}
                  className={`min-h-8 shrink-0 whitespace-nowrap rounded-full border px-3 text-xs font-semibold transition ${
                    genre === 'All'
                      ? 'border-violet-400/80 bg-[#8B5CF6]/25 text-white'
                      : 'border-white/10 bg-[#120d22] text-zinc-300 hover:border-white/25 hover:text-white'
                  }`}
                >
                  All
                </button>
                {MUSIC_GENRES.map((item) => {
                  const active = genre === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setGenre(active ? 'All' : item.id)}
                      className={`inline-flex min-h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 text-xs font-semibold transition ${
                        active
                          ? 'border-violet-400/80 bg-[#8B5CF6]/25 text-white'
                          : 'border-white/10 bg-[#120d22] text-zinc-300 hover:border-white/25 hover:text-white'
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: item.accentDot }}
                      />
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-start gap-2">
              <span className="w-16 shrink-0 pt-2 text-xs font-semibold text-zinc-400">Mood</span>
              <div className="flex min-w-0 flex-1 gap-1.5 overflow-x-auto pb-0.5 pr-8 [mask-image:linear-gradient(to_right,black_80%,transparent_100%)] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:flex-wrap sm:overflow-visible sm:pr-0 sm:[mask-image:none]">
                <button
                  type="button"
                  aria-pressed={mood === 'All'}
                  onClick={() => setMood('All')}
                  className={`min-h-8 shrink-0 whitespace-nowrap rounded-full border px-3 text-xs font-semibold transition ${
                    mood === 'All'
                      ? 'border-white/75 bg-white text-[#0b0714]'
                      : 'border-white/10 bg-[#120d22] text-zinc-300 hover:border-white/25 hover:text-white'
                  }`}
                >
                  All
                </button>
                {MUSIC_MOODS.map((item) => {
                  const active = mood === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setMood(active ? 'All' : item.id)}
                      className={`min-h-8 shrink-0 whitespace-nowrap rounded-full border px-3 text-xs font-semibold transition ${
                        active
                          ? 'border-white/75 bg-white text-[#0b0714]'
                          : 'border-white/10 bg-[#120d22] text-zinc-300 hover:border-white/25 hover:text-white'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </>
        )}

        {/* Active filter reset bar */}
        {activeFilterCount > 0 && (
          <div className="flex items-center justify-between gap-2 pt-0.5 text-xs">
            <span className="text-zinc-400">
              {activeFilterCount} filter{activeFilterCount === 1 ? '' : 's'} active
            </span>
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex items-center gap-1 whitespace-nowrap font-semibold text-[#C4B5FD] hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
              Clear filters
            </button>
          </div>
        )}
      </div>

      {/* Results Section Header */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0">
            <h2 className="flex items-center gap-2 text-lg font-extrabold tracking-tight text-white sm:text-xl">
              {sectionHeader.title}
              {tab === 'trending' && activeFilterCount === 0 && (
                <Flame className="h-4 w-4 text-orange-400" />
              )}
            </h2>
            <p className="mt-0.5 text-xs text-zinc-400">{sectionHeader.subtitle}</p>
          </div>
          {visibleTracks.length > 0 && (
            <button
              type="button"
              onClick={() => onPlayTrackList(visibleTracks, 0)}
              className="musickk-glow-btn inline-flex min-h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-4 text-xs font-extrabold"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              Play All
            </button>
          )}
        </div>

        {/* Clean Track Grid */}
        {visibleTracks.length > 0 ? (
          <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 md:grid-cols-4">
            {visibleTracks.map((track, index) => {
              const isDownloaded = downloadedIds.has(track.id);
              const isDownloading = downloadingIds.has(track.id);
              const isOnlineOnly = track.offlineAvailable === false || track.sourceProvider === 'Jamendo';
              const primaryArtist = extractPrimaryArtistName(track.artist);
              const displayTitle = formatTrackTitle(track.name, track.artist, track.albumName);
              const displayArtist = formatTrackArtist(track.artist);
              const metaParts = formatTrackCardMeta(track);

              return (
                <article
                  key={track.id}
                  className="harmonia-music-card group relative min-w-0 rounded-2xl p-2.5 sm:p-3"
                >
                  <button
                    type="button"
                    onClick={() => onPlayTrackList(visibleTracks, index)}
                    className="w-full text-left focus:outline-none"
                  >
                    <div className="relative aspect-square overflow-hidden rounded-xl bg-black">
                      <CoverImage
                        src={track.image}
                        alt={displayTitle}
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                      <span className="musickk-glow-btn absolute bottom-2 right-2 grid h-9 w-9 place-items-center rounded-full opacity-95 sm:translate-y-1 sm:opacity-0 sm:transition-all sm:group-hover:translate-y-0 sm:group-hover:opacity-100">
                        <Play className="h-4 w-4 fill-current pl-0.5" />
                      </span>
                    </div>
                    <div
                      className="mt-2.5 truncate text-[13px] font-bold text-white"
                      title={track.name}
                    >
                      {displayTitle}
                    </div>
                  </button>

                  {onOpenArtistName ? (
                    <button
                      type="button"
                      onClick={() => onOpenArtistName(primaryArtist)}
                      className="block max-w-full truncate text-left text-xs text-zinc-400 hover:text-white hover:underline"
                      title={track.artist}
                    >
                      {displayArtist}
                    </button>
                  ) : (
                    <div className="truncate text-xs text-zinc-400" title={track.artist}>
                      {displayArtist}
                    </div>
                  )}

                  {/* Unboxed static metadata (Zero-Pill discipline) */}
                  {metaParts.length > 0 && (
                    <p className="mt-0.5 truncate text-[11px] text-zinc-500">
                      {metaParts.join(' · ')}
                    </p>
                  )}

                  {tab === 'for-you' && track.aiReason && (
                    <p className="mt-1 line-clamp-1 text-[11px] text-[#C4B5FD]">
                      {track.aiReason}
                    </p>
                  )}

                  {/* Hover actions: Download + Hide irrelevant track */}
                  <div className="absolute right-4 top-4 z-10 flex items-center gap-1.5">
                    <DownloadButton
                      trackName={track.name}
                      downloaded={isDownloaded}
                      downloading={isDownloading}
                      onClick={() => onToggleDownload(track)}
                      disabled={isOnlineOnly}
                      disabledReason="This provider supports online listening only"
                      variant="overlay"
                      size="xs"
                      className={`shadow-md transition-opacity ${
                        isDownloaded || isDownloading
                          ? 'opacity-100'
                          : 'hidden sm:inline-flex sm:opacity-0 sm:group-hover:opacity-100 sm:focus:opacity-100'
                      }`}
                    />
                    {onHideTrack && (
                      <button
                        type="button"
                        onClick={() => onHideTrack(track)}
                        aria-label={`Hide ${displayTitle} from Discover`}
                        title="Not relevant — hide from Discover"
                        className="grid h-7 w-7 place-items-center rounded-full bg-black/75 text-zinc-200 opacity-85 backdrop-blur-sm transition hover:bg-black hover:text-white focus:opacity-100 sm:opacity-0 sm:group-hover:opacity-100"
                      >
                        <EyeOff className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-white/[0.08] bg-[#120d22] px-6 py-10 text-center">
            <Compass className="h-7 w-7 text-zinc-400" />
            <div className="space-y-1">
              <p className="text-sm font-bold text-white">No clean matches for this filter yet</p>
              <p className="max-w-md text-xs text-zinc-400">
                Try searching live for this exact combination or relax one of your active filters.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              {activeFilterCount > 0 && (
                <button
                  type="button"
                  disabled={searchingLive}
                  onClick={() => void runLiveFilterSearch()}
                  className="musickk-glow-btn min-h-10 whitespace-nowrap rounded-full px-4 text-xs font-extrabold disabled:opacity-50"
                >
                  {searchingLive ? 'Searching…' : 'Search live matches'}
                </button>
              )}
              {activeFilterCount > 0 && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="min-h-10 whitespace-nowrap rounded-full border border-white/15 bg-white/5 px-4 text-xs font-semibold text-zinc-200 hover:bg-white/10"
                >
                  Clear filters
                </button>
              )}
              {onOpenPersonalise && (
                <button
                  type="button"
                  onClick={onOpenPersonalise}
                  className="min-h-10 whitespace-nowrap rounded-full border border-white/10 px-4 text-xs font-semibold text-[#C4B5FD] hover:text-white"
                >
                  Edit taste
                </button>
              )}
            </div>
          </div>
        )}

        {/* Hidden tracks restore link */}
        {hiddenCount > 0 && onClearHiddenTracks && (
          <div className="flex items-center justify-center pt-2 text-xs text-zinc-500">
            <span>
              {hiddenCount} track{hiddenCount === 1 ? '' : 's'} hidden from Discover ·{' '}
            </span>
            <button
              type="button"
              onClick={onClearHiddenTracks}
              className="ml-1 font-semibold text-[#C4B5FD] hover:text-white hover:underline"
            >
              Restore all
            </button>
          </div>
        )}
      </section>
    </section>
  );
}
