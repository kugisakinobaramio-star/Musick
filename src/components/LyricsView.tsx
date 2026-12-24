import { useEffect, useRef } from 'react';
import type { LyricLine, Track } from '../types/music';
import { formatTime, resolveActiveLyricPair } from '../utils/playerEngine';
import { getDisplayTrackMeta } from '../utils/trackMetadata';
import { CoverImage } from './CoverImage';
import { LiveWallpaper } from './LiveWallpaper';

interface LyricsViewProps {
  track: Track | null;
  lyrics: LyricLine[];
  lyricsSynced: boolean;
  currentTime: number;
  duration: number;
  onSeekTo: (seconds: number) => void;
}

export function LyricsView({
  track,
  lyrics,
  lyricsSynced,
  currentTime,
  duration,
  onSeekTo,
}: LyricsViewProps) {
  const activeLineRef = useRef<HTMLButtonElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const { activeIndex } = track
    ? resolveActiveLyricPair(lyrics, currentTime, duration)
    : { activeIndex: -1 };

  useEffect(() => {
    if (track && activeLineRef.current) {
      activeLineRef.current.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
    }
  }, [activeIndex, track?.id]);

  if (!track) {
    return (
      <div className="rounded-2xl border border-violet-300/12 bg-[#100b1d] p-8 text-center text-sm text-zinc-400">
        Play any song to view synced lyrics.
      </div>
    );
  }

  const displayMeta = getDisplayTrackMeta(track);

  return (
    <section
      aria-label="Full canvas synced lyrics"
      className="relative isolate min-h-[calc(100vh-220px)] overflow-hidden rounded-3xl border border-violet-300/12 bg-[#0b0714] p-6 sm:p-10"
      style={{ clipPath: 'inset(0)' }}
    >
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        <LiveWallpaper
          surface="ambient"
          className="h-full w-full"
          objectPositionClassName="object-[50%_58%]"
        />
        <div className="absolute -inset-px bg-gradient-to-b from-[#0e081f]/80 via-[#080512]/88 to-[var(--bg-shell)]" />
      </div>

      <div className="relative z-10 mx-auto max-w-3xl">
        <div className="mb-8 flex items-center gap-4 border-b border-white/[0.08] pb-5">
          <CoverImage
            src={track.image}
            alt={displayMeta.title}
            className="h-16 w-16 shrink-0 rounded-xl object-cover shadow-xl ring-1 ring-white/15"
          />
          <div className="min-w-0 flex-1">
            <div className="text-xs font-bold uppercase tracking-wider text-[#A78BFA]">
              {lyricsSynced ? 'Time-Synced Lyrics' : 'Lyrics'}
            </div>
            <h1 className="truncate text-2xl font-extrabold text-white" title={track.name}>
              {displayMeta.title}
            </h1>
            <p className="truncate text-sm text-zinc-300" title={`${track.artist} · ${track.albumName}`}>
              {displayMeta.artist}
              {displayMeta.album ? ` · ${displayMeta.album}` : ''}
            </p>
          </div>
        </div>

        {lyrics.length === 0 ? (
          <p className="text-base text-zinc-400">
            Lyrics unavailable for this recording. Try another vocal track in Hindi, English, or J-Pop.
          </p>
        ) : (
          <div ref={containerRef} className="space-y-4 py-8">
            {lyrics.map((line, idx) => {
              const isActive = idx === activeIndex;
              const isPast = idx < activeIndex;
              return (
                <button
                  key={`${idx}-${line.time}`}
                  ref={isActive ? activeLineRef : null}
                  type="button"
                  onClick={() => onSeekTo(line.time)}
                  className={`group flex w-full items-baseline gap-4 rounded-2xl px-4 py-3 text-left transition-all duration-300 hover:bg-white/[0.06] ${
                    isActive
                      ? 'scale-[1.02] bg-[#8B5CF6]/18 text-white shadow-lg ring-1 ring-violet-400/25'
                      : isPast
                        ? 'text-zinc-500 hover:text-zinc-200'
                        : 'text-zinc-300 hover:text-white'
                  }`}
                >
                  <span className="font-mono-num w-11 shrink-0 text-xs text-zinc-500 group-hover:text-zinc-300">
                    {formatTime(line.time)}
                  </span>
                  <span
                    className={`text-xl font-bold leading-relaxed transition-colors sm:text-2xl ${
                      isActive ? 'text-[#DDD6FE] drop-shadow-[0_0_14px_rgba(139,92,246,0.5)]' : ''
                    }`}
                  >
                    {line.text}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
