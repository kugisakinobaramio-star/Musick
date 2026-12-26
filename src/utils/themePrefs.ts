import { useEffect, useState } from 'react';

export type SurfaceMode = 'dark' | 'oled';
export type AccentTheme = 'violet' | 'emerald' | 'cyan' | 'coral' | 'amber';

export type WallpaperStyle = 'vivid' | 'balanced' | 'subtle' | 'off';

export interface ThemePreferences {
  surface: SurfaceMode;
  accent: AccentTheme;
  liveWallpaper: boolean;
  wallpaperStyle: WallpaperStyle;
}

export const THEME_PREFS_STORAGE_KEY = 'musickk-theme-prefs';
export const THEME_CHANGE_EVENT = 'musickk-theme-change';

export const ACCENT_OPTIONS: Array<{
  id: AccentTheme;
  label: string;
  hex: string;
  hoverHex: string;
  softHex: string;
  rgb: string;
  onAccent: string;
}> = [
  {
    id: 'violet',
    label: 'Violet',
    hex: '#8B5CF6',
    hoverHex: '#A78BFA',
    softHex: '#DDD6FE',
    rgb: '139, 92, 246',
    onAccent: '#FFFFFF',
  },
  {
    id: 'emerald',
    label: 'Emerald',
    hex: '#1DB954',
    hoverHex: '#1ed760',
    softHex: '#9ce8b7',
    rgb: '29, 185, 84',
    onAccent: '#050806',
  },
  {
    id: 'cyan',
    label: 'Cyan',
    hex: '#22D3EE',
    hoverHex: '#67E8F9',
    softHex: '#A5F3FC',
    rgb: '34, 211, 238',
    onAccent: '#051014',
  },
  {
    id: 'coral',
    label: 'Coral',
    hex: '#FB7185',
    hoverHex: '#FDA4AF',
    softHex: '#FECDD3',
    rgb: '251, 113, 133',
    onAccent: '#140508',
  },
  {
    id: 'amber',
    label: 'Amber',
    hex: '#FBBF24',
    hoverHex: '#FCD34D',
    softHex: '#FDE68A',
    rgb: '251, 191, 36',
    onAccent: '#140E02',
  },
];

export const DEFAULT_THEME_PREFS: ThemePreferences = {
  surface: 'dark',
  accent: 'violet',
  liveWallpaper: true,
  wallpaperStyle: 'vivid',
};

export function loadThemePrefs(): ThemePreferences {
  if (typeof window === 'undefined') return DEFAULT_THEME_PREFS;
  try {
    const raw = window.localStorage.getItem(THEME_PREFS_STORAGE_KEY);
    if (!raw) return DEFAULT_THEME_PREFS;
    const parsed = JSON.parse(raw) as Partial<ThemePreferences>;
    const surface: SurfaceMode = parsed.surface === 'oled' ? 'oled' : 'dark';
    const accent = ACCENT_OPTIONS.some((opt) => opt.id === parsed.accent)
      ? (parsed.accent as AccentTheme)
      : 'violet';
    const rawStyle = parsed.wallpaperStyle;
    const validStyles: WallpaperStyle[] = ['vivid', 'balanced', 'subtle', 'off'];
    const liveWallpaper =
      rawStyle === 'off'
        ? false
        : typeof parsed.liveWallpaper === 'boolean'
          ? parsed.liveWallpaper
          : true;
    const wallpaperStyle: WallpaperStyle =
      rawStyle && validStyles.includes(rawStyle)
        ? rawStyle
        : liveWallpaper
          ? 'vivid'
          : 'off';
    return { surface, accent, liveWallpaper: wallpaperStyle !== 'off', wallpaperStyle };
  } catch {
    return DEFAULT_THEME_PREFS;
  }
}

export function applyThemePrefs(prefs: ThemePreferences): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const accentDef = ACCENT_OPTIONS.find((opt) => opt.id === prefs.accent) || ACCENT_OPTIONS[0];
  root.dataset.surface = prefs.surface;
  root.dataset.accent = prefs.accent;
  root.dataset.wallpaper = prefs.wallpaperStyle;
  root.style.setProperty('--wallpaper-strength', prefs.wallpaperStyle === 'vivid' ? '1' : prefs.wallpaperStyle === 'balanced' ? '0.72' : prefs.wallpaperStyle === 'subtle' ? '0.42' : '0');
  root.style.setProperty('--accent-emerald', accentDef.hex);
  root.style.setProperty('--accent-hover', accentDef.hoverHex);
  root.style.setProperty('--accent-soft', accentDef.softHex);
  root.style.setProperty('--accent-rgb', accentDef.rgb);
  root.style.setProperty('--accent-fg', accentDef.onAccent);

  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', prefs.surface === 'oled' ? '#000000' : '#07050d');
  }
}

export function saveThemePrefs(prefs: ThemePreferences): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(THEME_PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors
  }
  applyThemePrefs(prefs);
  window.dispatchEvent(new CustomEvent<ThemePreferences>(THEME_CHANGE_EVENT, { detail: prefs }));
}

export function useThemePrefs(): ThemePreferences {
  const [prefs, setPrefs] = useState<ThemePreferences>(() => loadThemePrefs());
  useEffect(() => {
    const onChange = (event: Event) => {
      const custom = event as CustomEvent<ThemePreferences>;
      setPrefs(custom.detail || loadThemePrefs());
    };
    window.addEventListener(THEME_CHANGE_EVENT, onChange);
    return () => window.removeEventListener(THEME_CHANGE_EVENT, onChange);
  }, []);
  return prefs;
}
