import { ArrowDown, ArrowUp, ListPlus, Mic2, Play, Radio, Sparkles, Trash2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { LyricLine, MusicRegion, RightPanelMode, Track } from '../types/music';
import { fetchAiTrackInsights, type AiInsightsResponse } from '../utils/aiApi';
import { extractPrimaryArtistName } from '../utils/artistProfile';
import { resolveActiveLyricPair } from '../utils/playerEngine';
import { formatTrackArtist, formatTrackTitle } from '../utils/trackMetadata';
import { CoverImage } from './CoverImage';
import { DownloadButton } from './DownloadButton';

interface RightPanelProps {
  mode: RightPanelMode;
  onChangeMode: (mode: RightPanelMode) => void;
  currentTrack: Track | null;
  isPlaying?: boolean;
  queue: Track[];
  suggestedTracks?: Track[];
  currentIndex: number;
  lyrics: LyricLine[];
  currentTime: number;
  duration: number;
  downloadedIds: Set<string>;
  downloadingIds: Set<string>;
  onToggleDownload: (track: Track) => void;
  onOpenFullLyrics: () => void;
  onPlayIndex: (idx: number) => void;
  onRemoveIndex: (idx: number) => void;
  onMoveItem: (fromIdx: number, toIdx: number) => void;
  onClearQueue: () => void;
  onSaveQueueAsPlaylist?: () => void;
  onOpenArtistName?: (artistName: string) => void;
  region?: MusicRegion;
  autoRadioEnabled?: boolean;
  onToggleAutoRadio?: () => void;
  onStartAiRadio?: (track: Track) => void;
  onPlayTrack?: (track: Track) => void;
}

const trackInsightsCache = new Map<string, AiInsightsResponse>();

export function RightPanel({
  mode,
  onChangeMode,
  currentTrack,
  isPlaying = false,
  queue,
  suggestedTracks = [],
  currentIndex,
  lyrics,
  currentTime,
  duration,
  downloadedIds,
  downloadingIds,
  onToggleDownload,
  onOpenFullLyrics,
  onPlayIndex,
  onRemoveIndex,
  onMoveItem,
  onClearQueue,
  onSaveQueueAsPlaylist,
  onOpenArtistName,
  region = 'IN',
  autoRadioEnabled = true,
  onToggleAutoRadio,
  onStartAiRadio,
  onPlayTrack,
}: RightPanelProps) {
  const [insights, setInsights] = useState<AiInsightsResponse | null>(null);
  const [insightsLoading, setInsightsLoading] = useState(false);
  const [insightsError, setInsightsError] = useState('');

  const handleLoadInsights = async () => {
    if (!currentTrack) return;
    const cacheKey = `${region}::${currentTrack.id}`;
    const cached = trackInsightsCache.get(cacheKey);
    if (cached) {
      setInsights(cached);
      setInsightsError('');
      return;
    }
    setInsightsLoading(true);
    setInsightsError('');
    try {
      const res = await fetchAiTrackInsights(currentTrack, region);
      trackInsightsCache.set(cacheKey, res);
      setInsights(res);
    } catch (err) {
      setInsightsError(err instanceof Error ? err.message : 'Could not load AI insights.');
    } finally {
      setInsightsLoading(false);
    }
  };

  useEffect(() => {
    setInsightsError('');
    if (!currentTrack) {
      setInsights(null);
      return;
    }
    const cacheKey = `${region}::${currentTrack.id}`;
    const cached = trackInsightsCache.get(cacheKey);
    if (cached) {
      setInsights(cached);
      return;
    }
    setInsights(null);
    if (mode !== 'nowplaying') return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      if (cancelled) return;
      setInsightsLoading(true);
      fetchAiTrackInsights(currentTrack, region, { silent: true })
        .then((res) => {
          trackInsightsCache.set(cacheKey, res);
          if (!cancelled) setInsights(res);
        })
        .catch(() => {
          // Keep manual button available if automatic fetch fails transiently.
        })
        .finally(() => {
          if (!cancelled) setInsightsLoading(false);
        });
    }, 700);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [currentTrack?.id, mode, region]);

  if (mode === 'closed') return null;

  const pair = resolveActiveLyricPair(lyrics, currentTime, duration);
  const nextTrack =
    currentIndex >= 0 && currentIndex + 1 < queue.length ? queue[currentIndex + 1] : null;

  return (
    <>
      <div
        className="fixed inset-0 z-30 bg-black/70 backdrop-blur-xs xl:hidden"
        onClick={() => onChangeMode('closed')}
        aria-hidden="true"
      />
      <aside
        aria-label={mode === 'queue' ? 'Playback queue panel' : 'Now playing panel'}
        className="harmonia-sidebar fixed inset-y-2 right-2 z-40 flex w-[300px] flex-col rounded-xl p-3.5 shadow-2xl xl:static xl:h-full xl:shadow-none"
      >
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex rounded-full border border-violet-300/12 bg-[#0a0713] p-0.5">
          <button
            type="button"
            onClick={() => onChangeMode('nowplaying')}
            className={`rounded-full px-3 py-1 text-xs font-bold transition-colors ${
              mode === 'nowplaying'
                ? 'bg-[#8B5CF6]/25 text-[#EDE9FE] ring-1 ring-violet-400/35'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            Now Playing
          </button>
          <button
            type="button"
            onClick={() => onChangeMode('queue')}
            className={`rounded-full px-3 py-1 text-xs font-bold transition-colors ${
              mode === 'queue'
                ? 'bg-[#8B5CF6]/25 text-[#EDE9FE] ring-1 ring-violet-400/35'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            Queue ({queue.length})
          </button>
        </div>

        <button
          type="button"
          onClick={() => onChangeMode('closed')}
          aria-label="Close right panel"
          className="rounded-full p-1 text-zinc-400 hover:bg-white/10 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {mode === 'nowplaying' ? (
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto pr-1">
          {currentTrack ? (
            <>
              <div className="overflow-hidden rounded-lg bg-black shadow-lg">
                <CoverImage
                  src={currentTrack.image}
                  alt={formatTrackTitle(currentTrack.name, currentTrack.artist, currentTrack.albumName)}
                  className="aspect-square w-full object-cover"
                />
              </div>

              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <h2 className="truncate text-lg font-extrabold text-white" title={currentTrack.name}>
                    {formatTrackTitle(currentTrack.name, currentTrack.artist, currentTrack.albumName)}
                  </h2>
                  {onOpenArtistName ? (
                    <button
                      type="button"
                      onClick={() => onOpenArtistName(extractPrimaryArtistName(currentTrack.artist))}
                      className="block max-w-full truncate text-left text-sm text-zinc-300 hover:text-white hover:underline"
                      title={currentTrack.artist}
                    >
                      {formatTrackArtist(currentTrack.artist)}
                    </button>
                  ) : (
                    <p className="truncate text-sm text-zinc-400" title={currentTrack.artist}>
                      {formatTrackArtist(currentTrack.artist)}
                    </p>
                  )}
                  <p className="mt-0.5 truncate text-xs text-zinc-500">
                    {currentTrack.albumName}
                    {currentTrack.language ? ` · ${currentTrack.language}` : ''}
                  </p>
                  {currentTrack.sourceProvider && (
                    <p className="mt-1 truncate text-[10px] text-zinc-500">
                      Source: {currentTrack.sourceProvider}
                      {currentTrack.sourceAvailability === 'preview' && !downloadedIds.has(currentTrack.id) && (
                        <span className="text-amber-300/90"> · 30s preview</span>
                      )}
                    </p>
                  )}
                  {currentTrack.sourceProvider === 'Jamendo' && currentTrack.sourcePageUrl && (
                    <div className="mt-1 flex flex-wrap gap-x-2 text-[10px]">
                      <a href={currentTrack.sourcePageUrl} target="_blank" rel="noreferrer" className="text-[var(--accent-soft)] underline underline-offset-2">Jamendo track</a>
                      {currentTrack.sourceLicense && (
                        <a href={currentTrack.sourceLicense} target="_blank" rel="noreferrer" className="text-zinc-500 underline underline-offset-2">Licence</a>
                      )}
                    </div>
                  )}
                </div>
                <DownloadButton
                  trackName={currentTrack.name}
                  downloaded={downloadedIds.has(currentTrack.id)}
                  downloading={downloadingIds.has(currentTrack.id)}
                  onClick={() => onToggleDownload(currentTrack)}
                  disabled={currentTrack.offlineAvailable === false}
                  disabledReason="This provider supports online listening only"
                  size="sm"
                  className="mt-0.5"
                />
              </div>

              {/* Compact Lyrics Preview Card */}
              <div className="rounded-xl border border-violet-300/10 bg-[#151024] p-3.5">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-bold text-white">Synced Lyrics</span>
                  <button
                    type="button"
                    onClick={onOpenFullLyrics}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-[#A78BFA] hover:text-[#DDD6FE] hover:underline"
                  >
                    <Mic2 className="h-3 w-3" />
                    Expand
                  </button>
                </div>
                <p className="text-sm font-bold leading-snug text-white">
                  {pair.current || 'Playing vocal track...'}
                </p>
                {pair.next && (
                  <p className="mt-1 text-xs leading-snug text-zinc-400">{pair.next}</p>
                )}
              </div>

              {nextTrack && (
                <div className="rounded-xl border border-violet-300/10 bg-[#151024] p-3">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-xs font-bold text-white">Next in queue</span>
                    <button
                      type="button"
                      onClick={() => onChangeMode('queue')}
                      className="text-[11px] font-semibold text-zinc-400 hover:text-white"
                    >
                      Open queue
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => onPlayIndex(currentIndex + 1)}
                    className="flex w-full items-center gap-2.5 rounded-md p-1 text-left hover:bg-white/[0.06]"
                  >
                    <CoverImage
                      src={nextTrack.image}
                      alt={formatTrackTitle(nextTrack.name, nextTrack.artist, nextTrack.albumName)}
                      className="h-10 w-10 shrink-0 rounded object-cover"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-xs font-bold text-white" title={nextTrack.name}>
                        {formatTrackTitle(nextTrack.name, nextTrack.artist, nextTrack.albumName)}
                      </div>
                      <div className="truncate text-[11px] text-zinc-400" title={nextTrack.artist}>
                        {formatTrackArtist(nextTrack.artist)}
                      </div>
                    </div>
                  </button>
                </div>
              )}

              {/* AI DJ Radio & Track Insights */}
              <div className="space-y-2.5 rounded-xl border border-violet-400/20 bg-gradient-to-br from-[#1b1233] to-[#110c20] p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#DDD6FE]">
                    <Sparkles className="h-3.5 w-3.5 text-[#A78BFA]" />
                    Track Companion
                  </span>
                  {onToggleAutoRadio && (
                    <button
                      type="button"
                      onClick={onToggleAutoRadio}
                      aria-pressed={autoRadioEnabled}
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold transition-colors ${
                        autoRadioEnabled
                          ? 'bg-[#8B5CF6]/30 text-[#EDE9FE]'
                          : 'bg-white/10 text-zinc-400'
                      }`}
                    >
                      Auto Radio {autoRadioEnabled ? 'ON' : 'OFF'}
                    </button>
                  )}
                </div>

                <div className="flex gap-1.5">
                  {onStartAiRadio && (
                    <button
                      type="button"
                      onClick={() => onStartAiRadio(currentTrack)}
                      className="musickk-glow-btn inline-flex flex-1 items-center justify-center gap-1 rounded-full px-2.5 py-1.5 text-[11px] font-extrabold"
                    >
                      <Radio className="h-3 w-3" />
                      Radio Mix
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={insightsLoading}
                    onClick={() => void handleLoadInsights()}
                    className="inline-flex flex-1 items-center justify-center gap-1 rounded-full border border-violet-300/20 bg-white/[0.06] px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-white/15 disabled:opacity-50"
                  >
                    <Sparkles className="h-3 w-3 text-[#A78BFA]" />
                    {insightsLoading ? 'Loading…' : 'Insights'}
                  </button>
                </div>

                {insightsError && (
                  <p className="text-[11px] text-amber-200">{insightsError}</p>
                )}

                {insights && (
                  <div className="space-y-2 border-t border-white/10 pt-2">
                    <p className="text-xs leading-relaxed text-zinc-200">{insights.story}</p>
                    <p className="text-[11px] text-[#C4B5FD]">
                      {insights.mood} · {insights.energy} · Best for {insights.bestMoment}
                    </p>
                    {insights.similarTracks.length > 0 && onPlayTrack && (
                      <div className="space-y-1 pt-1">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">Similar playable picks</div>
                        {insights.similarTracks.map((sim) => (
                          <button
                            key={sim.id}
                            type="button"
                            onClick={() => onPlayTrack(sim)}
                            className="flex w-full items-center gap-2 rounded-lg p-1 text-left hover:bg-white/[0.08]"
                          >
                            <CoverImage src={sim.image} alt={formatTrackTitle(sim.name, sim.artist, sim.albumName)} className="h-7 w-7 shrink-0 rounded object-cover" />
                            <div className="min-w-0 flex-1">
                              <div className="truncate text-[11px] font-semibold text-white" title={sim.name}>
                                {formatTrackTitle(sim.name, sim.artist, sim.albumName)}
                              </div>
                              <div className="truncate text-[10px] text-zinc-400" title={sim.artist}>
                                {formatTrackArtist(sim.artist)}
                              </div>
                            </div>
                            <Play className="h-3 w-3 shrink-0 text-[#A78BFA]" />
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="space-y-3">
              <div className="rounded-xl border border-violet-300/10 bg-gradient-to-br from-[#191130] to-[#0f0b1c] p-3.5">
                <div className="text-xs font-extrabold text-white">Ready to play</div>
                <p className="mt-1 text-[11px] leading-relaxed text-zinc-400">
                  Pick a song below for synced lyrics, track stories, and seamless queue controls.
                </p>
              </div>
              {suggestedTracks.length > 0 && onPlayTrack && (
                <div className="space-y-1">
                  <div className="px-1 text-[11px] font-bold text-zinc-400">Quick starters</div>
                  {suggestedTracks.slice(0, 6).map((track) => {
                    const cleanTitle = formatTrackTitle(track.name, track.artist, track.albumName);
                    const cleanArtist = formatTrackArtist(track.artist);
                    return (
                      <button
                        key={`starter-${track.id}`}
                        type="button"
                        onClick={() => onPlayTrack(track)}
                        className="group flex w-full items-center gap-2.5 rounded-xl p-1.5 text-left transition-colors hover:bg-white/[0.07]"
                      >
                        <div className="relative h-10 w-10 shrink-0 overflow-hidden rounded-lg bg-black">
                          <CoverImage
                            src={track.image}
                            alt={cleanTitle}
                            className="h-full w-full object-cover"
                          />
                          <span
                            aria-hidden="true"
                            className="absolute inset-0 grid place-items-center bg-black/50 opacity-0 transition-opacity group-hover:opacity-100"
                          >
                            <Play className="h-3.5 w-3.5 fill-current text-white" />
                          </span>
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-xs font-bold text-white" title={track.name}>
                            {cleanTitle}
                          </div>
                          <div className="truncate text-[11px] text-zinc-400" title={track.artist}>
                            {cleanArtist}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-zinc-400">
              {queue.length} {queue.length === 1 ? 'track' : 'tracks'}
            </span>
            {queue.length > 0 && (
              <div className="flex items-center gap-1">
                {onSaveQueueAsPlaylist && (
                  <button
                    type="button"
                    onClick={onSaveQueueAsPlaylist}
                    aria-label="Save queue as playlist"
                    title="Save queue as playlist"
                    className="inline-flex items-center gap-1 rounded-md bg-white/[0.06] px-2 py-1 text-[11px] font-bold text-[#DDD6FE] hover:bg-[#8B5CF6]/25 hover:text-white"
                  >
                    <ListPlus className="h-3 w-3" />
                    Save
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClearQueue}
                  className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-bold text-zinc-400 hover:bg-white/10 hover:text-white"
                >
                  <Trash2 className="h-3 w-3" />
                  Clear
                </button>
              </div>
            )}
          </div>

          <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto pr-1">
            {queue.length === 0 ? (
              <div className="rounded-xl border border-violet-300/10 bg-[#151024] p-4 text-xs text-zinc-400">
                Queue is empty. Play a song or playlist to queue tracks.
              </div>
            ) : (
              queue.map((track, idx) => {
                const isNow = idx === currentIndex;
                return (
                  <div
                    key={`${track.id}-${idx}`}
                    className={`group flex items-center gap-2 rounded-xl p-1.5 transition-colors ${
                      isNow ? 'bg-[#8B5CF6]/18 ring-1 ring-violet-400/25' : 'hover:bg-white/[0.06]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onPlayIndex(idx)}
                      className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                    >
                      <div className="relative h-10 w-10 shrink-0 overflow-hidden rounded-lg">
                        <CoverImage
                          src={track.image}
                          alt={formatTrackTitle(track.name, track.artist, track.albumName)}
                          className="h-full w-full object-cover"
                        />
                        {isNow && isPlaying && (
                          <span
                            aria-hidden="true"
                            className="absolute inset-0 flex items-end justify-center gap-[2px] bg-black/50 pb-2.5"
                          >
                            <span className="musickk-eq-bar h-3.5 w-[2.5px] rounded-full bg-[#C4B5FD]" />
                            <span className="musickk-eq-bar h-3.5 w-[2.5px] rounded-full bg-white" />
                            <span className="musickk-eq-bar h-3.5 w-[2.5px] rounded-full bg-[#A78BFA]" />
                          </span>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div
                          title={track.name}
                          className={`truncate text-xs font-bold ${
                            isNow ? 'text-[#DDD6FE]' : 'text-white'
                          }`}
                        >
                          {formatTrackTitle(track.name, track.artist, track.albumName)}
                        </div>
                        <div className="truncate text-[11px] text-zinc-400" title={track.artist}>
                          {formatTrackArtist(track.artist)}
                        </div>
                      </div>
                    </button>

                    <div className="flex items-center gap-0.5">
                      <DownloadButton
                        trackName={track.name}
                        downloaded={downloadedIds.has(track.id)}
                        downloading={downloadingIds.has(track.id)}
                        onClick={() => onToggleDownload(track)}
                        disabled={track.offlineAvailable === false}
                        disabledReason="This provider supports online listening only"
                        size="xs"
                        className="mr-0.5"
                      />
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => onMoveItem(idx, idx - 1)}
                        aria-label={`Move ${track.name} up`}
                        className="rounded p-1 text-zinc-500 hover:text-white disabled:opacity-25"
                      >
                        <ArrowUp className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === queue.length - 1}
                        onClick={() => onMoveItem(idx, idx + 1)}
                        aria-label={`Move ${track.name} down`}
                        className="rounded p-1 text-zinc-500 hover:text-white disabled:opacity-25"
                      >
                        <ArrowDown className="h-3 w-3" />
                      </button>
                      {!isNow && (
                        <button
                          type="button"
                          onClick={() => onPlayIndex(idx)}
                          aria-label={`Play ${track.name}`}
                          className="rounded p-1 text-zinc-400 hover:text-[var(--accent-emerald)]"
                        >
                          <Play className="h-3 w-3 fill-current" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onRemoveIndex(idx)}
                        aria-label={`Remove ${track.name}`}
                        className="rounded p-1 text-zinc-500 hover:text-white"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </aside>
    </>
  );
}
