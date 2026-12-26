import type { User } from 'firebase/auth';
import {
  Archive,
  ArrowLeft,
  BarChart3,
  BatteryCharging,
  Check,
  CheckCircle2,
  ChevronRight,
  Cloud,
  CloudOff,
  Copy,
  Gauge,
  Info,
  Loader2,
  Mail,
  Mic,
  Moon,
  Palette,
  Play,
  Radio,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Volume2,
  Waves,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { CoverImage } from './CoverImage';
import { DownloadGlyph } from './DownloadButton';
import {
  logOut,
  registerWithEmail,
  resendVerificationEmail,
  resetPassword,
  signInWithEmail,
  signInWithGoogle,
} from '../lib/firebase';
import { toFriendlyAuthError } from '../lib/firebaseErrors';
import type { CloudSyncState, LocalBackupEntry } from '../lib/syncEngine';
import type { AudioQuality, EqPreset, MusicLanguage, MusicRegion, Track } from '../types/music';
import type { ListeningStatsSummary } from '../utils/listeningStats';
import { partitionPreferences, sanitizeLanguageSelection } from '../utils/tasteTaxonomy';
import {
  isBatteryOptimizationIgnored,
  isNativeAndroid,
  requestBatteryOptimizationExemption,
} from '../utils/nativeBackgroundAudio';
import {
  CROSSFADE_SECONDS_OPTIONS,
  PLAYBACK_SPEEDS,
  QUALITY_LABELS,
  REGION_LABELS,
} from '../utils/playerEngine';
import {
  ACCENT_OPTIONS,
  saveThemePrefs,
  useThemePrefs,
  type AccentTheme,
  type SurfaceMode,
  type ThemePreferences,
  type WallpaperStyle,
} from '../utils/themePrefs';
import { LiveWallpaper } from './LiveWallpaper';
import {
  formatCacheBytes,
  formatClearCacheSummary,
  measureCacheSnapshot,
  type CacheSnapshot,
  type ClearCacheOptions,
  type ClearCacheSummary,
} from '../utils/appReset';
import { getMusicApiMemoryCacheStats } from '../utils/musicApi';
import {
  ASSISTANT_SHORTCUT_PRESETS,
  type AssistantIntent,
} from '../utils/assistantLinks';

type AuthTab = 'signin' | 'register' | 'reset';

function formatSyncTimestamp(ts: number | null): string {
  if (!ts) return 'Not synced yet';
  const diffSec = Math.max(0, Math.round((Date.now() - ts) / 1000));
  if (diffSec < 15) return 'Just now';
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.round(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

const WALLPAPER_STYLE_OPTIONS: Array<{ id: WallpaperStyle; label: string; hint: string }> = [
  { id: 'vivid', label: 'Vivid', hint: 'Bright & clear' },
  { id: 'balanced', label: 'Balanced', hint: 'Soft contrast' },
  { id: 'subtle', label: 'Subtle', hint: 'Calm glow' },
  { id: 'off', label: 'Off', hint: 'Solid dark' },
];

const EQ_OPTIONS: Array<{ id: EqPreset; label: string }> = [
  { id: 'flat', label: 'Flat' },
  { id: 'bass', label: 'Bass Boost' },
  { id: 'vocal', label: 'Vocal' },
  { id: 'latenight', label: 'Late Night' },
];

const QUALITY_OPTIONS: AudioQuality[] = ['auto', '320kbps', '160kbps', '96kbps'];

export interface ProfileViewProps {
  mode: 'profile' | 'settings';
  displayName: string;
  region: MusicRegion;
  preferredLanguages: MusicLanguage[];
  favoriteArtists: string[];
  preferredMoods: string[];
  totalPlays: number;
  uniqueTracks: number;
  likedCount: number;
  user: User | null;
  isOnline: boolean;
  syncState: CloudSyncState;
  lastSyncedAtMs: number | null;
  pendingQueueCount: number;
  syncError: string;
  backups: LocalBackupEntry[];
  eqPreset: EqPreset;
  onChangeEqPreset: (preset: EqPreset) => void;
  sleepMinutesLeft: number | null;
  onSetSleepTimer: (minutes: number | null) => void;
  quality: AudioQuality;
  onChangeQuality: (quality: AudioQuality) => void;
  playbackRate?: number;
  onChangePlaybackRate?: (rate: number) => void;
  crossfadeSeconds?: number;
  onChangeCrossfadeSeconds?: (seconds: number) => void;
  preservesPitch?: boolean;
  onTogglePreservesPitch?: () => void;
  autoRadioEnabled: boolean;
  onToggleAutoRadio: () => void;
  statsSummary?: ListeningStatsSummary;
  onOpenArtistName?: (artistName: string) => void;
  onPlayTrack?: (track: Track) => void;
  onManualSync: () => Promise<void>;
  onCreateBackup: () => void;
  onRestoreBackup: (backupId: string) => void;
  onReviewMigration?: () => void;
  onOpenSettings: () => void;
  onBackToProfile: () => void;
  onOpenPersonalise: () => void;
  onOpenDownloads: () => void;
  onClearCache?: (options?: ClearCacheOptions) => Promise<ClearCacheSummary | void> | void;
  onResetEverything?: () => Promise<void> | void;
  onRunAssistantIntent?: (intent: AssistantIntent) => void;
}

export function ProfileView({
  mode,
  displayName,
  region,
  preferredLanguages,
  favoriteArtists,
  preferredMoods,
  totalPlays,
  uniqueTracks,
  likedCount,
  user,
  isOnline,
  syncState,
  lastSyncedAtMs,
  pendingQueueCount,
  syncError,
  backups,
  eqPreset,
  onChangeEqPreset,
  sleepMinutesLeft,
  onSetSleepTimer,
  quality,
  onChangeQuality,
  playbackRate = 1,
  onChangePlaybackRate,
  crossfadeSeconds = 0,
  onChangeCrossfadeSeconds,
  preservesPitch = true,
  onTogglePreservesPitch,
  autoRadioEnabled,
  onToggleAutoRadio,
  statsSummary,
  onOpenArtistName,
  onPlayTrack,
  onManualSync,
  onCreateBackup,
  onRestoreBackup,
  onReviewMigration,
  onOpenSettings,
  onBackToProfile,
  onOpenPersonalise,
  onOpenDownloads,
  onClearCache,
  onResetEverything,
  onRunAssistantIntent,
}: ProfileViewProps) {
  const [copiedShortcutId, setCopiedShortcutId] = useState<string | null>(null);
  const [expandedSection, setExpandedSection] = useState<'none' | 'cloud' | 'backups' | 'reset'>('none');
  const [authTab, setAuthTab] = useState<AuthTab>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [regName, setRegName] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState('');
  const [authNotice, setAuthNotice] = useState('');
  const [confirmRestoreId, setConfirmRestoreId] = useState<string | null>(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [resetBusy, setResetBusy] = useState<'none' | 'cache' | 'all'>('none');
  const [batteryIgnored, setBatteryIgnored] = useState<boolean | null>(null);
  const [batteryBusy, setBatteryBusy] = useState(false);
  const [cacheSnapshot, setCacheSnapshot] = useState<CacheSnapshot | null>(null);
  const [cacheMeasuring, setCacheMeasuring] = useState(false);
  const [clearSearchHistoryOpt, setClearSearchHistoryOpt] = useState(true);
  const [clearHiddenOpt, setClearHiddenOpt] = useState(false);
  const [lastCacheSummary, setLastCacheSummary] = useState<string | null>(null);
  const themePrefs = useThemePrefs();
  const nativeAndroid = isNativeAndroid();

  const refreshCacheStats = async () => {
    if (typeof window === 'undefined') return;
    setCacheMeasuring(true);
    try {
      const snap = await measureCacheSnapshot({
        localStorage: window.localStorage,
        sessionStorage: window.sessionStorage,
        cachesObj: 'caches' in window ? window.caches : null,
        memory: getMusicApiMemoryCacheStats(),
      });
      setCacheSnapshot(snap);
    } finally {
      setCacheMeasuring(false);
    }
  };

  useEffect(() => {
    if (mode === 'settings' || expandedSection === 'reset') {
      void refreshCacheStats();
    }
  }, [mode, expandedSection]);

  const handleClearCacheClick = async () => {
    if (!onClearCache || resetBusy !== 'none') return;
    setResetBusy('cache');
    setLastCacheSummary(null);
    try {
      const summary = await onClearCache({
        includeRecentSearches: clearSearchHistoryOpt,
        includeHidden: clearHiddenOpt,
        includeBrowserCaches: true,
        includeSessionStorage: true,
      });
      if (summary) {
        setLastCacheSummary(formatClearCacheSummary(summary));
      } else {
        setLastCacheSummary('Cache cleared and discovery refreshed.');
      }
      await refreshCacheStats();
    } finally {
      setResetBusy('none');
    }
  };

  const handleConfirmResetAll = async () => {
    if (!onResetEverything || resetBusy !== 'none') return;
    setResetBusy('all');
    try {
      await onResetEverything();
      setConfirmClearAll(false);
      setExpandedSection('none');
    } finally {
      setResetBusy('none');
    }
  };

  const updateTheme = (patch: Partial<ThemePreferences>) => {
    const merged: ThemePreferences = { ...themePrefs, ...patch };
    if (patch.wallpaperStyle !== undefined) {
      merged.liveWallpaper = patch.wallpaperStyle !== 'off';
    } else if (patch.liveWallpaper !== undefined) {
      merged.wallpaperStyle = patch.liveWallpaper
        ? themePrefs.wallpaperStyle === 'off'
          ? 'vivid'
          : themePrefs.wallpaperStyle
        : 'off';
    }
    saveThemePrefs(merged);
  };

  useEffect(() => {
    if (!nativeAndroid) return;
    let cancelled = false;
    const checkBattery = () => {
      void isBatteryOptimizationIgnored().then((ignored) => {
        if (!cancelled) setBatteryIgnored(ignored);
      });
    };
    checkBattery();
    const onFocus = () => checkBattery();
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onFocus);
    return () => {
      cancelled = true;
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onFocus);
    };
  }, [nativeAndroid]);

  const currentName = user?.displayName || displayName.trim() || 'Listener';
  const initial = currentName.charAt(0).toUpperCase() || 'M';
  const isPasswordProvider = Boolean(
    user?.providerData?.some((p) => p.providerId === 'password')
  );
  const providerLabel = user?.providerData?.some((p) => p.providerId === 'google.com')
    ? 'Google Account'
    : isPasswordProvider
      ? 'Email Account'
      : 'Local Device';

  const syncStatusBadge = (() => {
    if (!user) return { text: 'Local-First', cls: 'bg-[#0d081a]/70 text-zinc-100 border border-white/15' };
    if (!isOnline || syncState === 'offline') {
      return { text: 'Offline · Saved', cls: 'bg-amber-500/20 text-amber-200 border border-amber-400/30' };
    }
    if (syncState === 'syncing') {
      return { text: 'Syncing…', cls: 'bg-[#8B5CF6]/25 text-[#DDD6FE] border border-violet-300/30' };
    }
    if (syncState === 'migration-pending') {
      return { text: 'Merge Review', cls: 'bg-amber-500/20 text-amber-200 border border-amber-400/30' };
    }
    if (syncState === 'error') {
      return { text: 'Sync Paused', cls: 'bg-red-500/20 text-red-200 border border-red-400/30' };
    }
    return { text: 'Cloud Synced', cls: 'bg-[#8B5CF6]/25 text-[#DDD6FE] border border-violet-300/30' };
  })();

  const handleGoogleSignIn = async () => {
    try {
      setAuthLoading(true);
      setAuthError('');
      setAuthNotice('');
      await signInWithGoogle();
    } catch (e: unknown) {
      setAuthError(toFriendlyAuthError(e));
    } finally {
      setAuthLoading(false);
    }
  };

  const handleEmailSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) {
      setAuthError('Enter both your email and password.');
      return;
    }
    try {
      setAuthLoading(true);
      setAuthError('');
      setAuthNotice('');
      await signInWithEmail(email, password);
      setPassword('');
    } catch (err: unknown) {
      setAuthError(toFriendlyAuthError(err));
    } finally {
      setAuthLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) {
      setAuthError('Please enter a valid email address.');
      return;
    }
    if (password.length < 6) {
      setAuthError('Password must be at least 6 characters long.');
      return;
    }
    try {
      setAuthLoading(true);
      setAuthError('');
      setAuthNotice('');
      await registerWithEmail(email, password, regName || displayName);
      setPassword('');
      setAuthNotice('Account created! A verification email has been sent.');
    } catch (err: unknown) {
      setAuthError(toFriendlyAuthError(err));
    } finally {
      setAuthLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) {
      setAuthError('Enter your account email to receive a password reset link.');
      return;
    }
    try {
      setAuthLoading(true);
      setAuthError('');
      setAuthNotice('');
      await resetPassword(email);
      setAuthNotice('Password reset link sent! Check your inbox and spam folder.');
    } catch (err: unknown) {
      setAuthError(toFriendlyAuthError(err));
    } finally {
      setAuthLoading(false);
    }
  };

  if (mode === 'settings') {
    return (
      <div className="mx-auto w-full max-w-2xl space-y-6 pb-12">
        <div className="flex items-center gap-3 pt-1">
          <button
            type="button"
            onClick={onBackToProfile}
            aria-label="Back to profile"
            className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-white/10 bg-[#100b1d] text-zinc-200 transition hover:bg-white/10 hover:text-white"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-white">
              Appearance &amp; Audio
            </h1>
            <p className="text-xs text-zinc-400">
              Live wallpaper, theme mode, equalizer, sleep timer &amp; quality
            </p>
          </div>
        </div>

        {/* Live Wallpaper Preview Card */}
        <section className="overflow-hidden rounded-3xl border border-violet-300/15 bg-[#100b1d]">
          <div
            className="relative isolate h-56 w-full overflow-hidden bg-[var(--bg-shell)] sm:h-64"
            style={{ clipPath: 'inset(0)' }}
          >
            <LiveWallpaper
              surface="preview"
              className="h-full w-full"
              objectPositionClassName="object-[50%_58%]"
            />
            {themePrefs.wallpaperStyle === 'off' && (
              <div className="flex h-full w-full flex-col items-center justify-center bg-[radial-gradient(ellipse_at_top,rgba(139,92,246,0.2),transparent_65%)] text-center">
                <p className="text-sm font-bold text-zinc-200">Live wallpaper is off</p>
                <p className="mt-1 text-xs text-zinc-500">Pick a style below to bring Waguri back</p>
              </div>
            )}
            <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#100b1d] via-[#100b1d]/40 to-transparent px-4 pb-3 pt-10">
              <div className="flex items-end justify-between gap-2">
                <div>
                  <div className="text-sm font-extrabold text-white">Waguri Live Wallpaper</div>
                  <div className="text-[11px] text-zinc-300">
                    Shown across Home, Profile &amp; Now Playing
                  </div>
                </div>
                <span className="rounded-full bg-[#8B5CF6]/30 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#DDD6FE] backdrop-blur-md">
                  {themePrefs.wallpaperStyle}
                </span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 p-3 sm:grid-cols-4">
            {WALLPAPER_STYLE_OPTIONS.map((opt) => {
              const active = themePrefs.wallpaperStyle === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => updateTheme({ wallpaperStyle: opt.id })}
                  className={`min-h-14 rounded-xl px-2.5 py-2.5 text-center transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-300 ${
                    active
                      ? 'musickk-glow-btn'
                      : 'bg-black/35 text-zinc-300 hover:bg-white/[0.07] hover:text-white'
                  }`}
                >
                  <div className="text-xs font-extrabold">{opt.label}</div>
                  <div className={`text-[10px] ${active ? 'text-white/85' : 'text-zinc-500'}`}>
                    {opt.hint}
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Theme & Accent */}
        <section className="space-y-2">
          <h2 className="px-1 text-xs font-bold uppercase tracking-wider text-zinc-500">
            Appearance
          </h2>
          <div className="divide-y divide-white/[0.06] overflow-hidden rounded-2xl border border-violet-300/12 bg-[#100b1d]">
            <div className="flex items-center justify-between gap-3 px-4 py-3.5">
              <div className="flex items-center gap-3">
                <Palette className="h-4 w-4 text-[#A78BFA]" />
                <span className="text-sm font-semibold text-white">Surface Mode</span>
              </div>
              <div className="inline-flex rounded-xl bg-black/45 p-0.5 text-xs font-bold">
                {(['dark', 'oled'] as SurfaceMode[]).map((surface) => (
                  <button
                    key={surface}
                    type="button"
                    aria-pressed={themePrefs.surface === surface}
                    onClick={() => updateTheme({ surface })}
                    className={`min-h-11 min-w-[76px] rounded-lg px-3 py-2 transition-colors ${
                      themePrefs.surface === surface
                        ? 'musickk-glow-btn'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    {surface === 'oled' ? 'AMOLED' : 'Midnight'}
                  </button>
                ))}
              </div>
            </div>

            <div className="px-4 py-3.5">
              <div className="mb-2.5 flex items-center justify-between">
                <span className="text-sm font-semibold text-white">Accent Color</span>
                <span className="text-xs font-semibold capitalize text-[#A78BFA]">
                  {themePrefs.accent}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                {ACCENT_OPTIONS.map((opt) => {
                  const active = themePrefs.accent === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      aria-label={`${opt.label} accent theme`}
                      aria-pressed={active}
                      onClick={() => updateTheme({ accent: opt.id as AccentTheme })}
                      className={`grid h-11 w-11 place-items-center rounded-full border-2 transition-transform active:scale-95 ${
                        active ? 'scale-105 border-white' : 'border-transparent'
                      }`}
                      style={{ backgroundColor: opt.hex }}
                    >
                      {active && <Check className="h-4 w-4 text-white drop-shadow" />}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        {/* Playback & Audio Controls (moved out of crowded mobile header popups) */}
        <section className="space-y-2">
          <h2 className="px-1 text-xs font-bold uppercase tracking-wider text-zinc-500">
            Playback &amp; Audio
          </h2>
          <div className="divide-y divide-white/[0.06] overflow-hidden rounded-2xl border border-violet-300/12 bg-[#100b1d]">
            <div className="px-4 py-3.5">
              <div className="mb-2.5 flex items-center gap-2 text-sm font-semibold text-white">
                <SlidersHorizontal className="h-4 w-4 text-[#A78BFA]" />
                Equalizer
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {EQ_OPTIONS.map((opt) => {
                  const active = eqPreset === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => onChangeEqPreset(opt.id)}
                      className={`rounded-xl px-3 py-2 text-xs font-bold transition ${
                        active
                          ? 'musickk-glow-btn'
                          : 'bg-black/35 text-zinc-300 hover:bg-white/[0.07] hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="px-4 py-3.5">
              <div className="mb-2.5 flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-sm font-semibold text-white">
                  <Moon className="h-4 w-4 text-[#A78BFA]" />
                  Sleep Timer
                </span>
                {sleepMinutesLeft !== null && (
                  <span className="font-mono-num text-xs font-bold text-[#DDD6FE]">
                    {sleepMinutesLeft}m left
                  </span>
                )}
              </div>
              <div className="grid grid-cols-4 gap-2">
                {[null, 15, 30, 45].map((mins) => {
                  const active = sleepMinutesLeft === mins;
                  return (
                    <button
                      key={String(mins)}
                      type="button"
                      aria-pressed={active}
                      onClick={() => onSetSleepTimer(mins)}
                      className={`rounded-xl px-3 py-2 font-mono-num text-xs font-bold transition ${
                        active
                          ? 'musickk-glow-btn'
                          : 'bg-black/35 text-zinc-300 hover:bg-white/[0.07] hover:text-white'
                      }`}
                    >
                      {mins === null ? 'Off' : `${mins}m`}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="px-4 py-3.5">
              <div className="mb-2.5 flex items-center gap-2 text-sm font-semibold text-white">
                <Volume2 className="h-4 w-4 text-[#A78BFA]" />
                Streaming Quality
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {QUALITY_OPTIONS.map((q) => {
                  const active = quality === q;
                  return (
                    <button
                      key={q}
                      type="button"
                      aria-pressed={active}
                      onClick={() => onChangeQuality(q)}
                      className={`rounded-xl px-3 py-2 text-xs font-bold transition ${
                        active
                          ? 'musickk-glow-btn'
                          : 'bg-black/35 text-zinc-300 hover:bg-white/[0.07] hover:text-white'
                      }`}
                    >
                      {QUALITY_LABELS[q]}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 px-4 py-3.5">
              <div className="flex items-center gap-3">
                <Radio className="h-4 w-4 text-[#A78BFA]" />
                <div>
                  <div className="text-sm font-semibold text-white">Auto Radio</div>
                  <div className="text-xs text-zinc-400">
                    Keep playing similar songs when your queue ends
                  </div>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={autoRadioEnabled}
                aria-label="Toggle Auto Radio"
                onClick={onToggleAutoRadio}
                className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
                  autoRadioEnabled ? 'bg-[#8B5CF6]' : 'bg-white/15'
                }`}
              >
                <span
                  className={`absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${
                    autoRadioEnabled ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            {onChangeCrossfadeSeconds && (
              <div className="px-4 py-3.5">
                <div className="mb-2.5 flex items-center justify-between">
                  <span className="inline-flex items-center gap-2 text-sm font-semibold text-white">
                    <Waves className="h-4 w-4 text-[#A78BFA]" />
                    Smooth Crossfade
                  </span>
                  <span className="font-mono-num text-xs font-bold text-[#DDD6FE]">
                    {crossfadeSeconds === 0 ? 'Off' : `${crossfadeSeconds}s`}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {CROSSFADE_SECONDS_OPTIONS.map((sec) => {
                    const active = crossfadeSeconds === sec;
                    return (
                      <button
                        key={sec}
                        type="button"
                        aria-pressed={active}
                        onClick={() => onChangeCrossfadeSeconds(sec)}
                        className={`rounded-xl px-3 py-2 font-mono-num text-xs font-bold transition ${
                          active
                            ? 'musickk-glow-btn'
                            : 'bg-black/35 text-zinc-300 hover:bg-white/[0.07] hover:text-white'
                        }`}
                      >
                        {sec === 0 ? 'Off' : `${sec}s`}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {onChangePlaybackRate && (
              <div className="px-4 py-3.5">
                <div className="mb-2.5 flex items-center justify-between">
                  <span className="inline-flex items-center gap-2 text-sm font-semibold text-white">
                    <Gauge className="h-4 w-4 text-[#A78BFA]" />
                    Playback Speed
                  </span>
                  <span className="font-mono-num text-xs font-bold text-[#DDD6FE]">
                    {playbackRate}x
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-2">
                  {PLAYBACK_SPEEDS.map((speed) => {
                    const active = playbackRate === speed;
                    return (
                      <button
                        key={speed}
                        type="button"
                        aria-pressed={active}
                        onClick={() => onChangePlaybackRate(speed)}
                        className={`rounded-xl px-3 py-2 font-mono-num text-xs font-bold transition ${
                          active
                            ? 'musickk-glow-btn'
                            : 'bg-black/35 text-zinc-300 hover:bg-white/[0.07] hover:text-white'
                        }`}
                      >
                        {speed}x
                      </button>
                    );
                  })}
                </div>
                {onTogglePreservesPitch && (
                  <div className="mt-3 flex items-center justify-between gap-3 pt-1">
                    <div>
                      <div className="text-xs font-semibold text-zinc-200">Keep Vocal Pitch</div>
                      <div className="text-[11px] text-zinc-400">
                        Prevent chipmunk/slowed pitch shift at custom speeds
                      </div>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={preservesPitch}
                      aria-label="Toggle vocal pitch preservation"
                      onClick={onTogglePreservesPitch}
                      className={`relative h-5 w-10 shrink-0 rounded-full transition-colors ${
                        preservesPitch ? 'bg-[#8B5CF6]' : 'bg-white/15'
                      }`}
                    >
                      <span
                        className={`absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform ${
                          preservesPitch ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>
                )}
              </div>
            )}

            {nativeAndroid && (
              <div className="flex items-center justify-between gap-3 px-4 py-3.5">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 text-sm font-semibold text-white">
                    <BatteryCharging className="h-4 w-4 text-[#A78BFA]" />
                    Background Playback
                  </div>
                  <p className="mt-0.5 text-xs text-zinc-400">
                    {batteryIgnored
                      ? 'Unrestricted battery active for screen-off audio.'
                      : 'Allow unrestricted mode so Android never stops music.'}
                  </p>
                </div>
                {batteryIgnored ? (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#8B5CF6]/20 px-2.5 py-1 text-[11px] font-bold text-[#DDD6FE]">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Active
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={batteryBusy}
                    onClick={async () => {
                      setBatteryBusy(true);
                      try {
                        await requestBatteryOptimizationExemption();
                        const ignored = await isBatteryOptimizationIgnored();
                        setBatteryIgnored(ignored);
                      } finally {
                        setBatteryBusy(false);
                      }
                    }}
                    className="musickk-glow-btn shrink-0 rounded-full px-3.5 py-1.5 text-xs font-bold disabled:opacity-50"
                  >
                    {batteryBusy ? 'Opening…' : 'Enable'}
                  </button>
                )}
              </div>
            )}
          </div>
        </section>

        <section className="space-y-2">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-500">
              Voice &amp; Assistant Commands
            </h2>
            <span className="text-[11px] font-semibold text-[#A78BFA]">0 AI credits</span>
          </div>
          <div className="overflow-hidden rounded-2xl border border-violet-300/12 bg-[#100b1d]">
            <div className="border-b border-white/[0.06] px-4 py-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <Mic className="h-4 w-4 text-[#A78BFA]" />
                Google Assistant, Gemini &amp; Shortcuts
              </div>
              <p className="mt-1 text-xs leading-relaxed text-zinc-400">
                Works directly through Android App Actions, <code className="rounded bg-white/[0.07] px-1 py-0.5 text-[11px] text-zinc-200">musickk://</code> deep links, and installed app shortcuts — no Gemini API quota used.
              </p>
            </div>
            <div className="divide-y divide-white/[0.06]">
              {ASSISTANT_SHORTCUT_PRESETS.map((preset) => (
                <div
                  key={preset.id}
                  className="flex flex-wrap items-center justify-between gap-2 px-4 py-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-bold text-white">{preset.title}</div>
                    <div className="truncate text-[11px] text-zinc-400">&ldquo;{preset.phrase}&rdquo;</div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(preset.deepLink).catch(() => {});
                        setCopiedShortcutId(preset.id);
                        window.setTimeout(() => {
                          setCopiedShortcutId((prev) => (prev === preset.id ? null : prev));
                        }, 1600);
                      }}
                      className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.05] px-2.5 py-1 text-[11px] font-semibold text-zinc-200 transition hover:bg-white/[0.1]"
                    >
                      {copiedShortcutId === preset.id ? (
                        <Check className="h-3 w-3 text-[#A78BFA]" />
                      ) : (
                        <Copy className="h-3 w-3" />
                      )}
                      {copiedShortcutId === preset.id ? 'Copied' : 'Link'}
                    </button>
                    {onRunAssistantIntent && (
                      <button
                        type="button"
                        onClick={() => onRunAssistantIntent(preset.intent)}
                        className="inline-flex items-center gap-1 rounded-full bg-[#8B5CF6]/20 px-2.5 py-1 text-[11px] font-bold text-[#DDD6FE] transition hover:bg-[#8B5CF6]/35"
                      >
                        <Play className="h-3 w-3" />
                        Run
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {(onClearCache || onResetEverything) && (
          <section>
            <h2 className="mb-2 px-1 text-xs font-bold uppercase tracking-wider text-zinc-500">
              Data &amp; Reset
            </h2>
            <div className="divide-y divide-white/[0.06] overflow-hidden rounded-2xl border border-violet-300/12 bg-[#100b1d]">
              {onClearCache && (
                <div className="space-y-3 px-4 py-3.5">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex min-w-0 flex-1 items-start gap-3">
                      <RotateCcw className="mt-0.5 h-4 w-4 shrink-0 text-[#A78BFA]" />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-white">Clear Cache &amp; Refresh</span>
                          {cacheSnapshot && (
                            <span className="rounded-md bg-white/[0.08] px-1.5 py-0.5 font-mono-num text-[10px] font-bold text-[#DDD6FE]">
                              {cacheSnapshot.totalEntries} {cacheSnapshot.totalEntries === 1 ? 'item' : 'items'} · {formatCacheBytes(cacheSnapshot.totalBytes)}
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 text-xs text-zinc-400">
                          Clears discovery cache, AI tags, stream cache, session &amp; album art — keeps your library &amp; offline songs
                        </div>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center justify-end gap-1.5">
                      <button
                        type="button"
                        disabled={cacheMeasuring || resetBusy !== 'none'}
                        onClick={() => void refreshCacheStats()}
                        aria-label="Recalculate cache size"
                        title="Recalculate cache size"
                        className="grid h-8 w-8 place-items-center rounded-full bg-white/[0.06] text-zinc-300 transition hover:bg-white/[0.14] hover:text-white disabled:opacity-45"
                      >
                        <RefreshCw className={`h-3.5 w-3.5 ${cacheMeasuring ? 'animate-spin' : ''}`} />
                      </button>
                      <button
                        type="button"
                        disabled={resetBusy !== 'none'}
                        onClick={() => void handleClearCacheClick()}
                        className="shrink-0 rounded-full bg-[#8B5CF6]/25 px-3.5 py-1.5 text-xs font-bold text-[#EDE9FE] ring-1 ring-violet-400/35 transition hover:bg-[#8B5CF6]/40 disabled:opacity-50"
                      >
                        {resetBusy === 'cache' ? 'Clearing…' : 'Clear Cache'}
                      </button>
                    </div>
                  </div>

                  {cacheSnapshot && (() => {
                    const discKeys = cacheSnapshot.discovery.count + cacheSnapshot.aiMeta.count;
                    const discBytes = cacheSnapshot.discovery.bytes + cacheSnapshot.aiMeta.bytes;
                    return (
                      <div className="grid grid-cols-2 gap-2 text-[11px] sm:grid-cols-4">
                        <div className="rounded-xl border border-white/[0.05] bg-black/30 px-2.5 py-2">
                          <div className="text-zinc-500">Discovery &amp; AI</div>
                          <div className="mt-0.5 font-mono-num font-bold text-zinc-200">
                            {discKeys} {discKeys === 1 ? 'key' : 'keys'} · {formatCacheBytes(discBytes)}
                          </div>
                        </div>
                        <div className="rounded-xl border border-white/[0.05] bg-black/30 px-2.5 py-2">
                          <div className="text-zinc-500">Search History</div>
                          <div className="mt-0.5 font-mono-num font-bold text-zinc-200">
                            {cacheSnapshot.searchHistory.count}{' '}
                            {cacheSnapshot.searchHistory.count === 1 ? 'item' : 'items'} ·{' '}
                            {formatCacheBytes(cacheSnapshot.searchHistory.bytes)}
                          </div>
                        </div>
                        <div className="rounded-xl border border-white/[0.05] bg-black/30 px-2.5 py-2">
                          <div className="text-zinc-500">Stream Memory</div>
                          <div className="mt-0.5 font-mono-num font-bold text-zinc-200">
                            {cacheSnapshot.memory.resolvedStreams + cacheSnapshot.memory.failedBlocks} cached
                          </div>
                        </div>
                        <div className="rounded-xl border border-white/[0.05] bg-black/30 px-2.5 py-2">
                          <div className="text-zinc-500">Art &amp; Fonts</div>
                          <div className="mt-0.5 font-mono-num font-bold text-zinc-200">
                            {cacheSnapshot.browser.entries}{' '}
                            {cacheSnapshot.browser.entries === 1 ? 'item' : 'items'}
                            {cacheSnapshot.browser.bytes > 0
                              ? ` · ${formatCacheBytes(cacheSnapshot.browser.bytes)}`
                              : ''}
                          </div>
                        </div>
                      </div>
                    );
                  })()}

                  <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[11px] text-zinc-300">
                    <label className="inline-flex cursor-pointer items-center gap-2">
                      <input
                        type="checkbox"
                        checked={clearSearchHistoryOpt}
                        onChange={(e) => setClearSearchHistoryOpt(e.target.checked)}
                        className="h-3.5 w-3.5 accent-[#8B5CF6]"
                      />
                      <span>Clear recent search history</span>
                    </label>
                    <label className="inline-flex cursor-pointer items-center gap-2">
                      <input
                        type="checkbox"
                        checked={clearHiddenOpt}
                        onChange={(e) => setClearHiddenOpt(e.target.checked)}
                        className="h-3.5 w-3.5 accent-[#8B5CF6]"
                      />
                      <span>
                        Reset hidden Discover tracks
                        {cacheSnapshot && cacheSnapshot.hiddenTracks.count > 0
                          ? ` (${cacheSnapshot.hiddenTracks.count} hidden)`
                          : ''}
                      </span>
                    </label>
                  </div>

                  {lastCacheSummary && (
                    <div
                      role="status"
                      className="space-y-1 rounded-xl border border-emerald-400/20 bg-emerald-500/10 px-3 py-2 text-[11px] text-emerald-200"
                    >
                      <div className="flex items-center gap-2 font-semibold">
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                        <span>{lastCacheSummary}</span>
                      </div>
                      {lastCacheSummary.includes('fresh mixes loaded') && (
                        <div className="pl-5 text-[10px] text-emerald-200/80">
                          Discovery &amp; AI now reflects the freshly reloaded catalog.
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {onResetEverything && (
                <div className="px-4 py-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <Trash2 className="h-4 w-4 shrink-0 text-rose-400" />
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-white">Clear Everything &amp; Reset</div>
                        <div className="text-xs text-zinc-400">
                          Reset playlists, likes, history, taste, offline downloads &amp; caches
                        </div>
                      </div>
                    </div>
                    {!confirmClearAll ? (
                      <button
                        type="button"
                        disabled={resetBusy !== 'none'}
                        onClick={() => setConfirmClearAll(true)}
                        className="shrink-0 rounded-full border border-rose-400/35 bg-rose-500/15 px-3.5 py-1.5 text-xs font-bold text-rose-200 transition hover:bg-rose-500/25 disabled:opacity-50"
                      >
                        Clear Everything
                      </button>
                    ) : (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={resetBusy !== 'none'}
                          onClick={() => setConfirmClearAll(false)}
                          className="rounded-full bg-white/10 px-3 py-1.5 text-xs font-bold text-zinc-200 hover:bg-white/20 disabled:opacity-50"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={resetBusy !== 'none'}
                          onClick={() => void handleConfirmResetAll()}
                          className="rounded-full bg-rose-500 px-3.5 py-1.5 text-xs font-extrabold text-white hover:bg-rose-400 disabled:opacity-50"
                        >
                          {resetBusy === 'all' ? 'Resetting…' : 'Confirm Reset'}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </section>
        )}
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-2xl space-y-5 pb-12">
      {/* Full-bleed Waguri Live Wallpaper Identity Hero */}
      <section
        className="relative isolate -mx-4 -mt-2 overflow-hidden bg-[var(--bg-shell)] sm:mx-0 sm:mt-0 sm:rounded-3xl"
        style={{ clipPath: 'inset(0)' }}
      >
        <div className="pointer-events-none absolute inset-0 overflow-hidden bg-[var(--bg-shell)]" aria-hidden="true">
          <LiveWallpaper
            surface="hero"
            className="h-full w-full"
            objectPositionClassName="object-[50%_58%]"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[var(--bg-shell)]/88 via-[var(--bg-shell)]/48 to-[var(--bg-shell)]/18" />
          <div className="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-[var(--bg-shell)] via-[var(--bg-shell)]/55 to-transparent" />
        </div>

        <div className="relative z-10 flex min-h-[260px] flex-col justify-between p-5 sm:min-h-[280px] sm:p-6">
          <div className="flex items-center justify-between gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold backdrop-blur-md ${syncStatusBadge.cls}`}
            >
              {user ? (
                isOnline ? (
                  <Cloud className="h-3.5 w-3.5" />
                ) : (
                  <CloudOff className="h-3.5 w-3.5" />
                )
              ) : (
                <ShieldCheck className="h-3.5 w-3.5" />
              )}
              {syncStatusBadge.text}
            </span>
          </div>

          <div className="flex items-end gap-4 pt-12">
            {user?.photoURL ? (
              <img
                src={user.photoURL}
                alt={currentName}
                className="h-16 w-16 shrink-0 rounded-full border-2 border-violet-300/60 object-cover shadow-2xl"
              />
            ) : (
              <div className="musickk-glow-btn grid h-16 w-16 shrink-0 place-items-center rounded-full border-2 border-white/25 text-2xl font-black">
                {initial}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <h1 className="truncate text-2xl font-extrabold text-white drop-shadow-[0_3px_14px_rgba(0,0,0,0.85)] sm:text-3xl">
                {currentName}
              </h1>
              <p className="truncate text-xs font-medium text-white/85 drop-shadow">
                {user?.email || `${providerLabel} · ${REGION_LABELS[region]}`}
              </p>
              <p className="mt-1 font-mono-num text-[11px] font-bold text-[#DDD6FE] drop-shadow">
                {totalPlays} {totalPlays === 1 ? 'play' : 'plays'} · {likedCount} liked · {uniqueTracks} {uniqueTracks === 1 ? 'track' : 'tracks'}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Listening Recap & Top Artists / Tracks */}
      {statsSummary && (
        <section
          aria-label="Listening recap"
          className="space-y-4 rounded-2xl border border-violet-300/12 bg-[#100b1d] p-4 sm:p-5"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="grid h-8 w-8 place-items-center rounded-xl bg-[#8B5CF6]/20 text-[#A78BFA]">
                <BarChart3 className="h-4 w-4" />
              </span>
              <div>
                <h2 className="text-sm font-extrabold text-white">Your Listening Recap</h2>
                <p className="text-[11px] text-zinc-400">
                  Live stats from your local and synced listening history
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <div className="rounded-xl border border-white/[0.06] bg-black/30 px-3 py-2.5">
              <div className="font-mono-num text-lg font-extrabold text-white">
                {statsSummary.estimatedMinutes}m
              </div>
              <div className="text-[11px] text-zinc-400">Listening time</div>
            </div>
            <div className="rounded-xl border border-white/[0.06] bg-black/30 px-3 py-2.5">
              <div className="font-mono-num text-lg font-extrabold text-[#DDD6FE]">
                {statsSummary.totalPlays}
              </div>
              <div className="text-[11px] text-zinc-400">Total plays</div>
            </div>
            <div className="rounded-xl border border-white/[0.06] bg-black/30 px-3 py-2.5">
              <div className="font-mono-num text-lg font-extrabold text-white">
                {statsSummary.playlistCount}
              </div>
              <div className="text-[11px] text-zinc-400">Playlists</div>
            </div>
          </div>

          {statsSummary.topLanguages.length > 0 && (
            <div>
              <div className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                Top Languages
              </div>
              <div className="flex flex-wrap gap-1.5">
                {statsSummary.topLanguages.map((lang) => (
                  <span
                    key={lang.language}
                    className="rounded-full border border-violet-300/20 bg-[#8B5CF6]/15 px-2.5 py-0.5 text-[11px] font-bold text-[#DDD6FE]"
                  >
                    {lang.language} · {lang.percentage}%
                  </span>
                ))}
              </div>
            </div>
          )}

          {statsSummary.topArtists.length > 0 ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                  Top Artists
                </div>
                <div className="space-y-1.5">
                  {statsSummary.topArtists.slice(0, 4).map((artist, idx) => (
                    <button
                      key={artist.name}
                      type="button"
                      onClick={() => onOpenArtistName?.(artist.name)}
                      className="flex w-full items-center gap-2.5 rounded-xl bg-black/25 px-2.5 py-1.5 text-left transition hover:bg-white/[0.06]"
                    >
                      <span className="w-4 font-mono-num text-[11px] font-bold text-zinc-500">
                        {idx + 1}
                      </span>
                      <CoverImage
                        src={artist.image}
                        alt={artist.name}
                        className="h-8 w-8 shrink-0 rounded-full object-cover"
                      />
                      <span className="min-w-0 flex-1 truncate text-xs font-bold text-white">
                        {artist.name}
                      </span>
                      <span className="font-mono-num text-[10px] text-zinc-400">
                        {artist.plays} {artist.plays === 1 ? 'play' : 'plays'}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              {statsSummary.topTracks.length > 0 && (
                <div>
                  <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                    Most Played Songs
                  </div>
                  <div className="space-y-1.5">
                    {statsSummary.topTracks.slice(0, 4).map((item) => (
                      <button
                        key={item.track.id}
                        type="button"
                        onClick={() => onPlayTrack?.(item.track)}
                        className="group flex w-full items-center gap-2.5 rounded-xl bg-black/25 px-2.5 py-1.5 text-left transition hover:bg-white/[0.06]"
                      >
                        <CoverImage
                          src={item.track.image}
                          alt={item.displayTitle}
                          className="h-8 w-8 shrink-0 rounded-lg object-cover"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-xs font-bold text-white">
                            {item.displayTitle}
                          </div>
                          <div className="truncate text-[10px] text-zinc-400">
                            {item.displayArtist}
                          </div>
                        </div>
                        <span className="font-mono-num text-[10px] text-zinc-400 group-hover:hidden">
                          {item.plays}x
                        </span>
                        <Play className="hidden h-3.5 w-3.5 shrink-0 fill-current text-[#A78BFA] group-hover:block" />
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <p className="rounded-xl bg-black/25 px-3 py-2.5 text-xs text-zinc-400">
              Start playing songs to unlock your Top Artists and Most Played Songs recap.
            </p>
          )}
        </section>
      )}

      {/* Main Navigation Rows (Zero Popups) */}
      <section className="overflow-hidden rounded-2xl border border-violet-300/12 bg-[#100b1d]">
        <button
          type="button"
          onClick={onOpenPersonalise}
          className="flex w-full items-center gap-3.5 px-4 py-3.5 text-left transition-colors hover:bg-white/[0.05]"
        >
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#8B5CF6]/20 text-[#A78BFA]">
            <Sparkles className="h-4.5 w-4.5" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-sm font-bold text-white">Personalisation &amp; Taste</div>
            <div className="truncate text-xs text-zinc-400">
              {REGION_LABELS[region]} · {preferredLanguages.length || 'All'} languages · {favoriteArtists.length} artists
            </div>
          </div>
          <ChevronRight className="h-4 w-4 text-zinc-500" />
        </button>

        <div className="mx-4 h-px bg-white/[0.06]" />

        <button
          type="button"
          onClick={onOpenSettings}
          className="flex w-full items-center gap-3.5 px-4 py-3.5 text-left transition-colors hover:bg-white/[0.05]"
        >
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#8B5CF6]/20 text-[#A78BFA]">
            <Palette className="h-4.5 w-4.5" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-sm font-bold text-white">Appearance &amp; Audio</div>
            <div className="truncate text-xs text-zinc-400">
              {themePrefs.surface === 'oled' ? 'AMOLED' : 'Midnight'} · Wallpaper {themePrefs.wallpaperStyle} · EQ {eqPreset}
            </div>
          </div>
          <ChevronRight className="h-4 w-4 text-zinc-500" />
        </button>

        <div className="mx-4 h-px bg-white/[0.06]" />

        <button
          type="button"
          onClick={onOpenDownloads}
          className="flex w-full items-center gap-3.5 px-4 py-3.5 text-left transition-colors hover:bg-white/[0.05]"
        >
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#8B5CF6]/20 text-[#A78BFA]">
            <DownloadGlyph className="h-[18px] w-[18px]" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-sm font-bold text-white">Downloads &amp; Storage</div>
            <div className="truncate text-xs text-zinc-400">
              Offline songs, local audio imports &amp; playlist sync
            </div>
          </div>
          <ChevronRight className="h-4 w-4 text-zinc-500" />
        </button>

        <div className="mx-4 h-px bg-white/[0.06]" />

        <button
          type="button"
          aria-expanded={expandedSection === 'cloud'}
          onClick={() => setExpandedSection((s) => (s === 'cloud' ? 'none' : 'cloud'))}
          className="flex w-full items-center gap-3.5 px-4 py-3.5 text-left transition-colors hover:bg-white/[0.05]"
        >
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#8B5CF6]/20 text-[#A78BFA]">
            <Cloud className="h-4.5 w-4.5" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-sm font-bold text-white">Cloud Sync &amp; Account</div>
            <div className="truncate text-xs text-zinc-400">
              {user
                ? `Last synced: ${formatSyncTimestamp(lastSyncedAtMs)}`
                : 'Sign in to sync playlists, likes & stats'}
            </div>
          </div>
          <ChevronRight
            className={`h-4 w-4 text-zinc-500 transition-transform ${
              expandedSection === 'cloud' ? 'rotate-90 text-[#A78BFA]' : ''
            }`}
          />
        </button>

        {expandedSection === 'cloud' && (
          <div className="border-t border-white/[0.06] bg-black/25 p-4">
            {user ? (
              <div className="space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-white">
                      {user.displayName || currentName}
                    </h3>
                    <p className="truncate text-xs text-zinc-300">{user.email || user.uid}</p>
                    <p className="mt-0.5 text-[11px] text-zinc-400">
                      Last synced:{' '}
                      <span className="font-semibold text-zinc-200">
                        {formatSyncTimestamp(lastSyncedAtMs)}
                      </span>
                      {pendingQueueCount > 0 ? ` · ${pendingQueueCount} queued` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void onManualSync()}
                      disabled={syncState === 'syncing' || !isOnline}
                      className="musickk-glow-btn inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-extrabold disabled:opacity-50"
                    >
                      <RefreshCw
                        className={`h-3.5 w-3.5 ${syncState === 'syncing' ? 'animate-spin' : ''}`}
                      />
                      {syncState === 'syncing' ? 'Syncing' : 'Sync Now'}
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          setAuthLoading(true);
                          setAuthError('');
                          await logOut();
                        } catch (e: unknown) {
                          setAuthError(toFriendlyAuthError(e));
                        } finally {
                          setAuthLoading(false);
                        }
                      }}
                      disabled={authLoading}
                      className="rounded-full bg-white/10 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-white/20 disabled:opacity-50"
                    >
                      Sign Out
                    </button>
                  </div>
                </div>

                {syncState === 'migration-pending' && onReviewMigration && (
                  <div className="flex items-center justify-between gap-2 rounded-xl border border-amber-400/30 bg-amber-500/10 p-2.5 text-xs text-amber-200">
                    <span>Review local vs cloud merge before syncing.</span>
                    <button
                      type="button"
                      onClick={onReviewMigration}
                      className="shrink-0 rounded-full bg-amber-400 px-3 py-1 text-[11px] font-extrabold text-black"
                    >
                      Review Merge
                    </button>
                  </div>
                )}

                {isPasswordProvider && !user.emailVerified && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-black/25 p-2.5 text-[11px] text-zinc-300">
                    <span className="inline-flex items-center gap-1.5">
                      <Mail className="h-3.5 w-3.5 text-amber-300" />
                      Email not verified yet.
                    </span>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          setAuthLoading(true);
                          await resendVerificationEmail();
                          setAuthNotice('Verification email sent!');
                        } catch (err: unknown) {
                          setAuthError(toFriendlyAuthError(err));
                        } finally {
                          setAuthLoading(false);
                        }
                      }}
                      disabled={authLoading || !isOnline}
                      className="font-bold text-[#A78BFA] hover:underline disabled:opacity-50"
                    >
                      Resend verification
                    </button>
                  </div>
                )}

                {!isOnline && (
                  <p className="rounded-xl bg-amber-500/10 px-3 py-2 text-xs text-amber-200" role="status">
                    Offline — changes save locally and sync automatically later.
                  </p>
                )}

                {syncError && (
                  <p className="rounded-xl bg-red-500/10 px-3 py-2 text-xs text-red-300" role="alert">
                    {syncError}
                  </p>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                <button
                  type="button"
                  onClick={() => void handleGoogleSignIn()}
                  disabled={authLoading || !isOnline}
                  className="flex w-full items-center justify-center gap-2 rounded-full bg-white px-4 py-2.5 text-xs font-extrabold text-black hover:bg-zinc-200 disabled:opacity-50"
                >
                  {authLoading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                      <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z" />
                      <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z" />
                      <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z" />
                      <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z" />
                    </svg>
                  )}
                  Continue with Google
                </button>

                <div className="grid grid-cols-3 gap-1 rounded-xl bg-black/45 p-1 text-[11px] font-bold">
                  {(['signin', 'register', 'reset'] as AuthTab[]).map((tab) => (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => {
                        setAuthTab(tab);
                        setAuthError('');
                        setAuthNotice('');
                      }}
                      className={`rounded-lg py-1.5 transition-colors ${
                        authTab === tab ? 'bg-[#22193a] text-white' : 'text-zinc-400 hover:text-white'
                      }`}
                    >
                      {tab === 'signin' ? 'Sign In' : tab === 'register' ? 'Create' : 'Reset'}
                    </button>
                  ))}
                </div>

                {authTab === 'signin' && (
                  <form onSubmit={handleEmailSignIn} className="space-y-2.5">
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="Email address"
                      aria-label="Sign in email"
                      autoComplete="email"
                      className="w-full rounded-xl border border-white/10 bg-black/40 px-3.5 py-2.5 text-xs text-white placeholder-zinc-500 focus:border-violet-400/60 focus:outline-none"
                    />
                    <input
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Password"
                      aria-label="Sign in password"
                      autoComplete="current-password"
                      className="w-full rounded-xl border border-white/10 bg-black/40 px-3.5 py-2.5 text-xs text-white placeholder-zinc-500 focus:border-violet-400/60 focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={authLoading || !isOnline}
                      className="musickk-glow-btn w-full rounded-full px-4 py-2.5 text-xs font-extrabold disabled:opacity-50"
                    >
                      {authLoading ? 'Signing in…' : 'Sign in with Email'}
                    </button>
                  </form>
                )}

                {authTab === 'register' && (
                  <form onSubmit={handleRegister} className="space-y-2.5">
                    <input
                      type="text"
                      value={regName}
                      onChange={(e) => setRegName(e.target.value)}
                      placeholder="Display name (optional)"
                      aria-label="Display name"
                      maxLength={80}
                      className="w-full rounded-xl border border-white/10 bg-black/40 px-3.5 py-2.5 text-xs text-white placeholder-zinc-500 focus:border-violet-400/60 focus:outline-none"
                    />
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="Email address"
                      aria-label="Registration email"
                      autoComplete="email"
                      className="w-full rounded-xl border border-white/10 bg-black/40 px-3.5 py-2.5 text-xs text-white placeholder-zinc-500 focus:border-violet-400/60 focus:outline-none"
                    />
                    <input
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Password (min 6 characters)"
                      aria-label="Registration password"
                      autoComplete="new-password"
                      className="w-full rounded-xl border border-white/10 bg-black/40 px-3.5 py-2.5 text-xs text-white placeholder-zinc-500 focus:border-violet-400/60 focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={authLoading || !isOnline}
                      className="musickk-glow-btn w-full rounded-full px-4 py-2.5 text-xs font-extrabold disabled:opacity-50"
                    >
                      {authLoading ? 'Creating account…' : 'Create Account & Link Library'}
                    </button>
                  </form>
                )}

                {authTab === 'reset' && (
                  <form onSubmit={handleResetPassword} className="space-y-2.5">
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="Account email address"
                      aria-label="Password reset email"
                      autoComplete="email"
                      className="w-full rounded-xl border border-white/10 bg-black/40 px-3.5 py-2.5 text-xs text-white placeholder-zinc-500 focus:border-violet-400/60 focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={authLoading || !isOnline}
                      className="w-full rounded-full bg-white/12 px-4 py-2.5 text-xs font-extrabold text-white hover:bg-white/20 disabled:opacity-50"
                    >
                      {authLoading ? 'Sending…' : 'Send Reset Link'}
                    </button>
                  </form>
                )}
              </div>
            )}

            {authError && (
              <p className="mt-2.5 rounded-xl bg-red-500/10 px-3 py-2 text-xs text-red-300" role="alert">
                {authError}
              </p>
            )}
            {authNotice && (
              <p className="mt-2.5 rounded-xl bg-[#8B5CF6]/20 px-3 py-2 text-xs text-[#DDD6FE]" role="status">
                {authNotice}
              </p>
            )}
          </div>
        )}

        <div className="mx-4 h-px bg-white/[0.06]" />

        <button
          type="button"
          aria-expanded={expandedSection === 'backups'}
          onClick={() => setExpandedSection((s) => (s === 'backups' ? 'none' : 'backups'))}
          className="flex w-full items-center gap-3.5 px-4 py-3.5 text-left transition-colors hover:bg-white/[0.05]"
        >
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#8B5CF6]/20 text-[#A78BFA]">
            <Archive className="h-4.5 w-4.5" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-sm font-bold text-white">Local Backups</div>
            <div className="truncate text-xs text-zinc-400">
              {backups.length} saved {backups.length === 1 ? 'snapshot' : 'snapshots'} on this device
            </div>
          </div>
          <ChevronRight
            className={`h-4 w-4 text-zinc-500 transition-transform ${
              expandedSection === 'backups' ? 'rotate-90 text-[#A78BFA]' : ''
            }`}
          />
        </button>

        {expandedSection === 'backups' && (
          <div className="space-y-3 border-t border-white/[0.06] bg-black/25 p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-zinc-400">
                Automatic snapshots save before merges and account switches.
              </p>
              <button
                type="button"
                onClick={onCreateBackup}
                className="musickk-glow-btn shrink-0 rounded-full px-3.5 py-1.5 text-xs font-bold"
              >
                Save Backup
              </button>
            </div>
            {backups.length === 0 ? (
              <p className="py-3 text-center text-xs text-zinc-500">
                No local snapshots saved yet.
              </p>
            ) : (
              <div className="space-y-2">
                {backups.map((bak) => (
                  <div
                    key={bak.id}
                    className="flex items-center justify-between gap-2 rounded-xl bg-black/40 p-3 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-zinc-100">{bak.reason}</p>
                      <p className="text-[11px] text-zinc-400">
                        {new Date(bak.createdAtMs).toLocaleString()} · {bak.summary.playlists} playlists · {bak.summary.likedSongs} liked
                      </p>
                    </div>
                    {confirmRestoreId === bak.id ? (
                      <button
                        type="button"
                        onClick={() => {
                          onRestoreBackup(bak.id);
                          setConfirmRestoreId(null);
                        }}
                        className="shrink-0 rounded-full bg-amber-400 px-3 py-1 text-[11px] font-extrabold text-black"
                      >
                        Confirm
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmRestoreId(bak.id)}
                        className="shrink-0 rounded-full bg-white/10 px-3 py-1 text-[11px] font-bold text-white hover:bg-white/20"
                      >
                        Restore
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {(onClearCache || onResetEverything) && (
          <>
            <div className="mx-4 h-px bg-white/[0.06]" />

            <button
              type="button"
              aria-expanded={expandedSection === 'reset'}
              onClick={() => {
                setConfirmClearAll(false);
                setExpandedSection((s) => (s === 'reset' ? 'none' : 'reset'));
              }}
              className="flex w-full items-center gap-3.5 px-4 py-3.5 text-left transition-colors hover:bg-white/[0.05]"
            >
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-rose-500/18 text-rose-300">
                <Trash2 className="h-4.5 w-4.5" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-bold text-white">Reset &amp; Clear Data</div>
                <div className="truncate text-xs text-zinc-400">
                  Clear discovery cache or wipe everything back to a fresh start
                </div>
              </div>
              <ChevronRight
                className={`h-4 w-4 text-zinc-500 transition-transform ${
                  expandedSection === 'reset' ? 'rotate-90 text-rose-300' : ''
                }`}
              />
            </button>

            {expandedSection === 'reset' && (
              <div className="space-y-3 border-t border-white/[0.06] bg-black/25 p-4">
                {onClearCache && (
                  <div className="space-y-2.5 rounded-xl bg-black/35 p-3">
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs font-bold text-white">Clear Cache &amp; Refresh</span>
                          {cacheSnapshot && (
                            <span className="rounded bg-white/[0.08] px-1.5 py-0.5 font-mono-num text-[10px] font-bold text-[#DDD6FE]">
                              {cacheSnapshot.totalEntries} items · {formatCacheBytes(cacheSnapshot.totalBytes)}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-zinc-400">
                          Discovery, AI tags, stream cache &amp; album art (keeps Library &amp; offline songs)
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          disabled={cacheMeasuring || resetBusy !== 'none'}
                          onClick={() => void refreshCacheStats()}
                          aria-label="Recalculate cache size"
                          className="grid h-7 w-7 place-items-center rounded-full bg-white/[0.06] text-zinc-300 hover:bg-white/[0.15] hover:text-white disabled:opacity-45"
                        >
                          <RefreshCw className={`h-3 w-3 ${cacheMeasuring ? 'animate-spin' : ''}`} />
                        </button>
                        <button
                          type="button"
                          disabled={resetBusy !== 'none'}
                          onClick={() => void handleClearCacheClick()}
                          className="shrink-0 rounded-full bg-[#8B5CF6]/25 px-3 py-1.5 text-[11px] font-bold text-[#EDE9FE] hover:bg-[#8B5CF6]/40 disabled:opacity-50"
                        >
                          {resetBusy === 'cache' ? 'Clearing…' : 'Clear Cache'}
                        </button>
                      </div>
                    </div>
                    {lastCacheSummary && (
                      <div className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-300">
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                        <span>{lastCacheSummary}</span>
                      </div>
                    )}
                  </div>
                )}

                {onResetEverything && (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-500/20 bg-rose-500/10 p-3">
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold text-white">Clear Everything &amp; Reset</div>
                      <div className="text-[11px] text-zinc-300">
                        Wipes all playlists, likes, history, taste, downloads &amp; caches
                      </div>
                    </div>
                    {!confirmClearAll ? (
                      <button
                        type="button"
                        disabled={resetBusy !== 'none'}
                        onClick={() => setConfirmClearAll(true)}
                        className="shrink-0 rounded-full bg-rose-500/25 px-3 py-1.5 text-[11px] font-extrabold text-rose-100 hover:bg-rose-500/40 disabled:opacity-50"
                      >
                        Clear Everything
                      </button>
                    ) : (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={resetBusy !== 'none'}
                          onClick={() => setConfirmClearAll(false)}
                          className="rounded-full bg-white/10 px-3 py-1.5 text-[11px] font-bold text-zinc-200 hover:bg-white/20 disabled:opacity-50"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={resetBusy !== 'none'}
                          onClick={() => void handleConfirmResetAll()}
                          className="rounded-full bg-rose-500 px-3 py-1.5 text-[11px] font-extrabold text-white hover:bg-rose-400 disabled:opacity-50"
                        >
                          {resetBusy === 'all' ? 'Resetting…' : 'Confirm Reset'}
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </>
        )}

        <div className="mx-4 h-px bg-white/[0.06]" />

        <div className="flex items-center gap-3.5 px-4 py-3.5">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#8B5CF6]/20 text-[#A78BFA]">
            <Info className="h-4.5 w-4.5" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-sm font-bold text-white">About MusicKK</div>
            <div className="truncate text-xs text-zinc-400">
              Local-first library · Background audio ready
            </div>
          </div>
        </div>
      </section>

      {/* Unboxed Grouped Taste Summary */}
      {(preferredLanguages.length > 0 || favoriteArtists.length > 0 || preferredMoods.length > 0) && (() => {
        const cleanLangs = sanitizeLanguageSelection(preferredLanguages);
        const { genres, moods } = partitionPreferences(preferredMoods);
        const rows = [
          cleanLangs.length ? { label: 'Languages', value: cleanLangs.join(' · ') } : null,
          genres.length ? { label: 'Genres', value: genres.join(' · ') } : null,
          moods.length ? { label: 'Moods', value: moods.join(' · ') } : null,
          favoriteArtists.length ? { label: 'Artists', value: favoriteArtists.slice(0, 6).join(' · ') } : null,
        ].filter((row): row is { label: string; value: string } => Boolean(row));

        if (!rows.length) return null;
        return (
          <section className="border-t border-white/[0.08] px-1 pt-4">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-bold text-white">Your Taste</h2>
              <button
                type="button"
                onClick={onOpenPersonalise}
                className="text-xs font-semibold text-[#C4B5FD] hover:text-white"
              >
                Edit taste
              </button>
            </div>
            <dl className="space-y-2 text-xs">
              {rows.map((row) => (
                <div key={row.label} className="flex flex-col gap-0.5 sm:flex-row sm:gap-3">
                  <dt className="w-24 shrink-0 font-semibold text-zinc-400">{row.label}</dt>
                  <dd className="min-w-0 text-zinc-200">{row.value}</dd>
                </div>
              ))}
            </dl>
          </section>
        );
      })()}
    </div>
  );
}
