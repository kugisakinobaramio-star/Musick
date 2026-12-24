import { useEffect, useRef, useState } from 'react';
import { useThemePrefs, type WallpaperStyle } from '../utils/themePrefs';

export const LIVE_WALLPAPER_SRC = '/assets/aistudio/Waguri__Live_Wallpaper__896a3f65.mp4';

interface LiveWallpaperProps {
  className?: string;
  /** Default vertical focus keeps Waguri's face & eyes centered instead of cropping to blue sky. */
  objectPositionClassName?: string;
  /** Intensity multiplier for context (hero vs ambient background). */
  surface?: 'hero' | 'ambient' | 'preview';
}

function getOpacityStyle(style: WallpaperStyle, surface: 'hero' | 'ambient' | 'preview'): number {
  if (style === 'off') return 0;
  if (surface === 'preview') return 1;
  if (surface === 'hero') {
    if (style === 'vivid') return 1;
    if (style === 'balanced') return 0.8;
    return 0.45;
  }
  // ambient (behind translucent player / profile / shell)
  if (style === 'vivid') return 0.65;
  if (style === 'balanced') return 0.42;
  return 0.22;
}

/**
 * Ambient looping anime video wallpaper using the user-supplied Waguri clip (720x1280 9:16).
 * Centered at 58% vertical so her face, hair, and cardigan stay clearly framed instead of empty sky.
 */
export function LiveWallpaper({
  className = '',
  objectPositionClassName = 'object-[50%_58%]',
  surface = 'hero',
}: LiveWallpaperProps) {
  const { liveWallpaper, wallpaperStyle } = useThemePrefs();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [ready, setReady] = useState(false);

  const effectiveStyle: WallpaperStyle =
    !liveWallpaper || wallpaperStyle === 'off' ? 'off' : wallpaperStyle;
  const targetOpacity = getOpacityStyle(effectiveStyle, surface);

  useEffect(() => {
    const el = videoRef.current;
    if (!el || effectiveStyle === 'off') return;

    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      el.pause();
      return;
    }

    const tryPlay = () => {
      const p = el.play();
      if (p && typeof p.catch === 'function') {
        p.catch(() => {
          // Retry once on first user interaction if browser blocks muted autoplay.
        });
      }
    };

    tryPlay();

    const onVisibility = () => {
      if (document.visibilityState === 'visible') tryPlay();
    };
    const onFirstTouch = () => {
      if (el.paused) tryPlay();
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pointerdown', onFirstTouch, { once: true, passive: true });
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pointerdown', onFirstTouch);
    };
  }, [effectiveStyle]);

  if (effectiveStyle === 'off') return null;

  return (
    <video
      ref={videoRef}
      src={LIVE_WALLPAPER_SRC}
      autoPlay
      loop
      muted
      playsInline
      preload="auto"
      aria-hidden="true"
      onLoadedData={() => setReady(true)}
      style={{ opacity: ready ? targetOpacity : 0, transform: 'translateZ(0)' }}
      className={`live-wallpaper-video pointer-events-none select-none object-cover transition-opacity duration-500 ${objectPositionClassName} ${className}`}
    />
  );
}
