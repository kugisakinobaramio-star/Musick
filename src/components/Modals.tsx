import {
  AlertTriangle,
  Archive,
  ArrowLeft,
  BatteryCharging,
  Check,
  CheckCircle2,
  ChevronRight,
  Cloud,
  CloudOff,
  Crosshair,
  Info,
  Loader2,
  Mail,
  Palette,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  UserRound,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { SEED_ARTISTS } from '../data/catalog';
import {
  ALL_CLEAN_LANGUAGES,
  combinePreferences,
  MUSIC_GENRES,
  MUSIC_MOODS,
  partitionPreferences,
  sanitizeLanguageSelection,
  type GenreId,
  type MoodId,
} from '../utils/tasteTaxonomy';
import { formatTrackArtist, formatTrackTitle } from '../utils/trackMetadata';
import { LiveWallpaper } from './LiveWallpaper';
import {
  isBatteryOptimizationIgnored,
  isNativeAndroid,
  requestBatteryOptimizationExemption,
} from '../utils/nativeBackgroundAudio';
import {
  ACCENT_OPTIONS,
  saveThemePrefs,
  useThemePrefs,
  type AccentTheme,
  type SurfaceMode,
  type ThemePreferences,
} from '../utils/themePrefs';
import {
  logOut,
  registerWithEmail,
  resendVerificationEmail,
  resetPassword,
  signInWithEmail,
  signInWithGoogle,
} from '../lib/firebase';
import { toFriendlyAuthError } from '../lib/firebaseErrors';
import type { CloudSyncState, LocalBackupEntry, MigrationDiff, MigrationResolution } from '../lib/syncEngine';
import type {
  CuratedPlaylist,
  MusicLanguage,
  MusicRegion,
  PersonalisationSettings,
  Track,
  VideoResult,
} from '../types/music';
import { isSpotifyLinkOrUri, REGION_LABELS } from '../utils/playerEngine';
import { CoverImage } from './CoverImage';
import { DownloadGlyph } from './DownloadButton';

interface CreatePlaylistModalProps {
  open: boolean;
  defaultName: string;
  queueCount: number;
  onClose: () => void;
  onCreate: (name: string, includeQueue: boolean) => void;
}

export function CreatePlaylistModal({
  open,
  defaultName,
  queueCount,
  onClose,
  onCreate,
}: CreatePlaylistModalProps) {
  const [name, setName] = useState(defaultName);
  const [includeQueue, setIncludeQueue] = useState(queueCount > 0);

  useEffect(() => {
    if (open) {
      setName(defaultName);
      setIncludeQueue(queueCount > 0);
    }
  }, [open, defaultName, queueCount]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Create new playlist"
      className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-black/85 p-2.5 backdrop-blur-sm sm:p-4"
    >
      <div className="w-full max-w-md rounded-xl border border-white/10 bg-[#18181b] p-5 shadow-2xl">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-extrabold text-white">Create Playlist</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-full p-1.5 text-zinc-400 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            const trimmed = name.trim() || defaultName;
            onCreate(trimmed, includeQueue);
            onClose();
          }}
          className="mt-4 space-y-4"
        >
          <div>
            <label
              htmlFor="playlist-name-input"
              className="mb-1.5 block text-xs font-semibold text-zinc-400"
            >
              Playlist Name
            </label>
            <input
              id="playlist-name-input"
              type="text"
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Late Night Mix"
              className="w-full rounded-lg border border-white/10 bg-[#242429] px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 focus:border-[#1DB954] focus:outline-none"
            />
          </div>

          {queueCount > 0 && (
            <label className="flex cursor-pointer items-center gap-2.5 rounded-lg bg-[#202025] px-3 py-2.5 text-xs text-zinc-200">
              <input
                type="checkbox"
                checked={includeQueue}
                onChange={(e) => setIncludeQueue(e.target.checked)}
                className="h-4 w-4 accent-[#1DB954]"
              />
              <span>Include current queue ({queueCount} tracks)</span>
            </label>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="rounded-full px-4 py-2 text-xs font-bold text-zinc-300 hover:text-white"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-full bg-[#1DB954] px-5 py-2 text-xs font-extrabold text-black hover:scale-105 transition-transform"
            >
              Save Playlist
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface AddToPlaylistModalProps {
  track: Track | null;
  playlists: CuratedPlaylist[];
  onClose: () => void;
  onAdd: (playlistId: string, track: Track) => void;
  onCreateAndAdd: (name: string, track: Track) => void;
}

export function AddToPlaylistModal({
  track,
  playlists,
  onClose,
  onAdd,
  onCreateAndAdd,
}: AddToPlaylistModalProps) {
  const [newName, setNewName] = useState('');

  if (!track) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Add track to playlist"
      className="fixed inset-0 z-50 grid place-items-center bg-black/80 p-4 backdrop-blur-xs"
    >
      <div className="w-full max-w-md rounded-xl border border-white/10 bg-[#18181b] p-5 shadow-2xl">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-extrabold text-white">Add to Playlist</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-full p-1.5 text-zinc-400 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-3 flex items-center gap-2.5 rounded-lg bg-[#202025] p-2.5">
          <CoverImage
            src={track.image}
            alt={formatTrackTitle(track.name, track.artist, track.albumName)}
            className="h-10 w-10 rounded object-cover"
          />
          <div className="min-w-0">
            <div className="truncate text-xs font-bold text-white" title={track.name}>
              {formatTrackTitle(track.name, track.artist, track.albumName)}
            </div>
            <div className="truncate text-[11px] text-zinc-400" title={track.artist}>
              {formatTrackArtist(track.artist)}
            </div>
          </div>
        </div>

        <div className="mt-4 max-h-52 space-y-2 overflow-y-auto">
          {playlists.map((pl) => (
            <button
              key={pl.id}
              type="button"
              onClick={() => {
                onAdd(pl.id, track);
                onClose();
              }}
              className="flex w-full items-center justify-between rounded-lg bg-[#202025] px-3.5 py-2.5 text-left transition-colors hover:bg-[#2a2a30]"
            >
              <span className="truncate text-sm font-bold text-white">{pl.name}</span>
              <span className="font-mono-num text-xs text-zinc-400">
                {pl.tracks.length} tracks
              </span>
            </button>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            const trimmed = newName.trim() || `Mix ${playlists.length + 1}`;
            onCreateAndAdd(trimmed, track);
            setNewName('');
            onClose();
          }}
          className="mt-4 flex gap-2 border-t border-white/[0.08] pt-3"
        >
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Or create new playlist..."
            aria-label="New playlist name"
            className="min-w-0 flex-1 rounded-lg border border-white/10 bg-[#242429] px-3 py-2 text-xs text-white placeholder-zinc-500 focus:border-[#1DB954] focus:outline-none"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1 rounded-full bg-[#1DB954] px-3.5 py-2 text-xs font-extrabold text-black"
          >
            <Plus className="h-3.5 w-3.5" />
            Create
          </button>
        </form>
      </div>
    </div>
  );
}

interface SpotifyImportModalProps {
  open: boolean;
  onClose: () => void;
  onImportSpotifyUrl: (url: string) => Promise<{ ok: boolean; error?: string }>;
}

export function SpotifyImportModal({ open, onClose, onImportSpotifyUrl }: SpotifyImportModalProps) {
  const [input, setInput] = useState('');
  const [error, setError] = useState('');
  const [resolving, setResolving] = useState(false);

  if (!open) return null;

  const handleSubmit = async () => {
    const trimmed = input.trim();
    if (!trimmed) {
      setError('Paste a Spotify playlist link first.');
      return;
    }
    if (!isSpotifyLinkOrUri(trimmed) || !/(?:open\.spotify\.com\/playlist\/|spotify:playlist:)/i.test(trimmed)) {
      setError('Please enter a Spotify playlist link, not a track, album or search term.');
      return;
    }
    setResolving(true);
    setError('');
    try {
      const result = await onImportSpotifyUrl(trimmed);
      if (result.ok) {
        setInput('');
        onClose();
      } else {
        setError(result.error || 'Could not import this Spotify playlist.');
      }
    } catch {
      setError('Playlist import failed. Check your connection and try again.');
    } finally {
      setResolving(false);
    }
  };

  return (
    <div role="dialog" aria-modal="true" aria-label="Import Spotify playlist" className="fixed inset-0 z-50 grid place-items-center bg-black/80 p-4 backdrop-blur-xs">
      <div className="w-full max-w-lg rounded-xl border border-white/10 bg-[#18181b] p-5 shadow-2xl">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-extrabold text-white">Import Spotify Playlist</h2>
          <button type="button" onClick={onClose} aria-label="Close modal" disabled={resolving} className="rounded-full p-1.5 text-zinc-400 hover:bg-white/10 hover:text-white disabled:opacity-50">
            <X className="h-4 w-4" />
          </button>
        </div>
        <p className="mt-2 text-xs leading-relaxed text-zinc-400">
          Paste your playlist link to bring its track list into your MusicKK Library. Spotify audio is not copied; MusicKK uses its existing music sources for playback.
        </p>
        <label htmlFor="spotify-import-input" className="sr-only">Spotify playlist link</label>
        <input
          id="spotify-import-input"
          type="url"
          autoFocus
          value={input}
          onChange={(event) => { setInput(event.target.value); setError(''); }}
          onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); void handleSubmit(); } }}
          placeholder="https://open.spotify.com/playlist/..."
          className="mt-3 w-full rounded-lg border border-white/10 bg-[#242429] px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 focus:border-[#1DB954] focus:outline-none"
          disabled={resolving}
        />
        {error && <p role="alert" className="mt-2 text-xs font-medium text-red-400">{error}</p>}
        <div className="mt-4 flex justify-end gap-2">
          <button type="button" onClick={onClose} disabled={resolving} className="rounded-full bg-[#242429] px-4 py-2 text-xs font-bold text-white hover:bg-[#303036] disabled:opacity-50">Cancel</button>
          <button type="button" disabled={resolving || !input.trim()} onClick={() => void handleSubmit()} className="inline-flex items-center gap-1.5 rounded-full bg-[#1DB954] px-4 py-2 text-xs font-extrabold text-black disabled:opacity-60">
            {resolving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            {resolving ? 'Importing playlist…' : 'Import Playlist'}
          </button>
        </div>
      </div>
    </div>
  );
}

interface VideoModalProps {
  open: boolean;
  videos: VideoResult[];
  selectedId: string | null;
  query: string;
  loading: boolean;
  error: string;
  onSearch: (query: string) => void;
  onSelectVideo: (id: string) => void;
  onClose: () => void;
}

export function VideoModal({
  open,
  videos,
  selectedId,
  query,
  loading,
  error,
  onSearch,
  onSelectVideo,
  onClose,
}: VideoModalProps) {
  const [draftQuery, setDraftQuery] = useState(query);

  useEffect(() => {
    if (open) setDraftQuery(query);
  }, [open, query]);

  if (!open) return null;

  const activeVideo = videos.find((v) => v.id === selectedId) || videos[0] || null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Music video player"
      className="fixed inset-0 z-50 grid place-items-center bg-black/90 p-2 backdrop-blur-xs sm:p-4"
    >
      <div className="flex max-h-[96dvh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-white/10 bg-[#18181b] shadow-2xl">
        <div className="flex items-center justify-between gap-3 border-b border-white/[0.08] px-4 py-3">
          <h2 className="truncate text-sm font-extrabold text-white sm:text-base">
            {activeVideo?.title || 'MusicKK Video Search'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close video player"
            className="shrink-0 rounded-full bg-[#242429] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#303036]"
          >
            Close
          </button>
        </div>

        <form
          className="flex gap-2 border-b border-white/[0.08] p-3"
          onSubmit={(event) => {
            event.preventDefault();
            onSearch(draftQuery);
          }}
        >
          <input
            value={draftQuery}
            onChange={(event) => setDraftQuery(event.target.value)}
            placeholder="Search song, artist, music video, live, cover..."
            aria-label="Search music videos"
            className="min-w-0 flex-1 rounded-lg border border-white/10 bg-black/40 px-3 py-2.5 text-sm text-white outline-none placeholder:text-zinc-500 focus:border-[#1DB954]"
          />
          <button
            type="submit"
            disabled={loading || !draftQuery.trim()}
            className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-[#1DB954] px-3 py-2 text-xs font-extrabold text-black disabled:opacity-50 sm:px-4"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
            <span className="hidden sm:inline">{loading ? 'Searching' : 'Search'}</span>
          </button>
        </form>

        <div className="min-h-0 overflow-y-auto">
          <div className="aspect-video w-full bg-black">
            {activeVideo ? (
              <iframe
                key={activeVideo.id}
                title={activeVideo.title}
                src={`https://www.youtube-nocookie.com/embed/${activeVideo.id}?autoplay=1&playsinline=1&rel=0`}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                referrerPolicy="strict-origin-when-cross-origin"
                allowFullScreen
                className="h-full w-full border-0"
              />
            ) : (
              <div className="grid h-full place-items-center px-5 text-center text-sm text-zinc-400">
                {loading ? 'Searching YouTube videos…' : 'Search for a song or artist to start watching'}
              </div>
            )}
          </div>

          {activeVideo && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] px-3 py-2.5">
              <div className="min-w-0">
                <p className="truncate text-xs font-bold text-white">{activeVideo.title}</p>
                <p className="truncate text-[11px] text-zinc-400">{activeVideo.channel}</p>
              </div>
              <a
                href={`https://www.youtube.com/watch?v=${activeVideo.id}`}
                target="_blank"
                rel="noopener noreferrer"
                className="shrink-0 rounded-full bg-white/10 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-white/15"
              >
                Open on YouTube
              </a>
            </div>
          )}

          {error && <p role="status" className="px-4 py-3 text-xs text-amber-300">{error}</p>}
          {videos.length > 0 && (
            <div className="space-y-1 p-2 sm:p-3">
              <p className="px-1 pb-1 text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                Search results · {videos.length}
              </p>
              {videos.map((v) => {
                const active = activeVideo?.id === v.id;
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => onSelectVideo(v.id)}
                    className={`flex w-full items-center gap-3 rounded-lg p-2 text-left transition-colors ${
                      active ? 'bg-white/10' : 'hover:bg-white/[0.05]'
                    }`}
                  >
                    <CoverImage
                      src={v.thumbnail || `https://i.ytimg.com/vi/${v.id}/hqdefault.jpg`}
                      alt={v.title}
                      className="h-12 w-20 shrink-0 rounded object-cover sm:h-14 sm:w-24"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="line-clamp-2 text-xs font-bold text-white">{v.title}</div>
                      <div className="truncate text-[11px] text-zinc-400">
                        {v.channel}{v.dur ? ` · ${v.dur}` : ''}
                      </div>
                    </div>
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#1DB954] px-2.5 py-1.5 text-[10px] font-extrabold text-black">
                      <Play className="h-3 w-3 fill-current" /> Play
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

const ARTIST_PICKER_OPTIONS: Array<{ name: string; image?: string; lang: string }> = [
  ...SEED_ARTISTS.map((a) => ({ name: a.name, image: a.image, lang: a.language || 'Global' })),
  { name: 'Pritam', lang: 'Hindi' },
  { name: 'Shreya Ghoshal', lang: 'Hindi' },
  { name: 'Diljit Dosanjh', lang: 'Punjabi' },
  { name: 'Fujii Kaze', lang: 'Japanese' },
  { name: 'Billie Eilish', lang: 'English' },
  { name: 'Glass Animals', lang: 'English' },
];

const REGION_OPTIONS: MusicRegion[] = ['IN', 'JP', 'US', 'GB', 'GLOBAL'];

function getArtistInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return 'M';
  return parts.length === 1 ? parts[0].slice(0, 2).toUpperCase() : `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

interface PersonaliseModalProps {
  open: boolean;
  initialSettings: PersonalisationSettings;
  detectingLocation: boolean;
  onDetectLocation: () => void;
  onClose: () => void;
  onSave: (settings: PersonalisationSettings) => void;
  onReset: () => void;
}

export function PersonaliseModal({
  open,
  initialSettings,
  detectingLocation,
  onDetectLocation,
  onClose,
  onSave,
  onReset,
}: PersonaliseModalProps) {
  const initialPart = partitionPreferences(initialSettings.preferredMoods);
  const [displayName, setDisplayName] = useState(initialSettings.displayName);
  const [region, setRegion] = useState<MusicRegion>(initialSettings.region);
  const [preferredLanguages, setPreferredLanguages] = useState<MusicLanguage[]>(() =>
    sanitizeLanguageSelection(initialSettings.preferredLanguages)
  );
  const [favoriteArtists, setFavoriteArtists] = useState<string[]>(initialSettings.favoriteArtists);
  const [selectedGenres, setSelectedGenres] = useState<GenreId[]>(initialPart.genres);
  const [selectedMoods, setSelectedMoods] = useState<MoodId[]>(initialPart.moods);
  const [prioritizeLyrics, setPrioritizeLyrics] = useState<boolean>(initialSettings.prioritizeLyrics);
  const [customArtist, setCustomArtist] = useState('');

  useEffect(() => {
    if (open) {
      const part = partitionPreferences(initialSettings.preferredMoods);
      setDisplayName(initialSettings.displayName);
      setRegion(initialSettings.region);
      setPreferredLanguages(sanitizeLanguageSelection(initialSettings.preferredLanguages));
      setFavoriteArtists(initialSettings.favoriteArtists);
      setSelectedGenres(part.genres);
      setSelectedMoods(part.moods);
      setPrioritizeLyrics(initialSettings.prioritizeLyrics);
      setCustomArtist('');
    }
  }, [open, initialSettings]);

  if (!open) return null;

  const toggleLanguage = (lang: MusicLanguage) => {
    setPreferredLanguages((prev) =>
      prev.includes(lang) ? prev.filter((l) => l !== lang) : [...prev, lang]
    );
  };

  const toggleArtist = (artistName: string) => {
    setFavoriteArtists((prev) =>
      prev.includes(artistName) ? prev.filter((a) => a !== artistName) : [...prev, artistName].slice(0, 12)
    );
  };

  const toggleGenre = (genre: GenreId) => {
    setSelectedGenres((prev) =>
      prev.includes(genre) ? prev.filter((g) => g !== genre) : [...prev, genre].slice(0, 6)
    );
  };

  const toggleMood = (mood: MoodId) => {
    setSelectedMoods((prev) =>
      prev.includes(mood) ? prev.filter((m) => m !== mood) : [...prev, mood].slice(0, 6)
    );
  };

  const addCustomArtist = () => {
    const trimmed = customArtist.trim();
    if (!trimmed) return;
    if (!favoriteArtists.some((a) => a.toLowerCase() === trimmed.toLowerCase())) {
      setFavoriteArtists((prev) => [...prev, trimmed].slice(0, 12));
    }
    setCustomArtist('');
  };

  const extraSelectedArtists = favoriteArtists.filter(
    (name) => !ARTIST_PICKER_OPTIONS.some((opt) => opt.name.toLowerCase() === name.toLowerCase())
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Personalise your MusicKK feed"
      className="fixed inset-0 z-50 grid place-items-center bg-black/80 p-4 backdrop-blur-xs"
    >
      <div className="flex max-h-[min(92dvh,900px)] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-violet-300/15 bg-[#100b1d] shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/[0.08] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="grid h-8 w-8 place-items-center rounded-full bg-[#8B5CF6]/20 text-[#C4B5FD]">
              <Sparkles className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-lg font-extrabold text-white">Personalise Taste</h2>
              <p className="text-xs text-zinc-400">
                Separate your languages, genres, moods, and artists
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close personalisation"
            className="rounded-full p-1.5 text-zinc-400 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-4">
          {/* Display Name & Location */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="personalise-name-input"
                className="mb-1.5 block text-xs font-bold text-zinc-300"
              >
                Your Name
              </label>
              <input
                id="personalise-name-input"
                type="text"
                maxLength={32}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Listener"
                className="w-full rounded-xl border border-white/10 bg-[#171128] px-3.5 py-2 text-sm text-white placeholder-zinc-500 focus:border-violet-400 focus:outline-none"
              />
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label htmlFor="personalise-region-select" className="text-xs font-bold text-zinc-300">
                  Location Charts
                </label>
                <button
                  type="button"
                  onClick={onDetectLocation}
                  disabled={detectingLocation}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-[#C4B5FD] hover:underline disabled:opacity-50"
                >
                  <Crosshair className="h-3 w-3" />
                  {detectingLocation ? 'Detecting...' : 'Use GPS'}
                </button>
              </div>
              <select
                id="personalise-region-select"
                value={region}
                onChange={(e) => setRegion(e.target.value as MusicRegion)}
                className="w-full rounded-xl border border-white/10 bg-[#171128] px-3 py-2 text-sm text-white focus:border-violet-400 focus:outline-none"
              >
                {REGION_OPTIONS.map((r) => (
                  <option key={r} value={r}>
                    {REGION_LABELS[r]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Languages */}
          <div>
            <div className="mb-2 flex items-center justify-between gap-3">
              <span className="text-xs font-bold text-zinc-300">Languages</span>
              {preferredLanguages.length > 0 && (
                <button
                  type="button"
                  onClick={() => setPreferredLanguages([])}
                  className="text-[11px] font-semibold text-[#C4B5FD] hover:text-white"
                >
                  Clear all
                </button>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              {ALL_CLEAN_LANGUAGES.map((lang) => {
                const active = preferredLanguages.includes(lang);
                return (
                  <button
                    key={lang}
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggleLanguage(lang)}
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
                      active
                        ? 'border-violet-400/80 bg-[#8B5CF6]/25 text-white'
                        : 'border-white/[0.08] bg-[#171128] text-zinc-300 hover:border-white/20'
                    }`}
                  >
                    {active && <Check className="h-3.5 w-3.5 text-[#C4B5FD]" />}
                    {lang}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Genres */}
          <div>
            <div className="mb-2 text-xs font-bold text-zinc-300">
              Genres ({selectedGenres.length}/6)
            </div>
            <div className="flex flex-wrap gap-2">
              {MUSIC_GENRES.map((genre) => {
                const active = selectedGenres.includes(genre.id);
                return (
                  <button
                    key={genre.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggleGenre(genre.id)}
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
                      active
                        ? 'border-violet-400/80 bg-[#8B5CF6]/25 text-white'
                        : 'border-white/[0.08] bg-[#171128] text-zinc-300 hover:border-white/20'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: genre.accentDot }}
                    />
                    {genre.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Moods */}
          <div>
            <div className="mb-2 text-xs font-bold text-zinc-300">
              Moods ({selectedMoods.length}/6)
            </div>
            <div className="flex flex-wrap gap-2">
              {MUSIC_MOODS.map((mood) => {
                const active = selectedMoods.includes(mood.id);
                return (
                  <button
                    key={mood.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggleMood(mood.id)}
                    className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
                      active
                        ? 'border-white bg-white text-[#0b0714]'
                        : 'border-white/[0.08] bg-[#171128] text-zinc-300 hover:border-white/20'
                    }`}
                  >
                    {mood.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Favorite Artists Visual Grid */}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-bold text-zinc-300">
                Favorite Artists ({favoriteArtists.length}/12)
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
              {ARTIST_PICKER_OPTIONS.map((art) => {
                const selected = favoriteArtists.some(
                  (a) => a.toLowerCase() === art.name.toLowerCase()
                );
                return (
                  <button
                    key={art.name}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => toggleArtist(art.name)}
                    className={`flex items-center gap-2 rounded-xl border p-2 text-left transition-colors ${
                      selected
                        ? 'border-violet-400/80 bg-[#8B5CF6]/20'
                        : 'border-white/[0.06] bg-[#171128] hover:border-white/20'
                    }`}
                  >
                    {art.image ? (
                      <CoverImage
                        src={art.image}
                        alt={art.name}
                        className="h-8 w-8 shrink-0 rounded-full object-cover"
                      />
                    ) : (
                      <span
                        aria-hidden="true"
                        className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-[11px] font-bold ${
                          selected ? 'bg-[#8B5CF6] text-white' : 'bg-white/10 text-zinc-200'
                        }`}
                      >
                        {getArtistInitials(art.name)}
                      </span>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-xs font-bold text-white">{art.name}</div>
                      <div className="truncate text-[10px] text-zinc-400">{art.lang}</div>
                    </div>
                  </button>
                );
              })}
            </div>

            {extraSelectedArtists.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {extraSelectedArtists.map((art) => (
                  <button
                    key={art}
                    type="button"
                    onClick={() => toggleArtist(art)}
                    className="inline-flex items-center gap-1 rounded-full bg-[#8B5CF6]/25 px-2.5 py-1 text-[11px] font-bold text-[#EDE9FE]"
                  >
                    {art}
                    <X className="h-3 w-3" />
                  </button>
                ))}
              </div>
            )}

            <div className="mt-2.5 flex gap-2">
              <input
                type="text"
                value={customArtist}
                onChange={(e) => setCustomArtist(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addCustomArtist();
                  }
                }}
                placeholder="Add another artist (e.g., Ado, Taylor Swift, AR Rahman)..."
                aria-label="Add custom artist"
                className="min-w-0 flex-1 rounded-xl border border-white/10 bg-[#171128] px-3 py-1.5 text-xs text-white placeholder-zinc-500 focus:border-violet-400 focus:outline-none"
              />
              <button
                type="button"
                onClick={addCustomArtist}
                className="inline-flex items-center gap-1 rounded-xl bg-white/10 px-3 py-1.5 text-xs font-bold text-white hover:bg-white/20"
              >
                <Plus className="h-3.5 w-3.5" />
                Add
              </button>
            </div>
          </div>

          {/* Vocal / Lyrics Priority Toggle */}
          <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl bg-[#171128] px-3.5 py-2.5">
            <div>
              <div className="text-xs font-bold text-white">Prioritize Vocal Songs With Lyrics</div>
              <div className="text-[11px] text-zinc-400">
                Demote or hide instrumental, karaoke, and no-lyrics filler tracks
              </div>
            </div>
            <input
              type="checkbox"
              checked={prioritizeLyrics}
              onChange={(e) => setPrioritizeLyrics(e.target.checked)}
              className="h-4 w-4 accent-[#8B5CF6]"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.08] px-5 py-3.5">
          <button
            type="button"
            onClick={() => {
              onReset();
              onClose();
            }}
            className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold text-zinc-400 hover:bg-white/[0.06] hover:text-white"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Taste
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-full px-4 py-2 text-xs font-bold text-zinc-300 hover:text-white"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                onSave({
                  displayName: displayName.trim() || 'Listener',
                  region,
                  preferredLanguages: sanitizeLanguageSelection(preferredLanguages),
                  favoriteArtists,
                  preferredMoods: combinePreferences(selectedGenres, selectedMoods),
                  prioritizeLyrics,
                });
                onClose();
              }}
              className="musickk-glow-btn rounded-full px-5 py-2 text-xs font-extrabold"
            >
              Save Personalisation
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}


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

interface ProfileModalProps {
  open: boolean;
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
  onManualSync: () => Promise<void>;
  onCreateBackup: () => void;
  onRestoreBackup: (backupId: string) => void;
  onReviewMigration?: () => void;
  onClose: () => void;
  onEditPreferences: () => void;
  onOpenDownloads?: () => void;
  onClearCache?: () => Promise<void> | void;
  onResetEverything?: () => Promise<void> | void;
}

export function ProfileModal({
  open,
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
  onManualSync,
  onCreateBackup,
  onRestoreBackup,
  onReviewMigration,
  onClose,
  onEditPreferences,
  onOpenDownloads,
  onClearCache,
  onResetEverything,
}: ProfileModalProps) {
  const [authTab, setAuthTab] = useState<AuthTab>('signin');
  const [profilePane, setProfilePane] = useState<'profile' | 'settings' | 'cloud' | 'backups'>('profile');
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
  const themePrefs = useThemePrefs();
  const nativeAndroid = isNativeAndroid();

  const updateTheme = (patch: Partial<ThemePreferences>) => {
    const next: ThemePreferences = { ...themePrefs, ...patch };
    saveThemePrefs(next);
  };

  useEffect(() => {
    if (open) {
      setAuthError('');
      setAuthNotice('');
      setConfirmRestoreId(null);
      setProfilePane('profile');
    }
  }, [open, user?.uid]);

  useEffect(() => {
    if (!open || !nativeAndroid) return;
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
  }, [open, nativeAndroid]);

  if (!open) return null;

  const currentName = user?.displayName || displayName.trim() || 'Listener';
  const initial = currentName.charAt(0).toUpperCase() || 'M';
  const isPasswordProvider = Boolean(
    user?.providerData?.some((p) => p.providerId === 'password')
  );
  const providerLabel = user?.providerData?.some((p) => p.providerId === 'google.com')
    ? 'Google Account'
    : isPasswordProvider
      ? 'Email Account'
      : 'Cloud Account';

  const syncStatusBadge = (() => {
    if (!user) return { text: 'Guest Mode · Local-First', cls: 'bg-white/10 text-zinc-200' };
    if (!isOnline || syncState === 'offline') {
      return { text: 'Offline · Saved Locally', cls: 'bg-amber-500/20 text-amber-300' };
    }
    if (syncState === 'syncing') {
      return { text: 'Syncing…', cls: 'bg-[#1DB954]/20 text-[#9ce8b7]' };
    }
    if (syncState === 'migration-pending') {
      return { text: 'Merge Review Needed', cls: 'bg-amber-500/20 text-amber-300' };
    }
    if (syncState === 'error') {
      return { text: 'Sync Paused', cls: 'bg-red-500/20 text-red-300' };
    }
    return { text: 'Cloud Synced', cls: 'bg-[#1DB954]/20 text-[#9ce8b7]' };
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

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Your MusicKK profile"
      className="fixed inset-0 z-50 flex items-stretch justify-center bg-[#06040b] sm:items-center sm:bg-black/80 sm:p-4 sm:backdrop-blur-sm"
    >
      <div className="flex h-dvh w-full flex-col overflow-y-auto bg-[#06040b] sm:h-auto sm:max-h-[90dvh] sm:max-w-md sm:rounded-3xl sm:border sm:border-violet-300/15 sm:bg-[#0b0714] sm:shadow-2xl">
        {profilePane === 'profile' ? (
          <>
            {/* Screen 7: Atmospheric Profile Identity Hero */}
            <div
              className="relative isolate shrink-0 overflow-hidden px-5 pb-6 pt-[max(1rem,env(safe-area-inset-top))]"
              style={{ clipPath: 'inset(0)' }}
            >
              <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
                <LiveWallpaper
                  surface="ambient"
                  className="h-full w-full"
                  objectPositionClassName="object-[50%_58%]"
                />
                <div className="absolute -inset-px bg-gradient-to-b from-[#1e1040]/50 via-[#0d0818]/75 to-[var(--bg-shell)] sm:to-[#0b0714]" />
              </div>

              <div className="relative z-10 flex items-center justify-between">
                <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold backdrop-blur-md ${syncStatusBadge.cls}`}>
                  {user ? (isOnline ? <Cloud className="h-3.5 w-3.5" /> : <CloudOff className="h-3.5 w-3.5" />) : <ShieldCheck className="h-3.5 w-3.5" />}
                  {syncStatusBadge.text}
                </span>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close profile"
                  className="grid h-9 w-9 place-items-center rounded-full bg-black/45 text-zinc-200 backdrop-blur-sm hover:bg-black/70 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <button
                type="button"
                onClick={() => setProfilePane('cloud')}
                className="group relative z-10 mt-5 flex w-full items-center gap-4 text-left"
              >
                {user?.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={currentName}
                    className="h-16 w-16 shrink-0 rounded-full border-2 border-violet-300/40 object-cover shadow-xl"
                  />
                ) : (
                  <div className="musickk-glow-btn grid h-16 w-16 shrink-0 place-items-center rounded-full text-2xl font-black">
                    {initial}
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <h2 className="truncate text-xl font-extrabold text-white">{currentName}</h2>
                  <p className="truncate text-xs text-zinc-300">
                    {user?.email || `${providerLabel} · ${region}`}
                  </p>
                  <p className="mt-1 text-[11px] font-semibold text-[#A78BFA]">
                    {totalPlays} plays · {likedCount} liked · {uniqueTracks} tracks
                  </p>
                </div>
                <ChevronRight className="h-5 w-5 shrink-0 text-zinc-400 transition-transform group-hover:translate-x-0.5 group-hover:text-white" />
              </button>
            </div>

            {/* Clean Grouped Settings List matching Screen 7 (No fake paywall) */}
            <div className="flex-1 space-y-5 px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
              <div className="overflow-hidden rounded-2xl border border-violet-300/10 bg-[#100b1d]">
                <button
                  type="button"
                  onClick={onEditPreferences}
                  className="flex w-full items-center gap-3.5 px-4 py-3.5 text-left transition-colors hover:bg-white/[0.05]"
                >
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#8B5CF6]/18 text-[#A78BFA]">
                    <Sparkles className="h-4.5 w-4.5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-bold text-white">Personalization</div>
                    <div className="truncate text-xs text-zinc-400">
                      Region ({region}), languages, moods &amp; taste
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 text-zinc-500" />
                </button>

                <div className="mx-4 h-px bg-white/[0.06]" />

                <button
                  type="button"
                  onClick={() => setProfilePane('settings')}
                  className="flex w-full items-center gap-3.5 px-4 py-3.5 text-left transition-colors hover:bg-white/[0.05]"
                >
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#8B5CF6]/18 text-[#A78BFA]">
                    <Palette className="h-4.5 w-4.5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-bold text-white">Appearance &amp; Playback</div>
                    <div className="truncate text-xs text-zinc-400">
                      {themePrefs.surface === 'oled' ? 'AMOLED Black' : 'Midnight'} · Live Wallpaper {themePrefs.liveWallpaper ? 'On' : 'Off'}
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 text-zinc-500" />
                </button>

                {onOpenDownloads && (
                  <>
                    <div className="mx-4 h-px bg-white/[0.06]" />
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenDownloads();
                      }}
                      className="flex w-full items-center gap-3.5 px-4 py-3.5 text-left transition-colors hover:bg-white/[0.05]"
                    >
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#8B5CF6]/18 text-[#A78BFA]">
                        <DownloadGlyph className="h-[18px] w-[18px]" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-bold text-white">Downloads</div>
                        <div className="truncate text-xs text-zinc-400">
                          Manage offline music &amp; storage
                        </div>
                      </div>
                      <ChevronRight className="h-4 w-4 text-zinc-500" />
                    </button>
                  </>
                )}

                <div className="mx-4 h-px bg-white/[0.06]" />

                <button
                  type="button"
                  onClick={() => setProfilePane('cloud')}
                  className="flex w-full items-center gap-3.5 px-4 py-3.5 text-left transition-colors hover:bg-white/[0.05]"
                >
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#8B5CF6]/18 text-[#A78BFA]">
                    <Cloud className="h-4.5 w-4.5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-bold text-white">Cloud Sync &amp; Account</div>
                    <div className="truncate text-xs text-zinc-400">
                      {user ? `Last synced: ${formatSyncTimestamp(lastSyncedAtMs)}` : 'Sign in to sync across devices'}
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 text-zinc-500" />
                </button>

                <div className="mx-4 h-px bg-white/[0.06]" />

                <button
                  type="button"
                  onClick={() => setProfilePane('backups')}
                  className="flex w-full items-center gap-3.5 px-4 py-3.5 text-left transition-colors hover:bg-white/[0.05]"
                >
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#8B5CF6]/18 text-[#A78BFA]">
                    <Archive className="h-4.5 w-4.5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-bold text-white">Local Backups</div>
                    <div className="truncate text-xs text-zinc-400">
                      {backups.length} saved {backups.length === 1 ? 'snapshot' : 'snapshots'} on this device
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 text-zinc-500" />
                </button>

                <div className="mx-4 h-px bg-white/[0.06]" />

                <div className="flex items-center gap-3.5 px-4 py-3.5">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#8B5CF6]/18 text-[#A78BFA]">
                    <Info className="h-4.5 w-4.5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-bold text-white">About MusicKK</div>
                    <div className="truncate text-xs text-zinc-400">
                      Local-first library · Background audio ready
                    </div>
                  </div>
                </div>
              </div>

              {/* Taste Snapshot Tags */}
              {(preferredLanguages.length > 0 || favoriteArtists.length > 0 || preferredMoods.length > 0) && (
                <div className="px-1">
                  <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-zinc-500">
                    Your Taste
                  </h3>
                  <div className="flex flex-wrap gap-1.5">
                    {preferredLanguages.slice(0, 6).map((item, idx) => (
                      <span
                        key={`lang-${item}-${idx}`}
                        className="rounded-full bg-[#8B5CF6]/18 px-3 py-1 text-xs font-semibold text-[#DDD6FE]"
                      >
                        {item}
                      </span>
                    ))}
                    {favoriteArtists.slice(0, 5).map((item, idx) => (
                      <span
                        key={`artist-${item}-${idx}`}
                        className="rounded-full bg-white/[0.07] px-3 py-1 text-xs text-zinc-200"
                      >
                        {item}
                      </span>
                    ))}
                    {preferredMoods.slice(0, 4).map((item, idx) => (
                      <span
                        key={`mood-${item}-${idx}`}
                        className="rounded-full bg-white/[0.05] px-3 py-1 text-xs text-zinc-300"
                      >
                        {item}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </>
        ) : (
          /* Sub-views Header (Settings / Cloud / Backups) matching Screen 8 */
          <>
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-white/[0.07] bg-[#06040b]/95 px-4 pb-3 pt-[max(1rem,env(safe-area-inset-top))] backdrop-blur-lg sm:bg-[#0b0714]/95">
              <button
                type="button"
                onClick={() => setProfilePane('profile')}
                aria-label="Back to profile"
                className="grid h-9 w-9 place-items-center rounded-full text-zinc-200 hover:bg-white/[0.08] hover:text-white"
              >
                <ArrowLeft className="h-5 w-5" />
              </button>
              <h2 className="text-base font-extrabold text-white">
                {profilePane === 'settings'
                  ? 'Settings'
                  : profilePane === 'cloud'
                    ? 'Cloud Sync & Account'
                    : 'Local Backups'}
              </h2>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close"
                className="grid h-9 w-9 place-items-center rounded-full text-zinc-400 hover:bg-white/[0.08] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-5 p-4 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
              {profilePane === 'settings' && (
                <>
                  {/* Appearance Group matching Screen 8 */}
                  <div>
                    <h3 className="mb-2 px-1 text-xs font-bold uppercase tracking-wider text-zinc-500">
                      Appearance
                    </h3>
                    <div className="divide-y divide-white/[0.06] overflow-hidden rounded-2xl border border-violet-300/10 bg-[#100b1d]">
                      <div className="flex items-center justify-between gap-3 px-4 py-3.5">
                        <span className="text-sm font-semibold text-white">Theme</span>
                        <div className="inline-flex rounded-xl bg-black/45 p-0.5 text-xs font-bold">
                          {(['dark', 'oled'] as SurfaceMode[]).map((mode) => (
                            <button
                              key={mode}
                              type="button"
                              aria-pressed={themePrefs.surface === mode}
                              onClick={() => updateTheme({ surface: mode })}
                              className={`rounded-lg px-3 py-1 transition-colors ${
                                themePrefs.surface === mode
                                  ? 'musickk-glow-btn'
                                  : 'text-zinc-400 hover:text-white'
                              }`}
                            >
                              {mode === 'oled' ? 'AMOLED' : 'Midnight'}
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
                                className={`grid h-9 w-9 place-items-center rounded-full border-2 transition-transform active:scale-90 ${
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

                      <div className="flex items-center justify-between gap-3 px-4 py-3.5">
                        <div>
                          <div className="text-sm font-semibold text-white">Live Wallpaper</div>
                          <div className="text-xs text-zinc-400">
                            Animated anime backdrop on Home, Profile &amp; player
                          </div>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={themePrefs.liveWallpaper}
                          aria-label="Toggle live wallpaper"
                          onClick={() => updateTheme({ liveWallpaper: !themePrefs.liveWallpaper })}
                          className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
                            themePrefs.liveWallpaper ? 'bg-[#8B5CF6]' : 'bg-white/15'
                          }`}
                        >
                          <span
                            className={`absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${
                              themePrefs.liveWallpaper ? 'translate-x-5' : 'translate-x-0'
                            }`}
                          />
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Playback Group */}
                  <div>
                    <h3 className="mb-2 px-1 text-xs font-bold uppercase tracking-wider text-zinc-500">
                      Playback
                    </h3>
                    <div className="divide-y divide-white/[0.06] overflow-hidden rounded-2xl border border-violet-300/10 bg-[#100b1d]">
                      <div className="flex items-center justify-between gap-3 px-4 py-3.5">
                        <div className="flex items-center gap-3">
                          <SlidersHorizontal className="h-4 w-4 text-[#A78BFA]" />
                          <div>
                            <div className="text-sm font-semibold text-white">Equalizer &amp; Quality</div>
                            <div className="text-xs text-zinc-400">
                              Adjust in the player dock or header controls
                            </div>
                          </div>
                        </div>
                      </div>

                      {nativeAndroid && (
                        <div className="px-4 py-3.5">
                          <div className="flex items-center justify-between gap-3">
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5 text-sm font-semibold text-white">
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
                                className="musickk-glow-btn shrink-0 rounded-full px-3 py-1.5 text-[11px] font-bold disabled:opacity-50"
                              >
                                {batteryBusy ? 'Opening…' : 'Enable'}
                              </button>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  {(onClearCache || onResetEverything) && (
                    <div>
                      <h3 className="mb-2 px-1 text-xs font-bold uppercase tracking-wider text-zinc-500">
                        Data &amp; Reset
                      </h3>
                      <div className="divide-y divide-white/[0.06] overflow-hidden rounded-2xl border border-violet-300/10 bg-[#100b1d]">
                        {onClearCache && (
                          <div className="flex items-center justify-between gap-3 px-4 py-3.5">
                            <div className="min-w-0">
                              <div className="text-sm font-semibold text-white">Clear Cache &amp; Refresh</div>
                              <div className="text-xs text-zinc-400">Reset mixes, AI tags &amp; search history</div>
                            </div>
                            <button
                              type="button"
                              disabled={resetBusy !== 'none'}
                              onClick={async () => {
                                setResetBusy('cache');
                                try {
                                  await onClearCache();
                                } finally {
                                  setResetBusy('none');
                                }
                              }}
                              className="shrink-0 rounded-full bg-white/10 px-3 py-1.5 text-xs font-bold text-white hover:bg-white/20 disabled:opacity-50"
                            >
                              {resetBusy === 'cache' ? 'Clearing…' : 'Clear Cache'}
                            </button>
                          </div>
                        )}
                        {onResetEverything && (
                          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5">
                            <div className="flex min-w-0 flex-1 items-center gap-2.5">
                              <Trash2 className="h-4 w-4 shrink-0 text-rose-400" />
                              <div className="min-w-0">
                                <div className="text-sm font-semibold text-white">Clear Everything &amp; Reset</div>
                                <div className="text-xs text-zinc-400">Wipe library, history, taste, downloads &amp; cache</div>
                              </div>
                            </div>
                            {!confirmClearAll ? (
                              <button
                                type="button"
                                disabled={resetBusy !== 'none'}
                                onClick={() => setConfirmClearAll(true)}
                                className="shrink-0 rounded-full border border-rose-400/35 bg-rose-500/15 px-3 py-1.5 text-xs font-bold text-rose-200 hover:bg-rose-500/25 disabled:opacity-50"
                              >
                                Clear Everything
                              </button>
                            ) : (
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  disabled={resetBusy !== 'none'}
                                  onClick={() => setConfirmClearAll(false)}
                                  className="rounded-full bg-white/10 px-3 py-1.5 text-xs font-bold text-zinc-200 hover:bg-white/20"
                                >
                                  Cancel
                                </button>
                                <button
                                  type="button"
                                  disabled={resetBusy !== 'none'}
                                  onClick={async () => {
                                    setResetBusy('all');
                                    try {
                                      await onResetEverything();
                                      setConfirmClearAll(false);
                                      onClose();
                                    } finally {
                                      setResetBusy('none');
                                    }
                                  }}
                                  className="rounded-full bg-rose-500 px-3 py-1.5 text-xs font-extrabold text-white hover:bg-rose-400"
                                >
                                  {resetBusy === 'all' ? 'Resetting…' : 'Confirm Reset'}
                                </button>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </>
              )}

              {profilePane === 'cloud' && (
                <section className="rounded-2xl border border-violet-300/12 bg-[#100b1d] p-4">
                  {user ? (
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0">
                          <h3 className="text-sm font-bold text-white">{user.displayName || currentName}</h3>
                          <p className="truncate text-xs text-zinc-300">{user.email || user.uid}</p>
                          <p className="mt-0.5 text-[11px] text-zinc-400">
                            Last synced: <span className="font-semibold text-zinc-200">{formatSyncTimestamp(lastSyncedAtMs)}</span>
                            {pendingQueueCount > 0 ? ` · ${pendingQueueCount} change queued` : ''}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => void onManualSync()}
                            disabled={syncState === 'syncing' || !isOnline}
                            className="musickk-glow-btn inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-extrabold disabled:opacity-50"
                          >
                            <RefreshCw className={`h-3.5 w-3.5 ${syncState === 'syncing' ? 'animate-spin' : ''}`} />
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
                              } catch (err) {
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
                          You are offline. MusicKK works locally and will sync automatically when back online.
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
                      <div>
                        <h3 className="text-sm font-bold text-white">Sync Across Devices</h3>
                        <p className="mt-1 text-xs leading-relaxed text-zinc-400">
                          Guest Mode keeps everything saved on this device. Sign in anytime to sync playlists, likes, and stats.
                        </p>
                      </div>

                      {!isOnline && (
                        <p className="rounded-xl bg-amber-500/10 px-3 py-2 text-xs text-amber-200" role="status">
                          Offline mode active — connect to sign in.
                        </p>
                      )}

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

                      <div className="grid grid-cols-3 gap-1 rounded-xl bg-black/40 p-1 text-[11px] font-bold">
                        <button
                          type="button"
                          onClick={() => { setAuthTab('signin'); setAuthError(''); setAuthNotice(''); }}
                          className={`rounded-lg py-1.5 transition-colors ${authTab === 'signin' ? 'bg-[#22193a] text-white' : 'text-zinc-400 hover:text-white'}`}
                        >
                          Sign In
                        </button>
                        <button
                          type="button"
                          onClick={() => { setAuthTab('register'); setAuthError(''); setAuthNotice(''); }}
                          className={`rounded-lg py-1.5 transition-colors ${authTab === 'register' ? 'bg-[#22193a] text-white' : 'text-zinc-400 hover:text-white'}`}
                        >
                          Create
                        </button>
                        <button
                          type="button"
                          onClick={() => { setAuthTab('reset'); setAuthError(''); setAuthNotice(''); }}
                          className={`rounded-lg py-1.5 transition-colors ${authTab === 'reset' ? 'bg-[#22193a] text-white' : 'text-zinc-400 hover:text-white'}`}
                        >
                          Reset
                        </button>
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
                            className="w-full rounded-xl border border-white/10 bg-black/35 px-3.5 py-2.5 text-xs text-white placeholder-zinc-500 focus:border-violet-400/60 focus:outline-none"
                          />
                          <input
                            type="password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="Password"
                            aria-label="Sign in password"
                            autoComplete="current-password"
                            className="w-full rounded-xl border border-white/10 bg-black/35 px-3.5 py-2.5 text-xs text-white placeholder-zinc-500 focus:border-violet-400/60 focus:outline-none"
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
                            className="w-full rounded-xl border border-white/10 bg-black/35 px-3.5 py-2.5 text-xs text-white placeholder-zinc-500 focus:border-violet-400/60 focus:outline-none"
                          />
                          <input
                            type="email"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder="Email address"
                            aria-label="Registration email"
                            autoComplete="email"
                            className="w-full rounded-xl border border-white/10 bg-black/35 px-3.5 py-2.5 text-xs text-white placeholder-zinc-500 focus:border-violet-400/60 focus:outline-none"
                          />
                          <input
                            type="password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="Password (min 6 characters)"
                            aria-label="Registration password"
                            autoComplete="new-password"
                            className="w-full rounded-xl border border-white/10 bg-black/35 px-3.5 py-2.5 text-xs text-white placeholder-zinc-500 focus:border-violet-400/60 focus:outline-none"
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
                            className="w-full rounded-xl border border-white/10 bg-black/35 px-3.5 py-2.5 text-xs text-white placeholder-zinc-500 focus:border-violet-400/60 focus:outline-none"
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
                </section>
              )}

              {profilePane === 'backups' && (
                <section className="space-y-3 rounded-2xl border border-violet-300/12 bg-[#100b1d] p-4">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold text-white">Local Snapshots</h3>
                      <p className="text-xs text-zinc-400">
                        Automatic backups save before merges and account switches.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={onCreateBackup}
                      className="musickk-glow-btn shrink-0 rounded-full px-3.5 py-1.5 text-xs font-bold"
                    >
                      Save Backup
                    </button>
                  </div>

                  {backups.length === 0 ? (
                    <p className="py-4 text-center text-xs text-zinc-500">
                      No local snapshots saved yet.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {backups.map((bak) => (
                        <div
                          key={bak.id}
                          className="flex items-center justify-between gap-2 rounded-xl bg-black/35 p-3 text-xs"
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
                </section>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

interface MigrationPreviewModalProps {
  open: boolean;
  email: string | null;
  diff: MigrationDiff | null;
  onResolve: (resolution: MigrationResolution) => Promise<void>;
}

export function MigrationPreviewModal({
  open,
  email,
  diff,
  onResolve,
}: MigrationPreviewModalProps) {
  const [busy, setBusy] = useState(false);

  if (!open || !diff) return null;

  const choose = async (resolution: MigrationResolution) => {
    setBusy(true);
    try {
      await onResolve(resolution);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Cloud library migration preview"
      className="fixed inset-0 z-[60] grid place-items-center bg-black/85 p-3 backdrop-blur-sm sm:p-4"
    >
      <div className="max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-2xl border border-white/10 bg-[#18181b] p-5 shadow-2xl">
        <div className="flex items-start gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#1DB954]/15 text-[#1DB954]">
            <CheckCircle2 className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <h2 className="text-lg font-extrabold text-white">Review Library Before Syncing</h2>
            <p className="mt-1 text-xs leading-relaxed text-zinc-400">
              Signed in as <span className="font-semibold text-white">{email || 'your account'}</span>. Choose how to combine your device data with your cloud library. A recoverable backup of this device is saved automatically first.
            </p>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-white/10 bg-[#202026] p-3.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#9ce8b7]">On This Device</p>
            <p className="mt-0.5 truncate text-sm font-bold text-white">{diff.localSummary.displayName}</p>
            <ul className="mt-2 space-y-1 text-xs text-zinc-300">
              <li>Playlists: <span className="font-bold text-white">{diff.localSummary.playlists}</span> ({diff.localSummary.playlistTracks} tracks)</li>
              <li>Liked songs: <span className="font-bold text-white">{diff.localSummary.likedSongs}</span></li>
              <li>Recent plays: <span className="font-bold text-white">{diff.localSummary.recentPlays}</span></li>
              <li>Total plays: <span className="font-bold text-white">{diff.localSummary.totalPlays}</span></li>
            </ul>
          </div>

          <div className="rounded-xl border border-white/10 bg-[#202026] p-3.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">In Cloud Account</p>
            <p className="mt-0.5 truncate text-sm font-bold text-white">{diff.cloudSummary.displayName}</p>
            <ul className="mt-2 space-y-1 text-xs text-zinc-300">
              <li>Playlists: <span className="font-bold text-white">{diff.cloudSummary.playlists}</span> ({diff.cloudSummary.playlistTracks} tracks)</li>
              <li>Liked songs: <span className="font-bold text-white">{diff.cloudSummary.likedSongs}</span></li>
              <li>Recent plays: <span className="font-bold text-white">{diff.cloudSummary.recentPlays}</span></li>
              <li>Total plays: <span className="font-bold text-white">{diff.cloudSummary.totalPlays}</span></li>
            </ul>
          </div>
        </div>

        {(diff.overlappingPlaylists.length > 0 || diff.overlappingLikedCount > 0) && (
          <div className="mt-3 flex items-start gap-2 rounded-lg bg-[#1DB954]/10 p-3 text-xs text-[#b7f4ca]">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#1DB954]" />
            <span>
              Matching items ({diff.overlappingPlaylists.length} playlists, {diff.overlappingLikedCount} liked songs) will be deduplicated safely while preserving playlist track order and stats.
            </span>
          </div>
        )}

        <div className="mt-5 space-y-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => void choose('merge')}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#1DB954] px-4 py-2.5 text-xs font-extrabold text-black hover:bg-[#1ed760] disabled:opacity-50"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            Merge Device &amp; Cloud Libraries (Recommended)
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => void choose('local-overwrite')}
            className="w-full rounded-lg bg-[#2a2a32] px-4 py-2 text-xs font-bold text-white hover:bg-[#353540] disabled:opacity-50"
          >
            Keep Device Data &amp; Update Cloud
          </button>

          {diff.cloudSummary.playlists > 0 || diff.cloudSummary.likedSongs > 0 || diff.cloudSummary.totalPlays > 0 ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => void choose('cloud-only')}
              className="w-full rounded-lg bg-[#242429] px-4 py-2 text-xs font-bold text-zinc-200 hover:bg-[#303036] disabled:opacity-50"
            >
              Use Cloud Data Only (Keep Local Backup)
            </button>
          ) : null}

          <button
            type="button"
            disabled={busy}
            onClick={() => void choose('cancel')}
            className="w-full rounded-lg px-4 py-2 text-xs font-semibold text-zinc-400 hover:text-white disabled:opacity-50"
          >
            Cancel &amp; Stay in Guest Mode
          </button>
        </div>
      </div>
    </div>
  );
}
