import {
  ArrowLeft,
  Check,
  Crosshair,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { SEED_ARTISTS } from '../data/catalog';
import type { MusicLanguage, MusicRegion, PersonalisationSettings } from '../types/music';
import { REGION_LABELS } from '../utils/playerEngine';
import {
  CLEAN_ARTISTS_BY_LANGUAGE,
  combinePreferences,
  LANGUAGE_GROUPS,
  MUSIC_GENRES,
  MUSIC_MOODS,
  partitionPreferences,
  sanitizeLanguageSelection,
  type GenreId,
  type MoodId,
} from '../utils/tasteTaxonomy';
import { CoverImage } from './CoverImage';

const REGION_OPTIONS: MusicRegion[] = ['IN', 'JP', 'US', 'GB', 'GLOBAL'];
const MAX_ARTISTS = 12;
const MAX_GENRES = 6;
const MAX_MOODS = 6;

interface ArtistOption {
  name: string;
  image?: string;
  meta: string;
}

const SEED_ARTIST_IMAGES = new Map(
  SEED_ARTISTS.map((a) => [a.name.toLowerCase(), { image: a.image, language: a.language || 'Global' }])
);

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'M';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

interface PersonaliseViewProps {
  initialSettings: PersonalisationSettings;
  detectingLocation: boolean;
  onDetectLocation: () => void;
  onBack: () => void;
  onSave: (settings: PersonalisationSettings) => void;
  onReset: () => void;
  strictJunkFilter?: boolean;
  onToggleStrictJunkFilter?: (next: boolean) => void;
  knownArtistNames?: string[];
}

export function PersonaliseView({
  initialSettings,
  detectingLocation,
  onDetectLocation,
  onBack,
  onSave,
  onReset,
  strictJunkFilter = true,
  onToggleStrictJunkFilter,
  knownArtistNames = [],
}: PersonaliseViewProps) {
  const initialPartition = useMemo(
    () => partitionPreferences(initialSettings.preferredMoods),
    [initialSettings.preferredMoods]
  );

  const [displayName, setDisplayName] = useState(initialSettings.displayName);
  const [region, setRegion] = useState<MusicRegion>(initialSettings.region);
  const [preferredLanguages, setPreferredLanguages] = useState<MusicLanguage[]>(() =>
    sanitizeLanguageSelection(initialSettings.preferredLanguages)
  );
  const [selectedGenres, setSelectedGenres] = useState<GenreId[]>(initialPartition.genres);
  const [selectedMoods, setSelectedMoods] = useState<MoodId[]>(initialPartition.moods);
  const [favoriteArtists, setFavoriteArtists] = useState<string[]>(initialSettings.favoriteArtists);
  const [prioritizeLyrics, setPrioritizeLyrics] = useState<boolean>(initialSettings.prioritizeLyrics);
  const [junkFilterEnabled, setJunkFilterEnabled] = useState<boolean>(strictJunkFilter);

  const [languageQuery, setLanguageQuery] = useState('');
  const [artistQuery, setArtistQuery] = useState('');
  const [customArtist, setCustomArtist] = useState('');
  const [confirmingReset, setConfirmingReset] = useState(false);

  useEffect(() => {
    const part = partitionPreferences(initialSettings.preferredMoods);
    setDisplayName(initialSettings.displayName);
    setRegion(initialSettings.region);
    setPreferredLanguages(sanitizeLanguageSelection(initialSettings.preferredLanguages));
    setSelectedGenres(part.genres);
    setSelectedMoods(part.moods);
    setFavoriteArtists(initialSettings.favoriteArtists);
    setPrioritizeLyrics(initialSettings.prioritizeLyrics);
  }, [initialSettings]);

  useEffect(() => {
    setJunkFilterEnabled(strictJunkFilter);
  }, [strictJunkFilter]);

  const artistCatalog = useMemo<ArtistOption[]>(() => {
    const map = new Map<string, ArtistOption>();
    const add = (name: string, meta: string, image?: string) => {
      const clean = name.trim();
      if (!clean) return;
      const key = clean.toLowerCase();
      if (map.has(key)) return;
      const seed = SEED_ARTIST_IMAGES.get(key);
      map.set(key, {
        name: clean,
        image: image || seed?.image,
        meta: seed?.language || meta,
      });
    };

    // Prioritize listener's own followed/played artists
    for (const name of knownArtistNames) {
      add(name, 'From your listening');
    }
    // Then curated artists for selected languages first
    const priorityLangs = preferredLanguages.length ? preferredLanguages : ['Hindi', 'English', 'Japanese', 'Punjabi'];
    for (const lang of priorityLangs) {
      for (const name of CLEAN_ARTISTS_BY_LANGUAGE[lang] || []) {
        add(name, lang);
      }
    }
    // Then remaining seed and clean regional artists
    for (const seed of SEED_ARTISTS) {
      add(seed.name, seed.language || 'Global', seed.image);
    }
    for (const [lang, names] of Object.entries(CLEAN_ARTISTS_BY_LANGUAGE)) {
      if (lang === 'GLOBAL') continue;
      for (const name of names) {
        add(name, lang);
      }
    }

    return [...map.values()];
  }, [knownArtistNames, preferredLanguages]);

  const filteredArtistCatalog = useMemo(() => {
    const q = artistQuery.trim().toLowerCase();
    const list = q
      ? artistCatalog.filter(
          (a) => a.name.toLowerCase().includes(q) || a.meta.toLowerCase().includes(q)
        )
      : artistCatalog;
    return list.slice(0, 18);
  }, [artistCatalog, artistQuery]);

  const filteredLanguageGroups = useMemo(() => {
    const q = languageQuery.trim().toLowerCase();
    if (!q) return LANGUAGE_GROUPS;
    return LANGUAGE_GROUPS.map((group) => ({
      ...group,
      languages: group.languages.filter((lang) => lang.toLowerCase().includes(q)),
    })).filter((group) => group.languages.length > 0);
  }, [languageQuery]);

  const toggleLanguage = (lang: MusicLanguage) => {
    setPreferredLanguages((prev) =>
      prev.includes(lang) ? prev.filter((item) => item !== lang) : [...prev, lang]
    );
  };

  const toggleGenre = (genre: GenreId) => {
    setSelectedGenres((prev) =>
      prev.includes(genre)
        ? prev.filter((item) => item !== genre)
        : prev.length >= MAX_GENRES
          ? prev
          : [...prev, genre]
    );
  };

  const toggleMood = (mood: MoodId) => {
    setSelectedMoods((prev) =>
      prev.includes(mood)
        ? prev.filter((item) => item !== mood)
        : prev.length >= MAX_MOODS
          ? prev
          : [...prev, mood]
    );
  };

  const toggleArtist = (artistName: string) => {
    setFavoriteArtists((prev) => {
      const exists = prev.some((a) => a.toLowerCase() === artistName.toLowerCase());
      if (exists) return prev.filter((a) => a.toLowerCase() !== artistName.toLowerCase());
      if (prev.length >= MAX_ARTISTS) return prev;
      return [...prev, artistName];
    });
  };

  const addCustomArtist = () => {
    const trimmed = customArtist.trim();
    if (!trimmed) return;
    if (
      favoriteArtists.length < MAX_ARTISTS &&
      !favoriteArtists.some((a) => a.toLowerCase() === trimmed.toLowerCase())
    ) {
      setFavoriteArtists((prev) => [...prev, trimmed]);
    }
    setCustomArtist('');
  };

  const handleSave = () => {
    const combined = combinePreferences(selectedGenres, selectedMoods);
    if (onToggleStrictJunkFilter && junkFilterEnabled !== strictJunkFilter) {
      onToggleStrictJunkFilter(junkFilterEnabled);
    }
    onSave({
      displayName: displayName.trim() || 'Listener',
      region,
      preferredLanguages: sanitizeLanguageSelection(preferredLanguages),
      favoriteArtists,
      preferredMoods: combined,
      prioritizeLyrics,
    });
    onBack();
  };

  const summaryParts = [
    preferredLanguages.length ? `${preferredLanguages.length} language${preferredLanguages.length === 1 ? '' : 's'}` : 'Any language',
    selectedGenres.length ? `${selectedGenres.length} genre${selectedGenres.length === 1 ? '' : 's'}` : 'Any genre',
    selectedMoods.length ? `${selectedMoods.length} mood${selectedMoods.length === 1 ? '' : 's'}` : 'Any mood',
    favoriteArtists.length ? `${favoriteArtists.length} artist${favoriteArtists.length === 1 ? '' : 's'}` : 'No pinned artists',
  ];

  return (
    <div className="mx-auto w-full max-w-3xl space-y-8 pb-24">
      {/* Header */}
      <header className="flex items-start gap-3 pt-1">
        <button
          type="button"
          onClick={onBack}
          aria-label="Go back"
          className="mt-0.5 grid h-11 w-11 shrink-0 place-items-center rounded-full border border-white/10 bg-[#120d22] text-zinc-200 transition hover:bg-white/10 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-400"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
            Personalise Taste
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Separate your languages, genres, moods, and artists so Discover stays relevant.
          </p>
          {/* Unboxed live taste summary */}
          <p className="mt-2.5 text-xs font-medium text-[#DDD6FE]">
            {summaryParts.join(' · ')}
          </p>
        </div>
      </header>

      {/* Section 1: Profile & Region */}
      <section className="space-y-4 border-t border-white/[0.08] pt-6">
        <div>
          <h2 className="text-base font-bold text-white">Profile &amp; Region</h2>
          <p className="mt-0.5 text-xs text-zinc-400">
            Used for your greeting and regional chart discovery.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-5 sm:grid-cols-[minmax(0,220px)_1fr]">
          <div>
            <label htmlFor="personalise-page-name" className="mb-1.5 block text-xs font-semibold text-zinc-300">
              Display name
            </label>
            <input
              id="personalise-page-name"
              type="text"
              maxLength={32}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Listener"
              className="min-h-11 w-full rounded-xl border border-white/10 bg-[#120d22] px-3.5 text-sm text-white placeholder-zinc-500 focus:border-violet-400/70 focus:outline-none"
            />
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-zinc-300">Chart region</span>
              <button
                type="button"
                onClick={onDetectLocation}
                disabled={detectingLocation}
                className="inline-flex min-h-7 items-center gap-1 whitespace-nowrap text-xs font-semibold text-[#A78BFA] hover:text-white disabled:opacity-50"
              >
                <Crosshair className="h-3.5 w-3.5" />
                {detectingLocation ? 'Detecting…' : 'Use GPS'}
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {REGION_OPTIONS.map((r) => {
                const active = region === r;
                return (
                  <button
                    key={r}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setRegion(r)}
                    className={`min-h-10 whitespace-nowrap rounded-xl border px-3.5 text-xs font-semibold transition ${
                      active
                        ? 'border-violet-400/80 bg-[#8B5CF6]/20 text-white'
                        : 'border-white/10 bg-[#120d22] text-zinc-300 hover:border-white/20 hover:text-white'
                    }`}
                  >
                    {REGION_LABELS[r]}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Section 2: Languages */}
      <section className="space-y-4 border-t border-white/[0.08] pt-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-white">Languages</h2>
            <p className="mt-0.5 text-xs text-zinc-400">
              {preferredLanguages.length
                ? `Selected: ${preferredLanguages.join(' · ')}`
                : 'Pick the vocal languages you want prioritized across Home & Discover.'}
            </p>
          </div>
          {preferredLanguages.length > 0 && (
            <button
              type="button"
              onClick={() => setPreferredLanguages([])}
              className="whitespace-nowrap text-xs font-semibold text-[#A78BFA] hover:text-white"
            >
              Clear languages
            </button>
          )}
        </div>

        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
          <input
            type="text"
            value={languageQuery}
            onChange={(e) => setLanguageQuery(e.target.value)}
            placeholder="Filter languages…"
            aria-label="Filter languages"
            className="min-h-11 w-full rounded-xl border border-white/10 bg-[#120d22] pl-10 pr-9 text-sm text-white placeholder-zinc-500 focus:border-violet-400/70 focus:outline-none"
          />
          {languageQuery && (
            <button
              type="button"
              onClick={() => setLanguageQuery('')}
              aria-label="Clear language filter"
              className="absolute right-2.5 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-full text-zinc-400 hover:bg-white/10 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div className="space-y-4">
          {filteredLanguageGroups.map((group) => (
            <div key={group.id} className="space-y-2">
              <h3 className="text-xs font-semibold text-zinc-400">{group.label}</h3>
              <div className="flex flex-wrap gap-2">
                {group.languages.map((lang) => {
                  const active = preferredLanguages.includes(lang);
                  return (
                    <button
                      key={lang}
                      type="button"
                      aria-pressed={active}
                      onClick={() => toggleLanguage(lang)}
                      className={`inline-flex min-h-10 items-center gap-1.5 whitespace-nowrap rounded-xl border px-3.5 text-xs font-semibold transition ${
                        active
                          ? 'border-violet-400/80 bg-[#8B5CF6]/25 text-white'
                          : 'border-white/[0.08] bg-[#120d22] text-zinc-300 hover:border-white/20 hover:text-white'
                      }`}
                    >
                      {active && <Check className="h-3.5 w-3.5 text-[#C4B5FD]" />}
                      {lang}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
          {filteredLanguageGroups.length === 0 && (
            <p className="text-xs text-zinc-500">No languages match "{languageQuery}".</p>
          )}
        </div>
      </section>

      {/* Section 3: Genres (strictly separated from moods) */}
      <section className="space-y-4 border-t border-white/[0.08] pt-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-white">
              Genres <span className="font-normal text-zinc-400">({selectedGenres.length}/{MAX_GENRES})</span>
            </h2>
            <p className="mt-0.5 text-xs text-zinc-400">
              Musical styles used to anchor clean artist discovery instead of random mixes.
            </p>
          </div>
          {selectedGenres.length > 0 && (
            <button
              type="button"
              onClick={() => setSelectedGenres([])}
              className="whitespace-nowrap text-xs font-semibold text-[#A78BFA] hover:text-white"
            >
              Clear genres
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
          {MUSIC_GENRES.map((genre) => {
            const active = selectedGenres.includes(genre.id);
            const disabled = !active && selectedGenres.length >= MAX_GENRES;
            return (
              <button
                key={genre.id}
                type="button"
                aria-pressed={active}
                disabled={disabled}
                onClick={() => toggleGenre(genre.id)}
                className={`flex min-h-[68px] flex-col items-start justify-center rounded-xl border p-3 text-left transition disabled:cursor-not-allowed disabled:opacity-45 ${
                  active
                    ? 'border-violet-400/80 bg-[#8B5CF6]/18 text-white'
                    : 'border-white/[0.08] bg-[#120d22] text-zinc-200 hover:border-white/20 hover:bg-[#18122b]'
                }`}
              >
                <span className="flex w-full items-center justify-between gap-2">
                  <span className="flex items-center gap-2 text-sm font-bold">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: genre.accentDot }}
                      aria-hidden="true"
                    />
                    {genre.label}
                  </span>
                  {active && <Check className="h-4 w-4 shrink-0 text-[#C4B5FD]" />}
                </span>
                <span className="mt-1 line-clamp-1 text-xs text-zinc-400">
                  {genre.description}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Section 4: Moods (strictly separated from genres) */}
      <section className="space-y-4 border-t border-white/[0.08] pt-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-white">
              Moods <span className="font-normal text-zinc-400">({selectedMoods.length}/{MAX_MOODS})</span>
            </h2>
            <p className="mt-0.5 text-xs text-zinc-400">
              Emotional tone and energy level — matched via tags, tempo, and energy metadata.
            </p>
          </div>
          {selectedMoods.length > 0 && (
            <button
              type="button"
              onClick={() => setSelectedMoods([])}
              className="whitespace-nowrap text-xs font-semibold text-[#A78BFA] hover:text-white"
            >
              Clear moods
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {MUSIC_MOODS.map((mood) => {
            const active = selectedMoods.includes(mood.id);
            const disabled = !active && selectedMoods.length >= MAX_MOODS;
            return (
              <button
                key={mood.id}
                type="button"
                aria-pressed={active}
                disabled={disabled}
                onClick={() => toggleMood(mood.id)}
                className={`flex min-h-[68px] flex-col items-start justify-center rounded-xl border p-3 text-left transition disabled:cursor-not-allowed disabled:opacity-45 ${
                  active
                    ? 'border-white/75 bg-white text-[#0b0714]'
                    : 'border-white/[0.08] bg-[#120d22] text-zinc-200 hover:border-white/20 hover:bg-[#18122b]'
                }`}
              >
                <span className="flex w-full items-center justify-between gap-1.5 text-sm font-bold">
                  <span className="truncate">{mood.label}</span>
                  {active && <Check className="h-4 w-4 shrink-0" />}
                </span>
                <span
                  className={`mt-1 line-clamp-1 text-xs ${
                    active ? 'text-zinc-700' : 'text-zinc-400'
                  }`}
                >
                  {mood.description}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Section 5: Favorite Artists */}
      <section className="space-y-4 border-t border-white/[0.08] pt-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-white">
              Favorite Artists <span className="font-normal text-zinc-400">({favoriteArtists.length}/{MAX_ARTISTS})</span>
            </h2>
            <p className="mt-0.5 text-xs text-zinc-400">
              High-signal seeds for clean song discovery without spam uploaders.
            </p>
          </div>
          {favoriteArtists.length > 0 && (
            <button
              type="button"
              onClick={() => setFavoriteArtists([])}
              className="whitespace-nowrap text-xs font-semibold text-[#A78BFA] hover:text-white"
            >
              Clear artists
            </button>
          )}
        </div>

        {/* Selected artists bar */}
        {favoriteArtists.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {favoriteArtists.map((artist) => (
              <button
                key={artist}
                type="button"
                onClick={() => toggleArtist(artist)}
                aria-label={`Remove ${artist}`}
                className="inline-flex min-h-9 items-center gap-1.5 whitespace-nowrap rounded-full border border-violet-400/40 bg-[#8B5CF6]/20 px-3 text-xs font-semibold text-[#EDE9FE] transition hover:bg-[#8B5CF6]/35"
              >
                {artist}
                <X className="h-3.5 w-3.5" />
              </button>
            ))}
          </div>
        )}

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
            <input
              type="text"
              value={artistQuery}
              onChange={(e) => setArtistQuery(e.target.value)}
              placeholder="Search suggested artists…"
              aria-label="Search suggested artists"
              className="min-h-11 w-full rounded-xl border border-white/10 bg-[#120d22] pl-10 pr-9 text-sm text-white placeholder-zinc-500 focus:border-violet-400/70 focus:outline-none"
            />
            {artistQuery && (
              <button
                type="button"
                onClick={() => setArtistQuery('')}
                aria-label="Clear artist search"
                className="absolute right-2.5 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-full text-zinc-400 hover:bg-white/10 hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          <div className="flex gap-2">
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
              placeholder="Add any artist by name…"
              aria-label="Add custom artist"
              className="min-h-11 min-w-0 flex-1 rounded-xl border border-white/10 bg-[#120d22] px-3.5 text-sm text-white placeholder-zinc-500 focus:border-violet-400/70 focus:outline-none"
            />
            <button
              type="button"
              onClick={addCustomArtist}
              disabled={!customArtist.trim() || favoriteArtists.length >= MAX_ARTISTS}
              className="inline-flex min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-white/15 bg-white/10 px-4 text-xs font-bold text-white transition hover:bg-white/20 disabled:opacity-45"
            >
              <Plus className="h-4 w-4" />
              Add
            </button>
          </div>
        </div>

        {filteredArtistCatalog.length > 0 ? (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {filteredArtistCatalog.map((art) => {
              const selected = favoriteArtists.some(
                (a) => a.toLowerCase() === art.name.toLowerCase()
              );
              const disabled = !selected && favoriteArtists.length >= MAX_ARTISTS;
              return (
                <button
                  key={art.name}
                  type="button"
                  aria-pressed={selected}
                  disabled={disabled}
                  onClick={() => toggleArtist(art.name)}
                  className={`flex min-h-14 items-center gap-2.5 rounded-xl border p-2 text-left transition disabled:opacity-45 ${
                    selected
                      ? 'border-violet-400/80 bg-[#8B5CF6]/20'
                      : 'border-white/[0.08] bg-[#120d22] hover:border-white/20 hover:bg-[#18122b]'
                  }`}
                >
                  {art.image ? (
                    <CoverImage
                      src={art.image}
                      alt={art.name}
                      className="h-9 w-9 shrink-0 rounded-full object-cover"
                    />
                  ) : (
                    <span
                      aria-hidden="true"
                      className={`grid h-9 w-9 shrink-0 place-items-center rounded-full text-xs font-bold ${
                        selected ? 'bg-[#8B5CF6] text-white' : 'bg-white/10 text-zinc-200'
                      }`}
                    >
                      {getInitials(art.name)}
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-xs font-bold text-white">{art.name}</div>
                    <div className="truncate text-[11px] text-zinc-400">{art.meta}</div>
                  </div>
                  {selected && <Check className="h-4 w-4 shrink-0 text-[#C4B5FD]" />}
                </button>
              );
            })}
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.07] bg-[#120d22] px-4 py-3 text-xs text-zinc-400">
            <span>No suggested artists match &ldquo;{artistQuery.trim()}&rdquo;. You can still add them by name above.</span>
            <button
              type="button"
              onClick={() => setArtistQuery('')}
              className="font-semibold text-[#C4B5FD] hover:text-white"
            >
              Clear search
            </button>
          </div>
        )}
      </section>

      {/* Section 6: Feed Quality Controls */}
      <section className="space-y-3 border-t border-white/[0.08] pt-6">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-[#A78BFA]" />
          <h2 className="text-base font-bold text-white">Feed Quality</h2>
        </div>

        <label className="flex min-h-[64px] cursor-pointer items-center justify-between gap-4 border-b border-white/[0.06] py-3">
          <div className="min-w-0">
            <div className="text-sm font-semibold text-white">Strict junk filter</div>
            <div className="mt-0.5 text-xs text-zinc-400">
              Blocks DJ mixes, jukeboxes, piracy rips, mashups, trailers, and spam uploaders.
            </div>
          </div>
          <input
            type="checkbox"
            checked={junkFilterEnabled}
            onChange={(e) => setJunkFilterEnabled(e.target.checked)}
            className="h-5 w-5 shrink-0 accent-[#8B5CF6]"
          />
        </label>

        <label className="flex min-h-[64px] cursor-pointer items-center justify-between gap-4 py-3">
          <div className="min-w-0">
            <div className="text-sm font-semibold text-white">Prioritize vocal songs with lyrics</div>
            <div className="mt-0.5 text-xs text-zinc-400">
              Favors real vocal songs over karaoke, instrumental, and filler tracks.
            </div>
          </div>
          <input
            type="checkbox"
            checked={prioritizeLyrics}
            onChange={(e) => setPrioritizeLyrics(e.target.checked)}
            className="h-5 w-5 shrink-0 accent-[#8B5CF6]"
          />
        </label>
      </section>

      {/* Sticky Action Bar with 2-click inline reset confirmation */}
      <div className="sticky bottom-3 z-20 flex flex-nowrap items-center justify-between gap-2 rounded-2xl border border-violet-300/20 bg-[#0d0819]/95 px-3 py-2.5 shadow-2xl backdrop-blur-xl">
        {confirmingReset ? (
          <div className="flex min-w-0 flex-nowrap items-center gap-1.5">
            <span className="hidden truncate text-xs font-medium text-zinc-300 sm:inline">Reset taste picks?</span>
            <button
              type="button"
              onClick={() => {
                setConfirmingReset(false);
                onReset();
                onBack();
              }}
              className="min-h-9 shrink-0 whitespace-nowrap rounded-full bg-red-500/90 px-3 text-xs font-bold text-white hover:bg-red-500"
            >
              Confirm reset
            </button>
            <button
              type="button"
              onClick={() => setConfirmingReset(false)}
              className="min-h-9 shrink-0 whitespace-nowrap rounded-full px-2.5 text-xs font-semibold text-zinc-400 hover:text-white"
            >
              Keep
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmingReset(true)}
            className="inline-flex min-h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 text-xs font-semibold text-zinc-400 hover:bg-white/[0.07] hover:text-white"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span className="sm:hidden">Reset</span>
            <span className="hidden sm:inline">Reset taste</span>
          </button>
        )}

        <div className="ml-auto flex shrink-0 flex-nowrap items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={onBack}
            className="min-h-9 whitespace-nowrap rounded-full px-3 text-xs font-bold text-zinc-300 hover:text-white"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="musickk-glow-btn min-h-9 whitespace-nowrap rounded-full px-4 text-xs font-extrabold sm:px-5"
          >
            <span className="sm:hidden">Save</span>
            <span className="hidden sm:inline">Save Preferences</span>
          </button>
        </div>
      </div>
    </div>
  );
}
