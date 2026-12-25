import {
  Bell,
  ChevronLeft,
  ChevronRight,
  Crosshair,
  Disc3,
  Home,
  MapPin,
  Menu,
  Play,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { EqPreset, MusicLanguage, MusicRegion, Track, ViewName } from '../types/music';
import { REGION_LABELS } from '../utils/playerEngine';
import { ALL_CLEAN_LANGUAGES } from '../utils/tasteTaxonomy';
import { formatTrackArtist, formatTrackTitle } from '../utils/trackMetadata';
import { CoverImage } from './CoverImage';
import { PWAInstallButton } from './PWAControls';

interface HeaderProps {
  activeView: ViewName;
  canGoBack: boolean;
  canGoForward: boolean;
  onGoBack: () => void;
  onGoForward: () => void;
  onGoHome: () => void;
  onOpenSearch: () => void;
  onOpenMobileMenu: () => void;
  searchQuery: string;
  onQuickSearchChange: (q: string) => void;
  onSubmitSearch: () => void;
  region: MusicRegion;
  onChangeRegion: (r: MusicRegion) => void;
  onDetectLocation: () => void;
  detectingLocation: boolean;
  preferredLanguages: MusicLanguage[];
  onTogglePreferredLanguage: (lang: MusicLanguage) => void;
  eqPreset: EqPreset;
  onChangeEqPreset: (preset: EqPreset) => void;
  sleepMinutesLeft: number | null;
  onSetSleepTimer: (minutes: number | null) => void;
  recentDrops: Track[];
  onPlayTrack: (track: Track) => void;
  displayName: string;
  onOpenProfile: () => void;
}

const REGIONS: MusicRegion[] = ['IN', 'JP', 'US', 'GB', 'GLOBAL'];
const LANGS: readonly MusicLanguage[] = ALL_CLEAN_LANGUAGES;

export function Header({
  activeView,
  canGoBack,
  canGoForward,
  onGoBack,
  onGoForward,
  onGoHome,
  onOpenSearch,
  onOpenMobileMenu,
  searchQuery,
  onQuickSearchChange,
  onSubmitSearch,
  region,
  onChangeRegion,
  onDetectLocation,
  detectingLocation,
  preferredLanguages,
  onTogglePreferredLanguage,
  eqPreset,
  onChangeEqPreset,
  sleepMinutesLeft,
  onSetSleepTimer,
  recentDrops,
  onPlayTrack,
  displayName,
  onOpenProfile,
}: HeaderProps) {
  const [openMenu, setOpenMenu] = useState<'none' | 'loc' | 'audio' | 'notif'>('none');
  const rightActionsRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const onSlashFocus = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (
        tag === 'input' ||
        tag === 'textarea' ||
        tag === 'select' ||
        target?.isContentEditable
      ) {
        return;
      }
      if (searchInputRef.current) {
        e.preventDefault();
        searchInputRef.current.focus();
      }
    };
    window.addEventListener('keydown', onSlashFocus);
    return () => window.removeEventListener('keydown', onSlashFocus);
  }, []);

  useEffect(() => {
    if (openMenu === 'none') return;
    const onPointerDown = (e: MouseEvent) => {
      if (rightActionsRef.current && !rightActionsRef.current.contains(e.target as Node)) {
        setOpenMenu('none');
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenu('none');
    };
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [openMenu]);

  return (
    <header className="harmonia-header z-30 flex h-14 shrink-0 items-center justify-between gap-2 px-3 sm:h-16 sm:gap-3 sm:px-4">
      {/* Left: Brand + Mobile Drawer + Back/Forward */}
      <div className="flex shrink-0 items-center gap-2">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="grid h-9 w-9 place-items-center rounded-full border border-white/10 bg-[#120d22] text-zinc-200 hover:bg-[#1d1536] hover:text-white lg:hidden"
        >
          <Menu className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={onGoHome}
          aria-label="MusicKK Home"
          className="flex items-center gap-2 rounded-full pr-1 transition-transform active:scale-95 focus:outline-none"
        >
          <span
            className="grid h-8 w-8 place-items-center rounded-xl border border-violet-400/35 bg-[#120b24] text-[#A78BFA] shadow-[0_0_20px_rgba(139,92,246,0.3)]"
            aria-hidden="true"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
              <path d="M4 16V8M9 19V5M14 15V9M19 18V6" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
              <path d="M3 20h18" stroke="currentColor" strokeOpacity=".35" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
          </span>
          <span className="bg-gradient-to-r from-[#DDD6FE] via-[#A78BFA] to-[#8B5CF6] bg-clip-text text-base font-extrabold tracking-tight text-transparent">
            MusicKK
          </span>
        </button>

        <div className="hidden items-center gap-1 pl-2 sm:flex">
          <button
            type="button"
            disabled={!canGoBack}
            onClick={onGoBack}
            aria-label="Go back"
            className="grid h-8 w-8 place-items-center rounded-full bg-[#120d20] text-zinc-200 transition-opacity hover:bg-[#1d1536] disabled:cursor-not-allowed disabled:opacity-35"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            disabled={!canGoForward}
            onClick={onGoForward}
            aria-label="Go forward"
            className="grid h-8 w-8 place-items-center rounded-full bg-[#120d20] text-zinc-200 transition-opacity hover:bg-[#1d1536] disabled:cursor-not-allowed disabled:opacity-35"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Center: Home Pill + Search Input Pill (Desktop/Tablet) */}
      <div className="hidden min-w-0 flex-1 items-center justify-center gap-2 max-w-[540px] sm:flex">
        <button
          type="button"
          onClick={onGoHome}
          aria-label="Home"
          title="Home"
          className={`hidden h-11 w-11 shrink-0 place-items-center rounded-full transition-all active:scale-95 lg:grid ${
            activeView === 'home'
              ? 'bg-[#21173b] text-[#DDD6FE] ring-1 ring-violet-400/35'
              : 'bg-[#120d20] text-zinc-300 hover:bg-[#1d1536] hover:text-white'
          }`}
        >
          <Home className="h-5 w-5" />
        </button>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            onSubmitSearch();
          }}
          className="flex h-10 w-full items-center gap-2.5 rounded-full border border-violet-300/12 bg-[#120d20] px-3.5 transition-colors hover:bg-[#1a1330] focus-within:border-violet-400/50 focus-within:bg-[#1a1330] sm:h-11"
        >
          <Search className="h-4 w-4 shrink-0 text-zinc-400" />
          <label htmlFor="spotify-top-search" className="sr-only">
            What do you want to play?
          </label>
          <input
            ref={searchInputRef}
            id="spotify-top-search"
            type="text"
            value={searchQuery}
            onChange={(e) => onQuickSearchChange(e.target.value)}
            placeholder="What do you want to play?"
            autoComplete="off"
            className="min-w-0 flex-1 bg-transparent text-xs font-medium text-white placeholder-zinc-400 focus:outline-none sm:text-sm"
          />
          {searchQuery ? (
            <button
              type="button"
              onClick={() => {
                onQuickSearchChange('');
                searchInputRef.current?.focus();
              }}
              aria-label="Clear search"
              className="grid h-6 w-6 shrink-0 place-items-center rounded-full text-zinc-400 transition-colors hover:bg-white/10 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          ) : (
            <kbd
              aria-hidden="true"
              className="hidden shrink-0 rounded border border-white/15 bg-white/[0.06] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-zinc-400 lg:inline-flex"
            >
              /
            </kbd>
          )}
          <button
            type="button"
            onClick={onOpenSearch}
            aria-label="Browse all categories"
            title="Browse"
            className={`border-l border-white/15 pl-2.5 transition-colors ${
              activeView === 'search' ? 'text-[#A78BFA]' : 'text-zinc-400 hover:text-white'
            }`}
          >
            <Disc3 className="h-4 w-4" />
          </button>
        </form>
      </div>

      {/* Right: Clean mobile bar (install + profile); full quick menus on sm+/desktop */}
      <div ref={rightActionsRef} className="flex shrink-0 items-center gap-1.5 sm:gap-2">
        <PWAInstallButton compact />

        {/* Location Selector (desktop/tablet; on mobile use Profile → Personalisation) */}
        <div className="relative hidden sm:block">
          <button
            type="button"
            onClick={() => setOpenMenu((m) => (m === 'loc' ? 'none' : 'loc'))}
            aria-label="Select music location"
            aria-expanded={openMenu === 'loc'}
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-violet-300/12 bg-[#120d20] px-3 text-xs font-semibold text-zinc-200 transition-colors hover:bg-[#1d1536] hover:text-white"
          >
            <MapPin className="h-3.5 w-3.5 text-[#A78BFA]" />
            <span className="hidden lg:inline">{REGION_LABELS[region]}</span>
            <span className="lg:hidden">{region}</span>
          </button>

          {openMenu === 'loc' && (
            <div
              role="dialog"
              aria-label="Location and language taste"
              className="absolute right-0 top-11 z-40 max-h-[75dvh] w-72 overflow-y-auto rounded-2xl border border-violet-300/15 bg-[#120d20] p-3.5 shadow-2xl"
            >
              <div className="flex items-center justify-between pb-2">
                <span className="text-xs font-bold text-white">Location-Based Music</span>
                <button
                  type="button"
                  onClick={onDetectLocation}
                  disabled={detectingLocation}
                  className="inline-flex items-center gap-1 rounded-full bg-[#8B5CF6]/20 px-2.5 py-1 text-[11px] font-bold text-[#DDD6FE] hover:bg-[#8B5CF6]/35 disabled:opacity-50"
                >
                  <Crosshair className="h-3 w-3" />
                  {detectingLocation ? 'Detecting...' : 'Detect GPS'}
                </button>
              </div>

              <div className="space-y-1">
                {REGIONS.map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => {
                      onChangeRegion(r);
                      setOpenMenu('none');
                    }}
                    className={`flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-left text-xs font-medium transition-colors ${
                      region === r
                        ? 'bg-[#8B5CF6]/25 font-bold text-[#DDD6FE]'
                        : 'text-zinc-300 hover:bg-white/[0.06]'
                    }`}
                  >
                    <span>{REGION_LABELS[r]}</span>
                    {region === r && <span>Active</span>}
                  </button>
                ))}
              </div>

              <div className="mt-3 border-t border-white/[0.08] pt-2.5">
                <div className="mb-1.5 text-[11px] font-semibold text-zinc-400">
                  Preferred Languages
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {LANGS.map((lang) => {
                    const active = preferredLanguages.includes(lang);
                    return (
                      <button
                        key={lang}
                        type="button"
                        onClick={() => onTogglePreferredLanguage(lang)}
                        className={`rounded-full px-2.5 py-1 text-[11px] font-bold transition-colors ${
                          active
                            ? 'musickk-glow-btn'
                            : 'bg-black/35 text-zinc-300 hover:bg-white/10'
                        }`}
                      >
                        {lang}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Equalizer & Sleep Timer (desktop/tablet; on mobile use Profile → Appearance & Audio) */}
        <div className="relative hidden sm:block">
          <button
            type="button"
            onClick={() => setOpenMenu((m) => (m === 'audio' ? 'none' : 'audio'))}
            aria-label="Equalizer and sleep timer"
            aria-expanded={openMenu === 'audio'}
            className={`inline-flex h-9 items-center gap-1.5 rounded-full border border-violet-300/12 px-2.5 text-xs font-semibold transition-colors ${
              eqPreset !== 'flat' || sleepMinutesLeft !== null
                ? 'bg-[#8B5CF6]/25 text-[#DDD6FE]'
                : 'bg-[#120d20] text-zinc-300 hover:bg-[#1d1536] hover:text-white'
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            {sleepMinutesLeft !== null && (
              <span className="font-mono-num text-[11px]">{sleepMinutesLeft}m</span>
            )}
          </button>

          {openMenu === 'audio' && (
            <div
              role="dialog"
              aria-label="Audio Equalizer and Sleep Timer"
              className="absolute right-0 top-11 z-40 max-h-[75dvh] w-64 overflow-y-auto rounded-2xl border border-violet-300/15 bg-[#120d20] p-3.5 shadow-2xl"
            >
              <div className="mb-2 text-xs font-bold text-white">Audio Equalizer</div>
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    { id: 'flat', label: 'Flat' },
                    { id: 'bass', label: 'Bass Boost' },
                    { id: 'vocal', label: 'Vocal Clarity' },
                    { id: 'latenight', label: 'Late Night' },
                  ] as const
                ).map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => onChangeEqPreset(preset.id)}
                    className={`rounded-xl px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                      eqPreset === preset.id
                        ? 'musickk-glow-btn'
                        : 'bg-black/35 text-zinc-300 hover:bg-white/10'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              <div className="mt-3 border-t border-white/[0.08] pt-2.5">
                <div className="mb-1.5 text-xs font-bold text-white">Sleep Timer</div>
                <div className="flex flex-wrap gap-1.5">
                  {[null, 15, 30, 45].map((mins) => (
                    <button
                      key={String(mins)}
                      type="button"
                      onClick={() => onSetSleepTimer(mins)}
                      className={`rounded-xl px-2.5 py-1 font-mono-num text-[11px] font-semibold transition-colors ${
                        sleepMinutesLeft === mins
                          ? 'bg-white text-black'
                          : 'bg-black/35 text-zinc-300 hover:bg-white/10'
                      }`}
                    >
                      {mins === null ? 'Off' : `${mins}m`}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Fresh Picks Bell (desktop/tablet) */}
        <div className="relative hidden sm:block">
          <button
            type="button"
            onClick={() => setOpenMenu((m) => (m === 'notif' ? 'none' : 'notif'))}
            aria-label="New releases"
            aria-expanded={openMenu === 'notif'}
            className="grid h-9 w-9 place-items-center rounded-full border border-violet-300/12 bg-[#120d20] text-zinc-300 transition-colors hover:bg-[#1d1536] hover:text-white"
          >
            <Bell className="h-4 w-4" />
          </button>

          {openMenu === 'notif' && (
            <div
              role="dialog"
              aria-label="Recommended drops"
              className="absolute right-0 top-11 z-40 max-h-[75dvh] w-72 overflow-y-auto rounded-2xl border border-violet-300/15 bg-[#120d20] p-3 shadow-2xl"
            >
              <div className="mb-2 text-xs font-bold text-white">Fresh Picks With Lyrics</div>
              <div className="space-y-1.5">
                {recentDrops.length === 0 ? (
                  <p className="rounded-xl bg-white/[0.03] px-3 py-4 text-center text-xs text-zinc-400">
                    Fresh picks will appear here once tracks load.
                  </p>
                ) : (
                  recentDrops.slice(0, 3).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        onPlayTrack(t);
                        setOpenMenu('none');
                      }}
                      className="flex w-full items-center gap-2.5 rounded-xl p-1.5 text-left hover:bg-white/[0.06]"
                    >
                      <CoverImage
                        src={t.image}
                        alt={formatTrackTitle(t.name, t.artist, t.albumName)}
                        className="h-9 w-9 shrink-0 rounded-lg object-cover"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-xs font-semibold text-white" title={t.name}>
                          {formatTrackTitle(t.name, t.artist, t.albumName)}
                        </div>
                        <div className="truncate text-[11px] text-zinc-400" title={t.artist}>
                          {formatTrackArtist(t.artist)}
                        </div>
                      </div>
                      <Play className="h-3.5 w-3.5 text-[#A78BFA]" />
                    </button>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        {/* User Avatar -> Profile page */}
        <button
          type="button"
          onClick={onOpenProfile}
          aria-label="Open listener profile"
          title={`Your profile (${displayName || 'Listener'})`}
          className="musickk-glow-btn grid h-8 w-8 shrink-0 place-items-center rounded-full border-2 border-violet-300/35 text-xs font-extrabold transition-transform hover:scale-105"
        >
          {(displayName.trim()[0] || 'M').toUpperCase()}
        </button>
      </div>
    </header>
  );
}
