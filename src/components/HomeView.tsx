import { Pause, Play, Shuffle, Sparkles } from 'lucide-react';
import { memo, useMemo, useState } from 'react';
import { SEED_PLAYLISTS } from '../data/catalog';
import type { MusicLanguage, MusicRegion, Track } from '../types/music';
import { dedupeCanonicalTracks, extractPrimaryArtistName } from '../utils/artistProfile';
import {
  formatTime,
  getGreetingForHour,
  normalizeDiscoverLanguage,
  REGION_LABELS,
  toProxiedImageUrl,
} from '../utils/playerEngine';
import { formatTrackArtist, formatTrackTitle } from '../utils/trackMetadata';
import { buildOrderedLanguageFilter, isJunkTrack } from '../utils/tasteTaxonomy';
import { CoverImage } from './CoverImage';
import { DownloadButton } from './DownloadButton';
import { LiveWallpaper } from './LiveWallpaper';

interface HomeViewProps {
  displayName: string;
  currentTrack?: Track | null;
  isPlaying?: boolean;
  currentTime?: number;
  duration?: number;
  onTogglePlay?: () => void;
  personalizedFeedTracks: Track[];
  region: MusicRegion;
  languageFilter: MusicLanguage | 'All';
  onLanguageFilterChange: (lang: MusicLanguage | 'All') => void;
  preferredLanguages?: MusicLanguage[];
  recommendedTracks: Track[];
  recommendationReason: string;
  regionalTracks: Track[];
  recentlyPlayed: Track[];
  likedCount: number;
  likedTracks: Track[];
  playCounts: Record<string, number>;
  playedTracks: Track[];
  downloadedIds: Set<string>;
  downloadingIds: Set<string>;
  onPlayTrackList: (tracks: Track[], startIndex: number) => void;
  onToggleDownload: (track: Track) => void;
  onOpenLiked: () => void;
  onOpenRecent: () => void;
  onOpenCollection?: (title: string, subtitle: string, tracks: Track[]) => void;
  onOpenPersonalise: () => void;
  onOpenArtistName?: (artistName: string) => void;
}

export const HomeView = memo(function HomeView({
  displayName,
  currentTrack = null,
  isPlaying = false,
  currentTime = 0,
  duration = 0,
  onTogglePlay,
  personalizedFeedTracks,
  region,
  languageFilter,
  onLanguageFilterChange,
  preferredLanguages = [],
  recommendedTracks,
  recommendationReason,
  regionalTracks,
  recentlyPlayed,
  likedCount,
  likedTracks,
  playCounts,
  playedTracks,
  downloadedIds,
  downloadingIds,
  onPlayTrackList,
  onToggleDownload,
  onOpenLiked,
  onOpenRecent,
  onOpenCollection,
  onOpenPersonalise,
  onOpenArtistName,
}: HomeViewProps) {
  const [sessionSeed] = useState(() => Math.floor(Math.random() * 10000) + 1);
  const baseGreeting = getGreetingForHour(new Date().getHours());
  const cleanName = displayName.trim();
  const greetingName =
    cleanName && cleanName.toLowerCase() !== 'listener' ? cleanName : '';

  const filterByLang = (tracks: Track[]) => {
    if (languageFilter === 'All') return tracks;
    const targetLang = normalizeDiscoverLanguage(languageFilter) || languageFilter;
    return tracks.filter(
      (t) => (normalizeDiscoverLanguage(t.language) || t.language) === targetLang
    );
  };

  const visibleRecommended = filterByLang(recommendedTracks);
  const visibleRegional = filterByLang(regionalTracks);

  const continueTrack =
    currentTrack || recentlyPlayed[0] || visibleRecommended[0] || visibleRegional[0] || null;
  const continueIsActive = Boolean(currentTrack && continueTrack?.id === currentTrack.id);
  const continueDuration =
    continueIsActive && duration > 0 ? duration : continueTrack?.duration || 0;
  const continueProgressPct =
    continueIsActive && continueDuration > 0
      ? Math.min(100, Math.max(0, (currentTime / continueDuration) * 100))
      : 0;

  const handleContinueAction = () => {
    if (!continueTrack) return;
    if (continueIsActive && onTogglePlay) {
      onTogglePlay();
      return;
    }
    const sourceList = recentlyPlayed.some((t) => t.id === continueTrack.id)
      ? recentlyPlayed
      : visibleRecommended.some((t) => t.id === continueTrack.id)
        ? visibleRecommended
        : [continueTrack];
    const startIdx = Math.max(
      0,
      sourceList.findIndex((t) => t.id === continueTrack.id)
    );
    onPlayTrackList(sourceList, startIdx);
  };

  const randomDiscoverTracks = useMemo(() => {
    const excludeIds = new Set([
      ...visibleRecommended.slice(0, 6).map((t) => t.id),
      ...recentlyPlayed.slice(0, 6).map((t) => t.id),
    ]);
    const sourcePool =
      visibleRegional.length >= 4
        ? visibleRegional
        : [...visibleRegional, ...visibleRecommended];
    const pool = dedupeCanonicalTracks(sourcePool).filter(
      (track) => !excludeIds.has(track.id)
    );
    const hashScore = (id: string) => {
      let h = 2166136261 ^ sessionSeed;
      for (let i = 0; i < id.length; i += 1) {
        h ^= id.charCodeAt(i);
        h = Math.imul(h, 16777619);
      }
      return h >>> 0;
    };
    return [...pool]
      .sort((a, b) => hashScore(a.id) - hashScore(b.id))
      .slice(0, 8);
  }, [visibleRegional, visibleRecommended, recentlyPlayed, sessionSeed]);

  const smartTrackPool = useMemo(() => {
    const seen = new Set<string>();
    return [
      ...(playedTracks || []),
      ...(likedTracks || []),
      ...(recentlyPlayed || []),
      ...(recommendedTracks || []),
      ...(personalizedFeedTracks || []),
      ...(regionalTracks || []),
    ].filter((track) => {
      if (!track?.id || seen.has(track.id) || isJunkTrack(track)) return false;
      seen.add(track.id);
      return true;
    });
  }, [playedTracks, likedTracks, recentlyPlayed, recommendedTracks, personalizedFeedTracks, regionalTracks]);

  const allTimeFavorites = useMemo(() => {
    const counts = playCounts || {};
    return smartTrackPool
      .filter((track) => (counts[track.id] || 0) > 0)
      .sort((a, b) => (counts[b.id] || 0) - (counts[a.id] || 0))
      .slice(0, 10);
  }, [smartTrackPool, playCounts]);

  const renderCarouselShelf = (
    title: string,
    tracks: Track[],
    subtitle?: string,
    compact?: boolean,
    onSeeAll?: () => void
  ) => {
    const uniqueTracks = dedupeCanonicalTracks(tracks);
    if (!uniqueTracks.length) return null;
    return (
      <section className="space-y-3">
        <div className="flex items-end justify-between gap-4">
          <div className="min-w-0 flex-1 pr-2">
            <h2 className="text-[17px] font-extrabold tracking-tight text-white sm:text-xl">
              {title}
            </h2>
            {subtitle && (
              <p className="mt-0.5 truncate text-xs text-zinc-400">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={
              onSeeAll ||
              (onOpenCollection
                ? () =>
                    onOpenCollection(
                      title,
                      subtitle || `${uniqueTracks.length} songs`,
                      uniqueTracks
                    )
                : () => onPlayTrackList(uniqueTracks, 0))
            }
            className="shrink-0 cursor-pointer whitespace-nowrap text-xs font-bold text-[#C4B5FD] transition-colors hover:text-white"
          >
            See all →
          </button>
        </div>

        <div
          className={`-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:mx-0 sm:grid sm:gap-4 sm:overflow-visible sm:px-0 ${
            compact
              ? 'sm:grid-cols-4 lg:grid-cols-5'
              : 'sm:grid-cols-3 md:grid-cols-4'
          }`}
        >
          {uniqueTracks.slice(0, compact ? 10 : 8).map((track, idx) => {
            const isDownloaded = downloadedIds.has(track.id);
            const isDownloading = downloadingIds.has(track.id);
            const isOnlineOnly =
              track.offlineAvailable === false || track.sourceProvider === 'Jamendo';
            const primaryArtist = extractPrimaryArtistName(track.artist);
            const cleanTitle = formatTrackTitle(track.name, track.artist, track.albumName);
            const cleanArtist = formatTrackArtist(track.artist);
            return (
              <article
                key={`${title}-${track.id}`}
                className={`group relative shrink-0 snap-start sm:shrink ${
                  compact ? 'w-[108px] sm:w-auto' : 'w-[138px] sm:w-auto'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onPlayTrackList(uniqueTracks, idx)}
                  className="w-full text-left focus:outline-none"
                >
                  <div className="relative aspect-square w-full overflow-hidden rounded-2xl border border-violet-300/10 bg-[#120c22] shadow-[0_10px_28px_rgba(0,0,0,0.4)]">
                    <CoverImage
                      src={track.image}
                      alt={cleanTitle}
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                    <span
                      aria-hidden="true"
                      className="musickk-glow-btn absolute bottom-2 right-2 grid h-9 w-9 place-items-center rounded-full opacity-95 sm:h-10 sm:w-10 sm:translate-y-2 sm:opacity-0 sm:group-hover:translate-y-0 sm:group-hover:opacity-100"
                    >
                      <Play className="h-4 w-4 fill-current pl-0.5" />
                    </span>
                  </div>
                  <div className="mt-2 truncate text-[13px] font-bold text-white" title={track.name}>
                    {cleanTitle}
                  </div>
                </button>
                {!compact &&
                  (onOpenArtistName ? (
                    <button
                      type="button"
                      onClick={() => onOpenArtistName(primaryArtist)}
                      className="block max-w-full truncate text-left text-[11px] text-zinc-400 hover:text-white hover:underline"
                    >
                      {cleanArtist}
                    </button>
                  ) : (
                    <div className="truncate text-[11px] text-zinc-400">{cleanArtist}</div>
                  ))}
                {!compact && (
                  <DownloadButton
                    trackName={track.name}
                    downloaded={isDownloaded}
                    downloading={isDownloading}
                    onClick={() => onToggleDownload(track)}
                    disabled={isOnlineOnly}
                    disabledReason="This provider supports online listening only"
                    variant="overlay"
                    size="xs"
                    className={`absolute right-2 top-2 z-10 shadow-md transition-opacity ${
                      isDownloaded || isDownloading
                        ? 'opacity-100'
                        : 'opacity-0 sm:group-hover:opacity-100 sm:focus:opacity-100'
                    }`}
                  />
                )}
              </article>
            );
          })}
        </div>
      </section>
    );
  };

  return (
    <div className="space-y-7 pb-10">
      {/* Screen 1: Full-Bleed Live Wallpaper Hero */}
      <section
        className="relative isolate -mx-4 -mt-2 overflow-hidden bg-[var(--bg-shell)] sm:-mx-6 sm:mt-0 sm:rounded-3xl"
        style={{ clipPath: 'inset(0)' }}
      >
        <div
          className="pointer-events-none absolute inset-0 overflow-hidden bg-[var(--bg-shell)]"
          style={{ clipPath: 'inset(0)' }}
        >
          {/* Ambient cover-art atmospheric glow blending left side smoothly into the wallpaper */}
          {continueTrack?.image && (
            <img
              src={toProxiedImageUrl(continueTrack.image) || continueTrack.image}
              alt=""
              aria-hidden="true"
              referrerPolicy="no-referrer"
              onError={(e) => {
                e.currentTarget.style.display = 'none';
              }}
              className="pointer-events-none absolute -left-16 -top-16 hidden h-[135%] w-[78%] scale-110 object-cover opacity-[0.24] blur-3xl saturate-150 [mask-image:linear-gradient(to_right,black_0%,black_40%,transparent_95%)] sm:block"
            />
          )}
          <div className="absolute inset-0 h-full w-full">
            <LiveWallpaper
              surface="hero"
              className="h-full w-full"
              objectPositionClassName="object-[50%_58%]"
            />
          </div>
          {/* Smooth full-bleed cinematic vignettes: eliminates ugly wallpaper cuts and seams while preserving crystal-clear readability */}
          <div className="absolute inset-0 bg-gradient-to-r from-[var(--bg-shell)]/86 via-[var(--bg-shell)]/42 to-[var(--bg-shell)]/16" />
          <div className="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-[var(--bg-shell)] via-[var(--bg-shell)]/48 to-transparent" />
          <div className="absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-[var(--bg-shell)]/45 to-transparent sm:hidden" />
        </div>

        <div className="relative z-10 flex min-h-[410px] flex-col justify-between gap-6 px-4 pb-5 pt-5 sm:min-h-[420px] sm:px-7 sm:pb-7 sm:pt-7">
          {/* Top greeting & quick actions */}
          <div className="flex items-start justify-between gap-3">
            <div className="max-w-lg pt-1 sm:pt-5">
              <h1 className="text-balance text-3xl font-extrabold leading-[1.08] tracking-tight text-white drop-shadow-[0_4px_18px_rgba(0,0,0,0.85)] sm:text-5xl">
                {baseGreeting}
                {greetingName ? (
                  <>
                    ,<br />
                    <span className="bg-gradient-to-r from-white via-[#EDE9FE] to-[#A78BFA] bg-clip-text text-transparent">
                      {greetingName}
                    </span>
                  </>
                ) : null}
              </h1>
              <p className="mt-2 text-sm font-medium text-white/90 drop-shadow-[0_2px_10px_rgba(0,0,0,0.85)]">
                Let the music flow...
              </p>
            </div>

            <button
              type="button"
              onClick={onOpenPersonalise}
              className="mt-1 inline-flex shrink-0 items-center gap-1.5 rounded-full border border-violet-300/30 bg-[#0d081a]/70 px-3.5 py-2 text-xs font-bold text-white backdrop-blur-md transition-colors hover:border-violet-300/60 hover:bg-[#1f133b]"
            >
              <Sparkles className="h-3.5 w-3.5 text-[#A78BFA]" />
              Taste
            </button>
          </div>

          {/* Language pills + Glass Continue Listening card */}
          <div className="space-y-3">
            <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pr-10 [mask-image:linear-gradient(to_right,black_74%,transparent_100%)] [scrollbar-width:none] sm:[mask-image:none] [&::-webkit-scrollbar]:hidden">
              {(['All', ...buildOrderedLanguageFilter(preferredLanguages).slice(0, 5)] as const).map((lang) => {
                const active = languageFilter === lang;
                return (
                  <button
                    key={lang}
                    type="button"
                    onClick={() => onLanguageFilterChange(lang)}
                    className={`shrink-0 whitespace-nowrap rounded-full px-4 py-1.5 text-xs font-bold transition-colors ${
                      active
                        ? 'bg-[#8B5CF6] text-white shadow-[0_6px_18px_rgba(139,92,246,0.5)]'
                        : 'border border-white/20 bg-[#0b0714]/55 text-white backdrop-blur-md hover:bg-white/15'
                    }`}
                  >
                    {lang}
                  </button>
                );
              })}
            </div>

            {continueTrack && (
              <div className="max-w-xl rounded-2xl border border-violet-300/20 bg-[#0e091b]/75 p-3.5 shadow-[0_14px_40px_rgba(0,0,0,0.5)] backdrop-blur-xl">
                <div className="mb-2 flex items-center justify-between text-[11px] font-bold text-[#DDD6FE]">
                  <span className="inline-flex items-center gap-2">
                    {continueIsActive && isPlaying && (
                      <span aria-hidden="true" className="inline-flex h-3 items-end gap-[2px]">
                        <span className="musickk-eq-bar h-full w-[2.5px] rounded-full bg-[#A78BFA]" />
                        <span className="musickk-eq-bar h-full w-[2.5px] rounded-full bg-[#C4B5FD]" />
                        <span className="musickk-eq-bar h-full w-[2.5px] rounded-full bg-[#8B5CF6]" />
                      </span>
                    )}
                    {continueIsActive && isPlaying
                      ? 'Now Playing'
                      : continueIsActive || recentlyPlayed.length > 0
                        ? 'Continue Listening'
                        : 'Featured Pick'}
                  </span>
                  {continueDuration > 0 && (
                    <span className="font-mono-num text-zinc-300">
                      {continueIsActive ? `${formatTime(currentTime)} / ` : ''}
                      {formatTime(continueDuration)}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={handleContinueAction}
                    className="flex min-w-0 flex-1 items-center gap-3 text-left focus:outline-none"
                  >
                    <CoverImage
                      src={continueTrack.image}
                      alt={continueTrack.name}
                      className="h-14 w-14 shrink-0 rounded-xl object-cover shadow-lg ring-1 ring-white/10"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[15px] font-extrabold text-white">
                        {formatTrackTitle(continueTrack.name, continueTrack.artist, continueTrack.albumName)}
                      </div>
                      <div className="truncate text-xs text-zinc-300">
                        {formatTrackArtist(continueTrack.artist)}
                      </div>
                      {continueIsActive && (
                        <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-white/15">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-[#8B5CF6] to-[#C4B5FD] transition-[width] duration-200"
                            style={{ width: `${continueProgressPct}%` }}
                          />
                        </div>
                      )}
                    </div>
                  </button>
                  {visibleRecommended.length > 1 && (
                    <button
                      type="button"
                      onClick={() => {
                        const shuffled = [...visibleRecommended].sort(() => Math.random() - 0.5);
                        onPlayTrackList(shuffled, 0);
                      }}
                      aria-label="Shuffle play mix"
                      title="Shuffle your mix"
                      className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-violet-300/20 bg-white/[0.06] text-zinc-200 transition hover:border-violet-300/45 hover:bg-white/15 hover:text-white active:scale-95"
                    >
                      <Shuffle className="h-4 w-4" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleContinueAction}
                    aria-label={continueIsActive && isPlaying ? 'Pause' : `Play ${continueTrack.name}`}
                    className="musickk-glow-btn grid h-12 w-12 shrink-0 place-items-center rounded-full active:scale-95"
                  >
                    {continueIsActive && isPlaying ? (
                      <Pause className="h-5 w-5 fill-current" />
                    ) : (
                      <Play className="h-5 w-5 fill-current pl-0.5" />
                    )}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* For You Horizontal Carousel */}
      {visibleRecommended.length > 0 &&
        renderCarouselShelf(
          'For You',
          visibleRecommended,
          recommendationReason,
          false,
          () => {
            if (onOpenCollection) {
              onOpenCollection(
                'For You',
                recommendationReason || 'Your personalized daily mix',
                filterByLang(recommendedTracks)
              );
            }
          }
        )}

      {/* Recently Played Compact Horizontal Strip */}
      {recentlyPlayed.length > 0 &&
        renderCarouselShelf('Recently Played', recentlyPlayed, undefined, true, onOpenRecent)}

      {/* Quick Liked / Library Shortcuts */}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <button
          type="button"
          onClick={onOpenLiked}
          className="flex items-center gap-3 overflow-hidden rounded-2xl border border-violet-300/12 bg-gradient-to-r from-[#2b1457]/80 to-[#140d24] p-2.5 pr-4 text-left transition hover:border-violet-300/35"
        >
          <CoverImage
            src={likedTracks[0]?.image || SEED_PLAYLISTS[4].image}
            alt="Liked Songs"
            className="h-12 w-12 shrink-0 rounded-xl object-cover"
          />
          <div className="min-w-0">
            <div className="truncate text-sm font-bold text-white">Liked Songs</div>
            <div className="text-[11px] text-zinc-300">{likedCount} saved</div>
          </div>
        </button>
        <button
          type="button"
          onClick={onOpenRecent}
          className="flex items-center gap-3 overflow-hidden rounded-2xl border border-violet-300/12 bg-[#140e24] p-2.5 pr-4 text-left transition hover:border-violet-300/35"
        >
          <CoverImage
            src={recentlyPlayed[0]?.image || SEED_PLAYLISTS[0].image}
            alt="History"
            className="h-12 w-12 shrink-0 rounded-xl object-cover"
          />
          <div className="min-w-0">
            <div className="truncate text-sm font-bold text-white">Listening History</div>
            <div className="text-[11px] text-zinc-400">{recentlyPlayed.length} recent</div>
          </div>
        </button>
        <button
          type="button"
          onClick={() => onPlayTrackList(regionalTracks, 0)}
          className="col-span-2 flex items-center gap-3 overflow-hidden rounded-2xl border border-violet-300/12 bg-[#140e24] p-2.5 pr-4 text-left transition hover:border-violet-300/35 lg:col-span-1"
        >
          <CoverImage
            src={regionalTracks[0]?.image || SEED_PLAYLISTS[1].image}
            alt={`Trending in ${REGION_LABELS[region]}`}
            className="h-12 w-12 shrink-0 rounded-xl object-cover"
          />
          <div className="min-w-0">
            <div className="truncate text-sm font-bold text-white">
              {REGION_LABELS[region]} Charts
            </div>
            <div className="text-[11px] text-zinc-400">Play trending hits</div>
          </div>
        </button>
      </section>

      {allTimeFavorites.length > 0 &&
        renderCarouselShelf(
          'All-Time Favourites',
          allTimeFavorites,
          'Most played in your library',
          false,
          onOpenCollection
            ? () => {
                const counts = playCounts || {};
                const fullList = smartTrackPool
                  .filter((track) => (counts[track.id] || 0) > 0)
                  .sort((a, b) => (counts[b.id] || 0) - (counts[a.id] || 0));
                onOpenCollection('All-Time Favourites', 'Most played in your library', fullList);
              }
            : undefined
        )}

      {randomDiscoverTracks.length > 0 &&
        renderCarouselShelf(
          'Fresh Mix',
          randomDiscoverTracks,
          'Explore outside your usual rotation',
          false,
          () => {
            if (onOpenCollection) {
              onOpenCollection(
                'Fresh Mix',
                'Explore outside your usual rotation',
                personalizedFeedTracks.length > 0 ? personalizedFeedTracks : randomDiscoverTracks
              );
            }
          }
        )}

      {renderCarouselShelf(
        `Popular in ${REGION_LABELS[region]}`,
        visibleRegional,
        languageFilter === 'All'
          ? `Top picks across ${REGION_LABELS[region]}`
          : `${languageFilter} picks across ${REGION_LABELS[region]}`,
        false,
        () => {
          if (onOpenCollection) {
            onOpenCollection(
              `Popular in ${REGION_LABELS[region]}`,
              languageFilter === 'All'
                ? `Top picks across ${REGION_LABELS[region]}`
                : `${languageFilter} picks across ${REGION_LABELS[region]}`,
              visibleRegional
            );
          }
        }
      )}
    </div>
  );
});
