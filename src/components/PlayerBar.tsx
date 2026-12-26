import {
  Check,
  Heart,
  ListMusic,
  Maximize2,
  Mic2,
  PanelRight,
  Pause,
  Play,
  Plus,
  Repeat,
  Repeat1,
  Share2,
  Shuffle,
  SkipBack,
  SkipForward,
  Video,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useRef, useState, type TouchEvent } from 'react';
import type { AudioQuality, RepeatMode, RightPanelMode, Track } from '../types/music';
import { extractPrimaryArtistName } from '../utils/artistProfile';
import { shouldShowMobileMiniPlayer } from '../utils/navigation';
import { formatTime, QUALITY_LABELS } from '../utils/playerEngine';
import { formatTrackArtist, formatTrackTitle } from '../utils/trackMetadata';
import { CoverImage } from './CoverImage';
import { DownloadButton } from './DownloadButton';

interface PlayerBarProps {
  currentTrack: Track | null;
  queueLength?: number;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  shuffle: boolean;
  repeatMode: RepeatMode;
  isLiked: boolean;
  isDownloaded: boolean;
  isDownloading: boolean;
  volume: number;
  quality: AudioQuality;
  playbackRate?: number;
  lyricsOpen: boolean;
  rightPanelMode: RightPanelMode;
  onTogglePlay: () => void;
  onPrev: () => void;
  onNext: () => void;
  onToggleShuffle: () => void;
  onCycleRepeat: () => void;
  onToggleLike: () => void;
  onShare: () => void;
  onToggleLyrics: () => void;
  onToggleRightPanel: (target: Exclude<RightPanelMode, 'closed'>) => void;
  onOpenExpanded: () => void;
  onOpenVideo: () => void;
  onSeek: (seconds: number) => void;
  onVolumeChange: (val: number) => void;
  onCycleQuality: () => void;
  onCyclePlaybackSpeed?: () => void;
  onDownload: () => void;
  onOpenArtistName?: (artistName: string) => void;
}

export function PlayerBar({
  currentTrack,
  queueLength = 0,
  isPlaying,
  currentTime,
  duration,
  shuffle,
  repeatMode,
  isLiked,
  isDownloaded,
  isDownloading,
  volume,
  quality,
  playbackRate = 1,
  lyricsOpen,
  rightPanelMode,
  onTogglePlay,
  onPrev,
  onNext,
  onToggleShuffle,
  onCycleRepeat,
  onToggleLike,
  onShare,
  onToggleLyrics,
  onToggleRightPanel,
  onOpenExpanded,
  onOpenVideo,
  onSeek,
  onVolumeChange,
  onCycleQuality,
  onCyclePlaybackSpeed,
  onDownload,
  onOpenArtistName,
}: PlayerBarProps) {
  const hasTrack = Boolean(currentTrack);
  const showMobileMini = shouldShowMobileMiniPlayer(currentTrack, queueLength);
  const displayTitle = currentTrack
    ? formatTrackTitle(currentTrack.name, currentTrack.artist, currentTrack.albumName)
    : 'Nothing playing';
  const displayArtist = currentTrack
    ? formatTrackArtist(currentTrack.artist)
    : 'Choose a song to get started';
  const safeDuration = hasTrack ? (duration > 0 ? duration : currentTrack?.duration || 200) : 0;
  const progressPct = safeDuration > 0 ? Math.min(100, Math.max(0, (currentTime / safeDuration) * 100)) : 0;

  // Mobile mini-player swipe gestures: left/right to skip track, up to expand.
  const touchStartRef = useRef<{ x: number; y: number; active: boolean } | null>(null);
  const didSwipeRef = useRef(false);
  const [dragOffset, setDragOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [hoverSeek, setHoverSeek] = useState<{ pct: number; time: number } | null>(null);

  const handleMiniTouchStart = (e: TouchEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null;
    if (target?.closest('input[type="range"]')) return;
    const touch = e.touches[0];
    if (!touch) return;
    touchStartRef.current = { x: touch.clientX, y: touch.clientY, active: true };
    didSwipeRef.current = false;
  };

  const handleMiniTouchMove = (e: TouchEvent<HTMLDivElement>) => {
    const start = touchStartRef.current;
    const touch = e.touches[0];
    if (!start?.active || !touch) return;
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    if (Math.abs(dx) > 10 || dy < -12) {
      setIsDragging(true);
    }
    if (Math.abs(dx) > Math.abs(dy)) {
      const clampedX = Math.max(-88, Math.min(88, dx * 0.72));
      setDragOffset({ x: clampedX, y: 0 });
      if (Math.abs(dx) > 16) didSwipeRef.current = true;
    } else if (dy < 0) {
      const clampedY = Math.max(-28, dy * 0.35);
      setDragOffset({ x: 0, y: clampedY });
      if (dy < -18) didSwipeRef.current = true;
    }
  };

  const handleMiniTouchEnd = (e: TouchEvent<HTMLDivElement>) => {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    setIsDragging(false);
    setDragOffset({ x: 0, y: 0 });
    if (!start?.active) return;
    const touch = e.changedTouches[0];
    if (!touch) return;
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    if (hasTrack && Math.abs(dx) >= 56 && Math.abs(dx) > Math.abs(dy) * 1.15) {
      didSwipeRef.current = true;
      if (dx < 0) onNext();
      else onPrev();
      return;
    }
    if (dy <= -48 && Math.abs(dy) > Math.abs(dx) * 1.2) {
      didSwipeRef.current = true;
      onOpenExpanded();
    }
  };

  const showPrevCue = dragOffset.x > 18;
  const showNextCue = dragOffset.x < -18;

  return (
    <footer
      aria-label="MusicKK playback bar"
      className={`harmonia-player-shell relative z-30 shrink-0 bg-[var(--bg-shell)] ${
        showMobileMini
          ? 'block border-t border-violet-300/12'
          : 'hidden md:block md:border-t md:border-violet-300/12'
      }`}
    >
      {/* Subtle reactive violet glow hairline when audio is actively playing */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-x-0 -top-px hidden h-px bg-gradient-to-r from-transparent via-[#A78BFA]/70 to-transparent transition-opacity duration-500 md:block ${
          isPlaying ? 'opacity-100' : 'opacity-0'
        }`}
      />
      {/* Mobile Floating Mini-Player Pill — hidden when nothing is loaded so feeds get full height */}
      {showMobileMini && (
      <div
        className="relative isolate mx-2 my-1.5 overflow-hidden rounded-2xl border border-violet-300/18 bg-[#120d22] shadow-[0_8px_28px_rgba(0,0,0,0.65)] md:hidden"
        onTouchStart={handleMiniTouchStart}
        onTouchMove={handleMiniTouchMove}
        onTouchEnd={handleMiniTouchEnd}
        onTouchCancel={() => {
          touchStartRef.current = null;
          setIsDragging(false);
          setDragOffset({ x: 0, y: 0 });
        }}
      >
        {/* Subtle skip cues visible while swiping */}
        {showPrevCue && (
          <div className="pointer-events-none absolute inset-y-0 left-3 flex items-center gap-1 text-[11px] font-bold text-[#DDD6FE]">
            <SkipBack className="h-4 w-4 fill-current" />
            <span>Prev</span>
          </div>
        )}
        {showNextCue && (
          <div className="pointer-events-none absolute inset-y-0 right-3 flex items-center gap-1 text-[11px] font-bold text-[#DDD6FE]">
            <span>Next</span>
            <SkipForward className="h-4 w-4 fill-current" />
          </div>
        )}

        <div
          className={`flex items-center gap-2.5 bg-transparent px-2.5 py-2 ${
            isDragging ? '' : 'transition-transform duration-200 ease-out'
          }`}
          style={{ transform: `translate3d(${dragOffset.x}px, ${dragOffset.y}px, 0)` }}
        >
          <button
            type="button"
            onClick={() => {
              if (didSwipeRef.current) {
                didSwipeRef.current = false;
                return;
              }
              onOpenExpanded();
            }}
            aria-label="Expand mini player"
            className="flex min-w-0 flex-1 items-center gap-2.5 text-left focus:outline-none"
          >
            <CoverImage
              src={currentTrack?.image}
              alt={displayTitle}
              className="h-10 w-10 shrink-0 rounded-lg object-cover"
            />
            <div className="min-w-0 flex-1">
              <div className="truncate text-xs font-bold text-white">{displayTitle}</div>
              <div className="truncate text-[11px] text-zinc-300">{displayArtist}</div>
            </div>
          </button>

          <DownloadButton
            trackName={currentTrack?.name || 'current track'}
            downloaded={isDownloaded}
            downloading={isDownloading}
            onClick={onDownload}
            disabled={!currentTrack || currentTrack.offlineAvailable === false || currentTrack.sourceProvider === 'Jamendo'}
            disabledReason={currentTrack ? 'This provider supports online listening only' : 'Play a song to download it'}
            size="xs"
          />

          <button
            type="button"
            onClick={onToggleLike}
            disabled={!hasTrack}
            aria-label={isLiked ? 'Remove from Liked Songs (mini player)' : 'Save to Liked Songs (mini player)'}
            aria-pressed={isLiked}
            className={`grid h-8 w-8 shrink-0 place-items-center rounded-full disabled:opacity-40 ${
              isLiked ? 'text-[#A78BFA]' : 'text-zinc-300 hover:text-white'
            }`}
          >
            {isLiked ? (
              <span className="grid h-5 w-5 place-items-center rounded-full bg-[#8B5CF6] text-white">
                <Check className="h-3 w-3 stroke-[3]" />
              </span>
            ) : (
              <Heart className="h-4 w-4" />
            )}
          </button>

          <button
            type="button"
            onClick={onTogglePlay}
            aria-label={isPlaying ? 'Pause mini player' : 'Play mini player'}
            className="grid h-8 w-8 shrink-0 place-items-center text-white"
          >
            {isPlaying ? (
              <Pause className="h-5 w-5 fill-current" />
            ) : (
              <Play className="h-5 w-5 fill-current pl-0.5" />
            )}
          </button>
        </div>

        {/* Bottom mini progress line inside mobile pill */}
        <div className="relative h-2.5 w-full touch-none bg-white/10">
          <div
            className="pointer-events-none absolute left-0 top-1/2 h-[2px] -translate-y-1/2 bg-gradient-to-r from-[#8B5CF6] to-[#DDD6FE] transition-[width] duration-150"
            style={{ width: `${progressPct}%` }}
          />
          <input
            type="range"
            min={0}
            max={1000}
            disabled={!hasTrack}
            value={Math.round((progressPct / 100) * 1000)}
            aria-label="Playback progress"
            onChange={(e) => hasTrack && onSeek((Number(e.target.value) / 1000) * safeDuration)}
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-default"
          />
        </div>
      </div>
      )}

      {/* Desktop Spotify Edge-to-Edge Now Playing Bar */}
      <div className="hidden h-[84px] grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)_minmax(0,1fr)] items-center gap-3 px-3 md:grid lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.25fr)_minmax(0,1.1fr)] lg:gap-5 lg:px-4 xl:grid-cols-[minmax(220px,1fr)_minmax(340px,1.45fr)_minmax(260px,1fr)] xl:gap-6">
        {/* Left: Cover art (opens expanded view), Title, Artist, Spotify '+' / green Check */}
        <div className="flex min-w-0 items-center gap-2.5 lg:gap-3">
          <button
            type="button"
            onClick={onOpenExpanded}
            disabled={!hasTrack}
            className="group relative h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-[#140e24] ring-1 ring-violet-300/12 focus:outline-none disabled:cursor-default lg:h-14 lg:w-14"
            aria-label="Open full-screen player"
            title={hasTrack ? 'Expand player' : 'MusicKK Player'}
          >
            {hasTrack ? (
              <>
                <CoverImage
                  src={currentTrack?.image}
                  alt={displayTitle}
                  className="h-full w-full object-cover"
                />
                <span className="absolute inset-0 grid place-items-center bg-black/50 opacity-0 transition-opacity group-hover:opacity-100">
                  <Maximize2 className="h-4 w-4 text-white" />
                </span>
              </>
            ) : (
              <span className="grid h-full w-full place-items-center bg-gradient-to-br from-[#231542] to-[#0f0a1d] text-[#A78BFA]/85">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <path d="M4 16V8M9 19V5M14 15V9M19 18V6" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
                </svg>
              </span>
            )}
          </button>

          <div className="min-w-0 flex-1">
            <button
              type="button"
              onClick={onOpenExpanded}
              disabled={!hasTrack}
              className="block max-w-full truncate text-left text-sm font-bold text-white hover:underline disabled:cursor-default disabled:hover:no-underline"
            >
              {displayTitle}
            </button>
            <div className="truncate text-xs text-zinc-400">
              {currentTrack && onOpenArtistName ? (
                <button
                  type="button"
                  onClick={() => onOpenArtistName(extractPrimaryArtistName(currentTrack.artist))}
                  className="max-w-full truncate text-left hover:text-white hover:underline"
                >
                  {displayArtist}
                </button>
              ) : (
                <span>{displayArtist}</span>
              )}
              {currentTrack?.sourceAvailability === 'preview' && !isDownloaded && (
                <span className="ml-1.5 text-[10px] font-semibold text-amber-300/90">
                  · 30s preview
                </span>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onToggleLike}
            disabled={!hasTrack}
            aria-label={isLiked ? 'Remove from Liked Songs' : 'Save to Liked Songs'}
            aria-pressed={isLiked}
            className="grid h-8 w-8 shrink-0 place-items-center rounded-full transition-transform hover:scale-105 disabled:opacity-40"
          >
            <span
              className={`grid h-6 w-6 place-items-center rounded-full ${
                isLiked
                  ? 'bg-[#8B5CF6] text-white'
                  : 'border border-zinc-400 text-zinc-300 hover:border-white hover:text-white'
              }`}
            >
              {isLiked ? <Check className="h-3.5 w-3.5 stroke-[3]" /> : <Plus className="h-3.5 w-3.5" />}
            </span>
          </button>
        </div>

        {/* Center: Transport + Progress Bar */}
        <div className="flex min-w-0 flex-col items-center justify-center gap-1.5 px-2 lg:px-4">
          <div className="flex items-center gap-2 lg:gap-3.5 xl:gap-4">
            <button
              type="button"
              onClick={onToggleShuffle}
              aria-label={shuffle ? 'Disable shuffle' : 'Enable shuffle'}
              aria-pressed={shuffle}
              className={`relative grid h-8 w-8 place-items-center transition-colors ${
                shuffle ? 'text-[#A78BFA]' : 'text-zinc-400 hover:text-white'
              }`}
            >
              <Shuffle className="h-4 w-4" />
              {shuffle && (
                <span className="absolute bottom-0.5 h-1 w-1 rounded-full bg-[#A78BFA]" />
              )}
            </button>

            <button
              type="button"
              onClick={onPrev}
              aria-label="Previous track"
              className="grid h-8 w-8 place-items-center text-zinc-300 transition-colors hover:text-white"
            >
              <SkipBack className="h-[18px] w-[18px] fill-current" />
            </button>

            <button
              type="button"
              onClick={onTogglePlay}
              aria-label={isPlaying ? 'Pause' : 'Play'}
              className="musickk-glow-btn grid h-9 w-9 place-items-center rounded-full active:scale-95"
            >
              {isPlaying ? (
                <Pause className="h-4 w-4 fill-current" />
              ) : (
                <Play className="h-4 w-4 fill-current pl-0.5" />
              )}
            </button>

            <button
              type="button"
              onClick={onNext}
              aria-label="Next track"
              className="grid h-8 w-8 place-items-center text-zinc-300 transition-colors hover:text-white"
            >
              <SkipForward className="h-[18px] w-[18px] fill-current" />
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
              className={`relative grid h-8 w-8 place-items-center transition-colors ${
                repeatMode > 0 ? 'text-[#A78BFA]' : 'text-zinc-400 hover:text-white'
              }`}
            >
              {repeatMode === 2 ? (
                <Repeat1 className="h-4 w-4" />
              ) : (
                <Repeat className="h-4 w-4" />
              )}
              {repeatMode > 0 && (
                <span className="absolute bottom-0.5 h-1 w-1 rounded-full bg-[#A78BFA]" />
              )}
            </button>
          </div>

          <div className="group/bar flex w-full max-w-[540px] items-center gap-2 text-[11px] text-zinc-400">
            <span className="font-mono-num w-8 shrink-0 text-right lg:w-9">{formatTime(currentTime)}</span>

            <div
              className="relative flex min-w-0 flex-1 items-center"
              onMouseMove={(e) => {
                if (!hasTrack || safeDuration <= 0) return;
                const rect = e.currentTarget.getBoundingClientRect();
                if (rect.width <= 0) return;
                const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
                setHoverSeek({ pct: ratio * 100, time: ratio * safeDuration });
              }}
              onMouseLeave={() => setHoverSeek(null)}
            >
              {hoverSeek && hasTrack && (
                <div
                  aria-hidden="true"
                  className="font-mono-num pointer-events-none absolute -top-7 z-20 -translate-x-1/2 rounded-md border border-violet-300/20 bg-[#150f26]/95 px-1.5 py-0.5 text-[10px] font-semibold text-[#EDE9FE] shadow-lg backdrop-blur-sm"
                  style={{ left: `${Math.min(96, Math.max(4, hoverSeek.pct))}%` }}
                >
                  {formatTime(hoverSeek.time)}
                </div>
              )}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute left-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-white transition-colors group-hover/bar:bg-gradient-to-r group-hover/bar:from-[#8B5CF6] group-hover/bar:to-[#C4B5FD]"
                style={{ width: `${progressPct}%` }}
              />
              <label htmlFor="sp-seek-bar" className="sr-only">
                Playback progress
              </label>
              <input
                id="sp-seek-bar"
                type="range"
                min={0}
                max={1000}
                disabled={!hasTrack}
                value={Math.round((progressPct / 100) * 1000)}
                aria-valuetext={
                  hasTrack
                    ? `${formatTime(currentTime)} of ${formatTime(safeDuration)}`
                    : 'No track loaded'
                }
                onChange={(e) => hasTrack && onSeek((Number(e.target.value) / 1000) * safeDuration)}
                className="sp-range relative z-10 w-full disabled:cursor-default disabled:opacity-50"
              />
            </div>

            <span className="font-mono-num w-8 shrink-0 lg:w-9">{formatTime(safeDuration)}</span>
          </div>
        </div>

        {/* Right: Now Playing View, Lyrics Mic, Queue, Video, Share, Download, Quality, Volume, Fullscreen */}
        <div className="flex min-w-0 items-center justify-end gap-0.5 lg:gap-1 xl:gap-1.5">
          <button
            type="button"
            onClick={() => onToggleRightPanel('nowplaying')}
            aria-label="Toggle Now Playing sidebar"
            aria-pressed={rightPanelMode === 'nowplaying'}
            title="Now Playing view"
            className={`grid h-8 w-8 shrink-0 place-items-center transition-colors ${
              rightPanelMode === 'nowplaying' ? 'text-[#A78BFA]' : 'text-zinc-400 hover:text-white'
            }`}
          >
            <PanelRight className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={onToggleLyrics}
            aria-label="Toggle Lyrics view"
            aria-pressed={lyricsOpen}
            title="Lyrics"
            className={`grid h-8 w-8 shrink-0 place-items-center transition-colors ${
              lyricsOpen ? 'text-[#A78BFA]' : 'text-zinc-400 hover:text-white'
            }`}
          >
            <Mic2 className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => onToggleRightPanel('queue')}
            aria-label="Toggle Queue sidebar"
            aria-pressed={rightPanelMode === 'queue'}
            title="Queue"
            className={`grid h-8 w-8 shrink-0 place-items-center transition-colors ${
              rightPanelMode === 'queue' ? 'text-[#A78BFA]' : 'text-zinc-400 hover:text-white'
            }`}
          >
            <ListMusic className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={onOpenVideo}
            aria-label="Watch music video"
            title="Music video"
            className="hidden h-8 w-8 shrink-0 place-items-center text-zinc-400 transition-colors hover:text-white lg:grid"
          >
            <Video className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={onShare}
            disabled={!hasTrack}
            aria-label="Share track"
            title="Share"
            className="hidden h-8 w-8 shrink-0 place-items-center text-zinc-400 transition-colors hover:text-white disabled:opacity-40 xl:grid"
          >
            <Share2 className="h-4 w-4" />
          </button>

          <span aria-hidden="true" className="mx-1 hidden h-4 w-px bg-white/10 lg:block" />

          <DownloadButton
            trackName={currentTrack?.name || 'current track'}
            downloaded={isDownloaded}
            downloading={isDownloading}
            onClick={onDownload}
            disabled={!currentTrack || currentTrack.offlineAvailable === false || currentTrack.sourceProvider === 'Jamendo'}
            disabledReason={currentTrack ? 'This provider supports online listening only' : 'Play a song to download it'}
            size="xs"
            className="mx-0.5 lg:mx-0.5"
          />

          {onCyclePlaybackSpeed && (
            <button
              type="button"
              onClick={onCyclePlaybackSpeed}
              aria-label={`Playback speed ${playbackRate}x`}
              title="Cycle playback speed"
              className={`hidden shrink-0 font-mono-num rounded border px-1.5 py-0.5 text-[10px] font-semibold transition-colors lg:inline-flex ${
                playbackRate !== 1
                  ? 'border-[#A78BFA]/60 bg-[#8B5CF6]/20 text-[#DDD6FE]'
                  : 'border-white/15 text-zinc-300 hover:border-white hover:text-white'
              }`}
            >
              {playbackRate}x
            </button>
          )}

          <button
            type="button"
            onClick={onCycleQuality}
            aria-label="Cycle audio quality"
            className="hidden shrink-0 font-mono-num rounded border border-white/15 px-1.5 py-0.5 text-[10px] font-semibold text-zinc-300 hover:border-white hover:text-white lg:inline-flex"
          >
            {QUALITY_LABELS[quality]}
          </button>

          <div className="flex shrink-0 items-center gap-1 lg:gap-1.5">
            <button
              type="button"
              onClick={() => onVolumeChange(volume === 0 ? 85 : 0)}
              aria-label={volume === 0 ? 'Unmute audio' : 'Mute audio'}
              className="grid h-8 w-8 shrink-0 place-items-center text-zinc-400 hover:text-white"
            >
              {volume === 0 ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>
            <div className="group/bar relative flex w-12 items-center lg:w-16 xl:w-20">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute left-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-white group-hover/bar:bg-[#A78BFA]"
                style={{ width: `${volume}%` }}
              />
              <label htmlFor="sp-vol-slider" className="sr-only">
                Volume
              </label>
              <input
                id="sp-vol-slider"
                type="range"
                min={0}
                max={100}
                value={volume}
                aria-valuetext={`${volume}%`}
                onChange={(e) => onVolumeChange(Number(e.target.value))}
                className="sp-range relative z-10 w-full"
              />
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenExpanded}
            disabled={!hasTrack}
            aria-label="Expand full screen player"
            title={hasTrack ? 'Full screen player' : 'Play a song to expand'}
            className="grid h-8 w-8 shrink-0 place-items-center text-zinc-400 transition-colors hover:text-white disabled:cursor-default disabled:opacity-35 disabled:hover:text-zinc-400"
          >
            <Maximize2 className="h-4 w-4" />
          </button>
        </div>
      </div>
    </footer>
  );
}
