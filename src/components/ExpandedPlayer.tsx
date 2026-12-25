import { useEffect, useRef, useState, type TouchEvent } from 'react';
import {
  ChevronDown,
  ChevronUp,
  FolderPlus,
  Gauge,
  Heart,
  ListMusic,
  Loader2,
  Mic2,
  MoreVertical,
  Music2,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Share2,
  Shuffle,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Video,
} from 'lucide-react';
import type { AudioQuality, LyricLine, RepeatMode, Track, VideoResult } from '../types/music';
import { extractPrimaryArtistName } from '../utils/artistProfile';
import { searchVideos } from '../utils/musicApi';
import { formatTime, QUALITY_LABELS, resolveActiveLyricPair } from '../utils/playerEngine';
import { useThemePrefs } from '../utils/themePrefs';
import { formatTrackArtist, formatTrackTitle } from '../utils/trackMetadata';
import { CoverImage } from './CoverImage';
import { DownloadButton } from './DownloadButton';
import { LiveWallpaper } from './LiveWallpaper';
import { SuggestedMusic } from './SuggestedMusic';

interface ExpandedPlayerProps {
  open: boolean;
  track: Track | null;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  shuffle: boolean;
  repeatMode: RepeatMode;
  isLiked: boolean;
  isDownloaded: boolean;
  isDownloading: boolean;
  quality: AudioQuality;
  playbackRate?: number;
  queueCount?: number;
  lyrics: LyricLine[];
  lyricsSynced: boolean;
  onClose: () => void;
  onTogglePlay: () => void;
  onPrev: () => void;
  onNext: () => void;
  onToggleShuffle: () => void;
  onCycleRepeat: () => void;
  onToggleLike: () => void;
  onToggleDownload: () => void;
  onSeek: (seconds: number) => void;
  onOpenQueue: () => void;
  onOpenVideo: () => void;
  onShare: () => void;
  onCycleQuality: () => void;
  onCyclePlaybackSpeed?: () => void;
  onSaveQueueAsPlaylist?: () => void;
  suggestionCandidates: Track[];
  onPlaySuggested: (track: Track) => void;
  onEnqueueSuggested: (track: Track) => void;
  onAddSuggestedToPlaylist: (track: Track) => void;
  onOpenArtistName?: (artistName: string) => void;
}

export function ExpandedPlayer({
  open,
  track,
  isPlaying,
  currentTime,
  duration,
  shuffle,
  repeatMode,
  isLiked,
  isDownloaded,
  isDownloading,
  quality,
  playbackRate = 1,
  queueCount = 0,
  lyrics,
  lyricsSynced,
  onClose,
  onTogglePlay,
  onPrev,
  onNext,
  onToggleShuffle,
  onCycleRepeat,
  onToggleLike,
  onToggleDownload,
  onSeek,
  onOpenQueue,
  onOpenVideo,
  onShare,
  onCycleQuality,
  onCyclePlaybackSpeed,
  onSaveQueueAsPlaylist,
  suggestionCandidates,
  onPlaySuggested,
  onEnqueueSuggested,
  onAddSuggestedToPlaylist,
  onOpenArtistName,
}: ExpandedPlayerProps) {
  const lyricListRef = useRef<HTMLDivElement | null>(null);
  const focusLyricListRef = useRef<HTMLDivElement | null>(null);
  const deskLyricListRef = useRef<HTMLDivElement | null>(null);
  const activeLyricRef = useRef<HTMLButtonElement | null>(null);
  const focusActiveLyricRef = useRef<HTMLButtonElement | null>(null);
  const deskActiveLyricRef = useRef<HTMLButtonElement | null>(null);
  const headerTouchRef = useRef<{ x: number; y: number } | null>(null);
  const coverTouchRef = useRef<{ x: number; y: number } | null>(null);
  const [dismissY, setDismissY] = useState(0);
  const [coverDragX, setCoverDragX] = useState(0);
  const [draggingDismiss, setDraggingDismiss] = useState(false);
  const [draggingCover, setDraggingCover] = useState(false);
  const [lyricsExpandedMobile, setLyricsExpandedMobile] = useState(false);
  const [stageTab, setStageTab] = useState<'song' | 'lyrics' | 'video'>('song');
  const [inlineVideos, setInlineVideos] = useState<VideoResult[]>([]);
  const [selectedInlineVideoId, setSelectedInlineVideoId] = useState<string | null>(null);
  const [inlineVideoLoading, setInlineVideoLoading] = useState(false);
  const [inlineVideoError, setInlineVideoError] = useState('');
  const { liveWallpaper, wallpaperStyle } = useThemePrefs();
  const [bgMode, setBgMode] = useState<'art' | 'wallpaper'>(() =>
    liveWallpaper && wallpaperStyle !== 'off' ? 'wallpaper' : 'art'
  );
  const wallpaperEnabled = liveWallpaper && wallpaperStyle !== 'off';
  const showWallpaper = bgMode === 'wallpaper' && wallpaperEnabled;

  const safeDuration = duration > 0 ? duration : track?.duration || 200;
  const progressPct = Math.min(100, Math.max(0, (currentTime / safeDuration) * 100));
  const { activeIndex, current: activeLine, next: nextLine } = resolveActiveLyricPair(
    lyrics,
    currentTime,
    safeDuration
  );

  useEffect(() => {
    if (!open) {
      setDismissY(0);
      setCoverDragX(0);
      setDraggingDismiss(false);
      setDraggingCover(false);
      setLyricsExpandedMobile(false);
      setStageTab('song');
      return;
    }
    if (activeIndex < 0) return;
    if (activeLyricRef.current && lyricListRef.current) {
      activeLyricRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    if (stageTab === 'lyrics' && focusActiveLyricRef.current && focusLyricListRef.current) {
      focusActiveLyricRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    if (stageTab !== 'video' && deskActiveLyricRef.current && deskLyricListRef.current) {
      deskActiveLyricRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [open, activeIndex, track?.id, lyricsExpandedMobile, stageTab]);

  useEffect(() => {
    if (!open || stageTab !== 'video' || !track) return;
    let cancelled = false;
    setInlineVideoError('');
    if (track.youtubeId) {
      setSelectedInlineVideoId(track.youtubeId);
    } else {
      setSelectedInlineVideoId(null);
    }
    const cleanTitle = formatTrackTitle(track.name, track.artist, track.albumName);
    const cleanArtist = formatTrackArtist(track.artist);
    const query = `${cleanTitle} ${cleanArtist} official music video`.trim();
    setInlineVideoLoading(true);
    searchVideos(query)
      .then((found) => {
        if (cancelled) return;
        setInlineVideos(found);
        setSelectedInlineVideoId((prev) => prev || found[0]?.id || track.youtubeId || null);
      })
      .catch((err) => {
        if (cancelled) return;
        setInlineVideoError(err instanceof Error ? err.message : 'Could not load music video.');
      })
      .finally(() => {
        if (!cancelled) setInlineVideoLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, stageTab, track?.id, track?.youtubeId]);

  if (!open || !track) return null;

  const handleHeaderTouchStart = (e: TouchEvent<HTMLDivElement>) => {
    const touch = e.touches[0];
    if (!touch) return;
    headerTouchRef.current = { x: touch.clientX, y: touch.clientY };
  };

  const handleHeaderTouchMove = (e: TouchEvent<HTMLDivElement>) => {
    const start = headerTouchRef.current;
    const touch = e.touches[0];
    if (!start || !touch) return;
    const dy = touch.clientY - start.y;
    const dx = touch.clientX - start.x;
    if (dy > 0 && dy > Math.abs(dx)) {
      setDraggingDismiss(true);
      setDismissY(Math.min(200, dy));
    }
  };

  const handleHeaderTouchEnd = (e: TouchEvent<HTMLDivElement>) => {
    const start = headerTouchRef.current;
    headerTouchRef.current = null;
    setDraggingDismiss(false);
    const touch = e.changedTouches[0];
    if (!start || !touch) {
      setDismissY(0);
      return;
    }
    const dy = touch.clientY - start.y;
    if (dy >= 72) {
      setDismissY(0);
      onClose();
      return;
    }
    setDismissY(0);
  };

  const handleCoverTouchStart = (e: TouchEvent<HTMLDivElement>) => {
    const touch = e.touches[0];
    if (!touch) return;
    coverTouchRef.current = { x: touch.clientX, y: touch.clientY };
  };

  const handleCoverTouchMove = (e: TouchEvent<HTMLDivElement>) => {
    const start = coverTouchRef.current;
    const touch = e.touches[0];
    if (!start || !touch) return;
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    if (Math.abs(dx) > Math.abs(dy)) {
      setDraggingCover(true);
      setCoverDragX(Math.max(-100, Math.min(100, dx * 0.75)));
    }
  };

  const handleCoverTouchEnd = (e: TouchEvent<HTMLDivElement>) => {
    const start = coverTouchRef.current;
    coverTouchRef.current = null;
    setDraggingCover(false);
    const touch = e.changedTouches[0];
    if (!start || !touch) {
      setCoverDragX(0);
      return;
    }
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    setCoverDragX(0);
    if (Math.abs(dx) >= 58 && Math.abs(dx) > Math.abs(dy) * 1.15) {
      if (dx < 0) onNext();
      else onPrev();
    }
  };

  const previewLineText =
    activeLine ||
    lyrics[0]?.text ||
    'Lyrics unavailable for this recording.';
  const previewNextText = nextLine || lyrics[1]?.text || '';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Expanded Now Playing player"
      className={`expanded-player-shell fixed inset-0 z-50 flex h-dvh flex-col overflow-y-auto bg-[#05030a] text-white ${
        draggingDismiss ? '' : 'transition-transform duration-200 ease-out'
      }`}
      style={
        dismissY > 0
          ? {
              transform: `translate3d(0, ${dismissY}px, 0)`,
              opacity: Math.max(0.55, 1 - dismissY / 360),
            }
          : undefined
      }
    >
      {/* Full-bleed cinematic artwork + LiveWallpaper backdrop fading cleanly to pure black */}
      <div
        className="pointer-events-none fixed inset-0 overflow-hidden"
        aria-hidden="true"
        style={
          coverDragX !== 0
            ? { transform: `translate3d(${coverDragX * 0.35}px, 0, 0)` }
            : undefined
        }
      >
        <CoverImage
          src={track.image}
          alt=""
          className={`h-[64dvh] w-full scale-105 object-cover object-center transition-opacity duration-500 lg:h-full lg:blur-2xl ${
            showWallpaper ? 'opacity-20 lg:opacity-15' : 'opacity-85 lg:opacity-30'
          }`}
        />
        {showWallpaper && (
          <div className="absolute inset-0">
            <LiveWallpaper
              surface="hero"
              className="h-[68dvh] w-full sm:ml-auto sm:w-[60%] lg:h-full lg:w-full"
              objectPositionClassName="object-[50%_58%]"
            />
          </div>
        )}
        {/* Cinematic fade to pure surface shell halfway down on mobile */}
        <div
          className={`absolute -inset-px ${
            showWallpaper
              ? 'bg-gradient-to-b from-[var(--bg-shell)]/35 via-[#05030a]/45 via-48% to-[var(--bg-shell)] to-68% lg:from-[#080512]/55 lg:via-[var(--bg-shell)]/70 lg:to-[var(--bg-shell)]'
              : 'bg-gradient-to-b from-[var(--bg-shell)]/45 via-[#05030a]/60 via-45% to-[var(--bg-shell)] to-62% lg:from-[#120926]/70 lg:via-[#080512]/88 lg:to-[var(--bg-shell)]'
          }`}
        />
        <div className="absolute inset-x-0 top-0 h-[40dvh] bg-[radial-gradient(ellipse_at_50%_15%,rgba(139,92,246,0.2),transparent_65%)]" />
      </div>

      {/* Minimal Top Bar with Mobile Swipe-Down Gesture */}
      <div
        className="relative z-10 touch-pan-x"
        onTouchStart={handleHeaderTouchStart}
        onTouchMove={handleHeaderTouchMove}
        onTouchEnd={handleHeaderTouchEnd}
        onTouchCancel={() => {
          headerTouchRef.current = null;
          setDraggingDismiss(false);
          setDismissY(0);
        }}
      >
        <div className="flex justify-center pt-2.5 pb-0.5 lg:hidden" aria-hidden="true">
          <span className="h-1 w-10 rounded-full bg-white/30" />
        </div>
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-2 px-4 pt-1.5 pb-2.5 sm:px-8 sm:py-4">
          <button
            type="button"
            onClick={onClose}
            aria-label="Collapse full player"
            className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-black/40 text-white backdrop-blur-sm transition hover:bg-black/65"
          >
            <ChevronDown className="h-6 w-6" />
          </button>

          <div className="min-w-0 flex-1 text-center">
            <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-zinc-200/85 drop-shadow">
              Now Playing
            </div>
            <div className="truncate text-xs font-semibold text-white drop-shadow">
              {track.albumName ? formatTrackTitle(track.albumName, track.artist) : formatTrackTitle(track.name, track.artist, track.albumName)}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {wallpaperEnabled && (
              <button
                type="button"
                onClick={() => setBgMode((m) => (m === 'wallpaper' ? 'art' : 'wallpaper'))}
                aria-label={showWallpaper ? 'Switch to cover art backdrop' : 'Switch to live wallpaper backdrop'}
                className={`rounded-full border px-2.5 py-1 text-[10px] font-bold backdrop-blur-md transition ${
                  showWallpaper
                    ? 'border-violet-300/40 bg-[#8B5CF6]/35 text-white'
                    : 'border-white/15 bg-black/40 text-zinc-200 hover:bg-white/15'
                }`}
              >
                {showWallpaper ? 'Live' : 'Art'}
              </button>
            )}
            <button
              type="button"
              onClick={onShare}
              aria-label="Share track"
              className="grid h-10 w-10 place-items-center rounded-full bg-black/40 text-white backdrop-blur-sm transition hover:bg-black/65"
            >
              <MoreVertical className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Seamless Song · Lyrics · Video Switcher */}
        <div className="mx-auto mb-2 flex w-fit items-center gap-1 rounded-full border border-white/10 bg-black/50 p-1 backdrop-blur-md" role="tablist" aria-label="Expanded player mode">
          {(
            [
              { id: 'song', label: 'Song', Icon: Music2 },
              { id: 'lyrics', label: 'Lyrics', Icon: Mic2 },
              { id: 'video', label: 'Video', Icon: Video },
            ] as const
          ).map(({ id, label, Icon }) => {
            const active = stageTab === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setStageTab(id)}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold transition-all ${
                  active
                    ? 'musickk-glow-btn'
                    : 'text-zinc-300 hover:bg-white/[0.08] hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Content */}
      <div className="relative z-10 mx-auto flex w-full max-w-6xl flex-1 flex-col justify-end gap-5 px-5 pb-4 lg:grid lg:grid-cols-[minmax(320px,430px)_1fr] lg:items-center lg:justify-center lg:gap-10 lg:px-10 lg:pb-8">
        {stageTab === 'song' && (
          /* Mobile swipe zone over the full-bleed artwork upper area */
          <div
            onTouchStart={handleCoverTouchStart}
            onTouchMove={handleCoverTouchMove}
            onTouchEnd={handleCoverTouchEnd}
            onTouchCancel={() => {
              coverTouchRef.current = null;
              setDraggingCover(false);
              setCoverDragX(0);
            }}
            className="min-h-[20dvh] flex-1 touch-pan-y lg:hidden"
            aria-label="Swipe left or right to change track"
          />
        )}

        {stageTab === 'lyrics' && (
          <div
            ref={focusLyricListRef}
            className="flex min-h-[34dvh] max-h-[46dvh] flex-1 flex-col gap-2 overflow-y-auto rounded-3xl border border-violet-300/15 bg-[#120c22]/85 p-5 backdrop-blur-xl lg:hidden"
          >
            {lyrics.length === 0 ? (
              <div className="m-auto text-center text-sm text-zinc-400">
                Lyrics unavailable for this recording.
              </div>
            ) : (
              lyrics.map((line, idx) => {
                const isActive = idx === activeIndex;
                return (
                  <button
                    key={`mob-focus-${idx}-${line.time}`}
                    ref={isActive ? focusActiveLyricRef : null}
                    type="button"
                    onClick={() => onSeek(line.time)}
                    className={`block w-full rounded-lg px-2 py-1.5 text-left text-lg font-bold leading-snug transition-colors ${
                      isActive
                        ? 'text-[#A78BFA]'
                        : idx < activeIndex
                          ? 'text-zinc-500'
                          : 'text-zinc-300'
                    }`}
                  >
                    {line.text}
                  </button>
                );
              })
            )}
          </div>
        )}

        {stageTab === 'video' && (
          <div className="overflow-hidden rounded-2xl border border-violet-300/20 bg-black shadow-2xl lg:hidden">
            {selectedInlineVideoId ? (
              <div className="aspect-video w-full bg-black">
                <iframe
                  key={selectedInlineVideoId}
                  title={`Music video for ${track.name}`}
                  src={`https://www.youtube-nocookie.com/embed/${selectedInlineVideoId}?autoplay=0&playsinline=1&rel=0`}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                  referrerPolicy="strict-origin-when-cross-origin"
                  allowFullScreen
                  className="h-full w-full border-0"
                />
              </div>
            ) : (
              <div className="grid aspect-video w-full place-items-center px-4 text-center text-xs text-zinc-400">
                {inlineVideoLoading ? (
                  <span className="inline-flex items-center gap-2">
                    <Loader2 className="h-4 w-4 animate-spin text-[#A78BFA]" />
                    Finding official video…
                  </span>
                ) : (
                  inlineVideoError || 'No music video found for this track.'
                )}
              </div>
            )}
            <div className="flex items-center justify-between gap-2 bg-[#120c22] px-3 py-2">
              <div className="flex min-w-0 gap-1.5 overflow-x-auto [scrollbar-width:none]">
                {inlineVideos.slice(0, 3).map((vid, idx) => (
                  <button
                    key={vid.id}
                    type="button"
                    onClick={() => setSelectedInlineVideoId(vid.id)}
                    className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-bold transition ${
                      selectedInlineVideoId === vid.id
                        ? 'bg-[#8B5CF6] text-white'
                        : 'bg-white/10 text-zinc-300 hover:bg-white/20'
                    }`}
                  >
                    Video {idx + 1}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={onOpenVideo}
                className="shrink-0 text-[11px] font-bold text-[#DDD6FE] hover:underline"
              >
                Full Search
              </button>
            </div>
          </div>
        )}

        {/* Left Column (Desktop) / Bottom Cinematic Stack (Mobile) */}
        <div className="mx-auto flex w-full max-w-[430px] flex-col">
          {/* Desktop Square Cover Art */}
          <div
            onTouchStart={handleCoverTouchStart}
            onTouchMove={handleCoverTouchMove}
            onTouchEnd={handleCoverTouchEnd}
            onTouchCancel={() => {
              coverTouchRef.current = null;
              setDraggingCover(false);
              setCoverDragX(0);
            }}
            className={`mx-auto mb-6 hidden w-full max-w-[390px] overflow-hidden rounded-2xl bg-black shadow-[0_24px_70px_rgba(0,0,0,0.65)] ring-1 ring-white/10 lg:block ${
              draggingCover ? '' : 'transition-transform duration-200 ease-out'
            }`}
            style={
              coverDragX !== 0
                ? { transform: `translate3d(${coverDragX}px, 0, 0) rotate(${coverDragX * 0.03}deg)` }
                : undefined
            }
          >
            <CoverImage
              src={track.image}
              alt={track.name}
              className="aspect-square w-full object-cover"
            />
          </div>

          {/* Track Title + Artist + Heart */}
          <div className="flex items-center justify-between gap-4">
            <div className="min-w-0 flex-1">
              <h2
                className="truncate text-2xl font-extrabold tracking-tight text-white drop-shadow sm:text-3xl"
                title={track.name}
              >
                {formatTrackTitle(track.name, track.artist, track.albumName)}
              </h2>
              {onOpenArtistName ? (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenArtistName(extractPrimaryArtistName(track.artist));
                  }}
                  className="mt-0.5 block max-w-full truncate text-left text-sm font-medium text-zinc-300 hover:text-white hover:underline"
                >
                  {formatTrackArtist(track.artist)}
                </button>
              ) : (
                <p className="mt-0.5 truncate text-sm font-medium text-zinc-300">
                  {formatTrackArtist(track.artist)}
                </p>
              )}
              {track.sourceProvider === 'Jamendo' && track.sourcePageUrl && (
                <div className="mt-1 flex flex-wrap gap-x-3 text-[10px]">
                  <a
                    href={track.sourcePageUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-[#DDD6FE] underline underline-offset-2"
                  >
                    Jamendo track
                  </a>
                  {track.sourceLicense && (
                    <a
                      href={track.sourceLicense}
                      target="_blank"
                      rel="noreferrer"
                      className="text-zinc-500 underline underline-offset-2"
                    >
                      CC licence
                    </a>
                  )}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={onToggleLike}
              aria-label={isLiked ? 'Remove from Liked Songs' : 'Save to Liked Songs'}
              aria-pressed={isLiked}
              className={`grid h-11 w-11 shrink-0 place-items-center rounded-full transition-transform active:scale-90 ${
                isLiked
                  ? 'text-[#A78BFA] drop-shadow-[0_0_12px_rgba(139,92,246,0.55)]'
                  : 'text-zinc-300 hover:text-white'
              }`}
            >
              <Heart className={`h-6 w-6 ${isLiked ? 'fill-current' : ''}`} />
            </button>
          </div>

          {/* Crisp Violet Progress Scrubber */}
          <div className="mt-5">
            <div className="group/bar relative flex w-full items-center">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute left-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-gradient-to-r from-[#8B5CF6] to-[#DDD6FE]"
                style={{ width: `${progressPct}%` }}
              />
              <label htmlFor="expanded-seek-bar" className="sr-only">
                Full player progress
              </label>
              <input
                id="expanded-seek-bar"
                type="range"
                min={0}
                max={1000}
                value={Math.round((progressPct / 100) * 1000)}
                onChange={(e) => onSeek((Number(e.target.value) / 1000) * safeDuration)}
                className="sp-range relative z-10 w-full [&::-webkit-slider-thumb]:opacity-100"
              />
            </div>
            <div className="mt-1.5 flex justify-between font-mono-num text-[11px] font-medium text-zinc-400">
              <span>{formatTime(currentTime)}</span>
              <span>{formatTime(safeDuration)}</span>
            </div>
          </div>

          {/* 5-Button Transport with Glowing Purple Play Circle */}
          <div className="mt-3 flex items-center justify-between px-1 sm:mt-4">
            <button
              type="button"
              onClick={onToggleShuffle}
              aria-label={shuffle ? 'Disable shuffle' : 'Enable shuffle'}
              aria-pressed={shuffle}
              className={`p-2 transition-colors ${
                shuffle ? 'text-[#A78BFA]' : 'text-zinc-400 hover:text-white'
              }`}
            >
              <Shuffle className="h-5 w-5" />
            </button>

            <button
              type="button"
              onClick={onPrev}
              aria-label="Previous track"
              className="p-2 text-white transition-transform active:scale-90"
            >
              <SkipBack className="h-7 w-7 fill-current" />
            </button>

            <button
              type="button"
              onClick={onTogglePlay}
              aria-label={isPlaying ? 'Pause' : 'Play'}
              className="musickk-glow-btn grid h-16 w-16 place-items-center rounded-full active:scale-95"
            >
              {isPlaying ? (
                <Pause className="h-7 w-7 fill-current" />
              ) : (
                <Play className="h-7 w-7 fill-current pl-0.5" />
              )}
            </button>

            <button
              type="button"
              onClick={onNext}
              aria-label="Next track"
              className="p-2 text-white transition-transform active:scale-90"
            >
              <SkipForward className="h-7 w-7 fill-current" />
            </button>

            <button
              type="button"
              onClick={onCycleRepeat}
              aria-label={
                repeatMode === 0
                  ? 'Enable repeat all'
                  : repeatMode === 1
                    ? 'Enable repeat one'
                    : 'Disable repeat'
              }
              aria-pressed={repeatMode > 0}
              className={`p-2 transition-colors ${
                repeatMode > 0 ? 'text-[#A78BFA]' : 'text-zinc-400 hover:text-white'
              }`}
            >
              {repeatMode === 2 ? <Repeat1 className="h-5 w-5" /> : <Repeat className="h-5 w-5" />}
            </button>
          </div>

          {/* Mobile Collapsible Lyrics Card (shown in Song tab) */}
          {stageTab === 'song' && (
          <div className="mt-5 overflow-hidden rounded-2xl border border-violet-300/15 bg-[#120c22]/85 backdrop-blur-xl lg:hidden">
            <button
              type="button"
              onClick={() => setLyricsExpandedMobile((v) => !v)}
              className="flex w-full items-center justify-between px-4 py-3 text-left"
              aria-expanded={lyricsExpandedMobile}
            >
              <span className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#DDD6FE]">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <path
                    d="M4 16V8M9 19V5M14 15V9M19 18V6"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                  />
                </svg>
                {lyricsSynced ? 'Lyrics' : 'Lyrics'}
              </span>
              {lyricsExpandedMobile ? (
                <ChevronDown className="h-4 w-4 text-zinc-400" />
              ) : (
                <ChevronUp className="h-4 w-4 text-zinc-400" />
              )}
            </button>

            {!lyricsExpandedMobile ? (
              <button
                type="button"
                onClick={() => setLyricsExpandedMobile(true)}
                className="w-full px-4 pb-4 text-center"
              >
                <p className="text-sm font-bold leading-relaxed text-white">{previewLineText}</p>
                {previewNextText && (
                  <p className="mt-0.5 truncate text-xs text-zinc-400">{previewNextText}</p>
                )}
              </button>
            ) : (
              <div
                ref={lyricListRef}
                className="max-h-[42dvh] space-y-2.5 overflow-y-auto px-4 pb-4"
              >
                {lyrics.length === 0 ? (
                  <p className="py-4 text-center text-sm text-zinc-400">
                    Lyrics unavailable for this recording.
                  </p>
                ) : (
                  lyrics.map((line, idx) => {
                    const isActive = idx === activeIndex;
                    return (
                      <button
                        key={`${idx}-${line.time}`}
                        ref={isActive ? activeLyricRef : null}
                        type="button"
                        onClick={() => onSeek(line.time)}
                        className={`block w-full rounded-lg px-2 py-1 text-left text-base font-bold leading-snug transition-colors ${
                          isActive
                            ? 'text-[#A78BFA]'
                            : idx < activeIndex
                              ? 'text-zinc-500'
                              : 'text-zinc-300'
                        }`}
                      >
                        {line.text}
                      </button>
                    );
                  })
                )}
              </div>
            )}
          </div>
          )}

          {/* Clean Bottom Dock Icons matching Screen 4 */}
          <div className="mt-4 flex items-center justify-around border-t border-white/[0.06] pt-3 text-zinc-300">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenQueue();
              }}
              aria-label="Open queue"
              className="grid h-10 w-10 place-items-center rounded-full hover:bg-white/[0.08] hover:text-white"
            >
              <ListMusic className="h-5 w-5" />
            </button>

            {onSaveQueueAsPlaylist && queueCount > 0 && (
              <button
                type="button"
                onClick={onSaveQueueAsPlaylist}
                aria-label="Save queue as playlist"
                title="Save queue as playlist"
                className="grid h-10 w-10 place-items-center rounded-full hover:bg-white/[0.08] hover:text-white"
              >
                <FolderPlus className="h-5 w-5" />
              </button>
            )}

            <DownloadButton
              trackName={track.name}
              downloaded={isDownloaded}
              downloading={isDownloading}
              onClick={onToggleDownload}
              disabled={track.offlineAvailable === false}
              disabledReason="This provider supports online listening only"
              size="sm"
            />

            {onCyclePlaybackSpeed && (
              <button
                type="button"
                onClick={onCyclePlaybackSpeed}
                aria-label={`Playback speed: ${playbackRate}x`}
                title={`Speed: ${playbackRate}x`}
                className={`inline-flex h-10 items-center gap-1 rounded-full px-2.5 text-xs font-bold hover:bg-white/[0.08] hover:text-white ${
                  playbackRate !== 1 ? 'text-[#A78BFA]' : ''
                }`}
              >
                <Gauge className="h-4 w-4 text-[#A78BFA]" />
                <span className="font-mono-num text-[10px]">{playbackRate}x</span>
              </button>
            )}

            <button
              type="button"
              onClick={onCycleQuality}
              aria-label={`Audio quality: ${QUALITY_LABELS[quality]}`}
              title={`Quality: ${QUALITY_LABELS[quality]}`}
              className="inline-flex h-10 items-center gap-1 rounded-full px-2.5 text-xs font-bold hover:bg-white/[0.08] hover:text-white"
            >
              <SlidersHorizontal className="h-4 w-4 text-[#A78BFA]" />
              <span className="font-mono-num text-[10px]">{QUALITY_LABELS[quality]}</span>
            </button>

            <button
              type="button"
              onClick={() => setStageTab((prev) => (prev === 'video' ? 'song' : 'video'))}
              aria-label="Toggle music video stage"
              className={`grid h-10 w-10 place-items-center rounded-full hover:bg-white/[0.08] hover:text-white ${
                stageTab === 'video' ? 'text-[#A78BFA]' : ''
              }`}
            >
              <Video className="h-5 w-5" />
            </button>

            <button
              type="button"
              onClick={onShare}
              aria-label="Share track"
              className="hidden h-10 w-10 place-items-center rounded-full hover:bg-white/[0.08] hover:text-white sm:grid"
            >
              <Share2 className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Desktop Right Panel: Synced Lyrics or Embedded Music Video */}
        <div className="hidden min-h-[380px] max-h-[580px] min-w-0 flex-col rounded-3xl border border-violet-300/15 bg-[#120c22]/80 p-7 backdrop-blur-xl lg:flex">
          {stageTab === 'video' ? (
            <>
              <div className="mb-4 flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold uppercase tracking-wider text-[#A78BFA]">
                  Music Video Stage
                </span>
                <button
                  type="button"
                  onClick={onOpenVideo}
                  className="rounded-full bg-white/10 px-3 py-1 text-xs font-bold text-white hover:bg-white/20"
                >
                  Search All Videos
                </button>
              </div>
              <div className="overflow-hidden rounded-2xl border border-white/10 bg-black shadow-2xl">
                {selectedInlineVideoId ? (
                  <div className="aspect-video w-full bg-black">
                    <iframe
                      key={`desk-${selectedInlineVideoId}`}
                      title={`Music video for ${track.name}`}
                      src={`https://www.youtube-nocookie.com/embed/${selectedInlineVideoId}?autoplay=0&playsinline=1&rel=0`}
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                      referrerPolicy="strict-origin-when-cross-origin"
                      allowFullScreen
                      className="h-full w-full border-0"
                    />
                  </div>
                ) : (
                  <div className="grid aspect-video w-full place-items-center px-6 text-center text-sm text-zinc-400">
                    {inlineVideoLoading ? (
                      <span className="inline-flex items-center gap-2">
                        <Loader2 className="h-4 w-4 animate-spin text-[#A78BFA]" />
                        Finding official music video…
                      </span>
                    ) : (
                      inlineVideoError || 'No matching video found yet.'
                    )}
                  </div>
                )}
              </div>
              {inlineVideos.length > 0 && (
                <div className="mt-4 flex flex-wrap gap-2">
                  {inlineVideos.slice(0, 4).map((vid) => (
                    <button
                      key={`desk-vid-${vid.id}`}
                      type="button"
                      onClick={() => setSelectedInlineVideoId(vid.id)}
                      className={`max-w-[200px] truncate rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                        selectedInlineVideoId === vid.id
                          ? 'musickk-glow-btn'
                          : 'bg-white/10 text-zinc-300 hover:bg-white/20 hover:text-white'
                      }`}
                      title={vid.title}
                    >
                      {vid.title}
                    </button>
                  ))}
                </div>
              )}
            </>
          ) : (
            <>
              <div className="mb-4 flex items-center justify-between">
                <span className="text-xs font-extrabold uppercase tracking-wider text-[#A78BFA]">
                  {lyricsSynced ? 'Time-Synced Lyrics' : 'Lyrics'}
                </span>
                <span className="text-xs text-zinc-400">{track.language || 'Vocal'}</span>
              </div>

              {lyrics.length === 0 ? (
                <div className="flex flex-1 items-center justify-center text-sm text-zinc-400">
                  Lyrics unavailable for this recording.
                </div>
              ) : (
                <div ref={deskLyricListRef} className="min-h-0 flex-1 space-y-2.5 overflow-y-auto pr-2">
                  {lyrics.map((line, idx) => {
                    const isActive = idx === activeIndex;
                    return (
                      <button
                        key={`desk-${idx}-${line.time}`}
                        ref={isActive ? deskActiveLyricRef : null}
                        type="button"
                        onClick={() => onSeek(line.time)}
                        className={`block w-full rounded-xl px-3 py-1.5 text-left text-xl font-bold leading-snug transition-all duration-200 hover:bg-white/[0.05] ${
                          isActive
                            ? 'bg-[#8B5CF6]/15 text-[#DDD6FE] ring-1 ring-violet-400/25'
                            : idx < activeIndex
                              ? 'text-zinc-500 hover:text-zinc-300'
                              : 'text-zinc-300 hover:text-white'
                        }`}
                      >
                        {line.text}
                      </button>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Desktop / Scroll-down Suggested Music */}
      <div className="relative z-10 mx-auto hidden w-full max-w-6xl px-5 pb-10 sm:px-8 lg:block lg:px-10">
        <SuggestedMusic
          title="Made for this sound"
          description="Picked from the mood, language and sound of this track."
          sourceTracks={[track]}
          candidates={suggestionCandidates}
          onPlay={onPlaySuggested}
          onEnqueue={onEnqueueSuggested}
          onAddToPlaylist={onAddSuggestedToPlaylist}
        />
      </div>
    </div>
  );
}
