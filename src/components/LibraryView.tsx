import {
  Clock3,
  Heart,
  ListMusic,
  Play,
  Plus,
  Search,
  Trash2,
  UserCheck,
  Video,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { SEED_PLAYLISTS } from '../data/catalog';
import type { ArtistTarget, CuratedPlaylist, FollowedArtist, Track } from '../types/music';
import { extractPrimaryArtistName } from '../utils/artistProfile';
import { isCollectionFullyDownloaded } from '../utils/offlineStore';
import { formatTrackArtist, formatTrackTitle } from '../utils/trackMetadata';
import { CoverImage } from './CoverImage';
import { DownloadButton, DownloadGlyph } from './DownloadButton';

type LibraryFilter = 'playlists' | 'liked' | 'artists' | 'imported' | 'recent';

interface LibraryViewProps {
  likedMap: Record<string, Track>;
  playlists: CuratedPlaylist[];
  recentlyPlayed: Track[];
  followedArtists?: FollowedArtist[];
  currentTrackId?: string;
  isPlaying: boolean;
  downloadedIds: Set<string>;
  downloadingIds: Set<string>;
  onPlayList: (tracks: Track[], startIndex: number) => void;
  onOpenPlaylist: (pl: CuratedPlaylist) => void;
  onEnqueue: (track: Track) => void;
  onToggleLike: (track: Track) => void;
  onToggleDownload: (track: Track) => void;
  onDownloadAll?: (tracks: Track[]) => void;
  onAddToPlaylist: (track: Track) => void;
  onOpenCreatePlaylist: () => void;
  onDeletePlaylist: (playlistId: string) => void;
  onOpenVideoQuery: (query: string) => void;
  onOpenArtist?: (artist: ArtistTarget) => void;
  onToggleFollowArtist?: (artist: ArtistTarget) => void;
}

const TABS: { id: LibraryFilter; label: string }[] = [
  { id: 'playlists', label: 'Playlists' },
  { id: 'liked', label: 'Liked Songs' },
  { id: 'artists', label: 'Artists' },
  { id: 'imported', label: 'Imported' },
  { id: 'recent', label: 'Recent' },
];

function matchesQuery(value: string, query: string) {
  return value.toLocaleLowerCase().includes(query);
}

export function LibraryView({
  likedMap,
  playlists,
  recentlyPlayed,
  followedArtists = [],
  currentTrackId,
  isPlaying,
  downloadedIds,
  downloadingIds,
  onPlayList,
  onOpenPlaylist,
  onEnqueue,
  onToggleLike,
  onToggleDownload,
  onDownloadAll,
  onAddToPlaylist,
  onOpenCreatePlaylist,
  onDeletePlaylist,
  onOpenVideoQuery,
  onOpenArtist,
  onToggleFollowArtist,
}: LibraryViewProps) {
  const [filter, setFilter] = useState<LibraryFilter>('playlists');
  const [query, setQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);

  const likedTracks = useMemo(() => Object.values(likedMap), [likedMap]);
  const normalizedQuery = query.trim().toLocaleLowerCase();

  const visiblePlaylists = useMemo(
    () =>
      playlists.filter(
        (playlist) =>
          (filter !== 'imported' || Boolean(playlist.sourcePageUrl)) &&
          (!normalizedQuery ||
            matchesQuery(`${playlist.name} ${playlist.description}`, normalizedQuery) ||
            playlist.tracks.some((track) =>
              matchesQuery(`${track.name} ${track.artist}`, normalizedQuery)
            ))
      ),
    [playlists, normalizedQuery, filter]
  );

  const visibleCuratedPlaylists = useMemo(
    () =>
      filter !== 'playlists'
        ? []
        : SEED_PLAYLISTS.filter(
            (playlist) =>
              !normalizedQuery ||
              matchesQuery(`${playlist.name} ${playlist.description}`, normalizedQuery) ||
              playlist.tracks.some((track) =>
                matchesQuery(`${track.name} ${track.artist}`, normalizedQuery)
              )
          ),
    [normalizedQuery, filter]
  );

  const visibleFollowedArtists = useMemo(
    () =>
      [...followedArtists]
        .sort((a, b) => (b.followedAtMs || 0) - (a.followedAtMs || 0))
        .filter(
          (artist) =>
            !normalizedQuery ||
            matchesQuery(
              `${artist.name} ${artist.genre || ''} ${artist.language || ''}`,
              normalizedQuery
            )
        ),
    [followedArtists, normalizedQuery]
  );

  const visibleLiked = useMemo(
    () =>
      likedTracks.filter(
        (track) =>
          !normalizedQuery ||
          matchesQuery(`${track.name} ${track.artist} ${track.albumName}`, normalizedQuery)
      ),
    [likedTracks, normalizedQuery]
  );

  const visibleRecent = useMemo(
    () =>
      recentlyPlayed.filter(
        (track) =>
          !normalizedQuery ||
          matchesQuery(`${track.name} ${track.artist} ${track.albumName}`, normalizedQuery)
      ),
    [recentlyPlayed, normalizedQuery]
  );

  return (
    <section aria-label="Your library" className="mx-auto w-full max-w-5xl space-y-5 pb-12 pt-1">
      {/* Bold minimal header matching Screen 5 */}
      <header className="flex items-center justify-between gap-3 px-0.5">
        <h1 className="text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
          Your Library
        </h1>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setSearchOpen((prev) => {
                if (prev) setQuery('');
                return !prev;
              });
            }}
            aria-label="Toggle library search"
            className={`grid h-10 w-10 place-items-center rounded-full transition-colors ${
              searchOpen
                ? 'bg-[#8B5CF6]/20 text-[#DDD6FE]'
                : 'text-zinc-200 hover:bg-white/[0.08] hover:text-white'
            }`}
          >
            {searchOpen ? <X className="h-5 w-5" /> : <Search className="h-5 w-5" />}
          </button>
          <button
            type="button"
            onClick={onOpenCreatePlaylist}
            aria-label="Create playlist"
            className="grid h-10 w-10 place-items-center rounded-full text-white transition-colors hover:bg-white/[0.08]"
          >
            <Plus className="h-6 w-6" />
          </button>
        </div>
      </header>

      {/* Expandable Inline Search */}
      {searchOpen && (
        <label className="flex h-11 w-full items-center gap-2.5 rounded-2xl border border-violet-300/18 bg-[#151024] px-4 text-zinc-400 focus-within:border-violet-400/50">
          <Search className="h-4 w-4 shrink-0" />
          <input
            type="search"
            autoFocus
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Filter playlists, liked songs, artists..."
            aria-label="Search your library"
            className="w-full min-w-0 bg-transparent text-sm text-white outline-none placeholder:text-zinc-500"
          />
        </label>
      )}

      {/* Glowing Violet Pill Tabs */}
      <div
        className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]"
        role="tablist"
        aria-label="Library filters"
      >
        {TABS.map((item) => {
          const active = filter === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setFilter(item.id)}
              className={`shrink-0 rounded-full px-4 py-1.5 text-xs font-bold transition-all ${
                active
                  ? 'musickk-glow-btn'
                  : 'border border-white/10 bg-[#151024] text-zinc-300 hover:bg-[#22193a] hover:text-white'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      {/* Playlists / Imported Tab */}
      {(filter === 'playlists' || filter === 'imported') && (
        <div className="space-y-1">
          {filter === 'playlists' && !query && (
            <button
              type="button"
              onClick={onOpenCreatePlaylist}
              className="group flex w-full items-center gap-3.5 rounded-2xl px-2 py-2.5 text-left transition-colors hover:bg-white/[0.06]"
            >
              <span className="grid h-14 w-14 shrink-0 place-items-center rounded-xl border border-violet-300/18 bg-[#151024] text-white transition-colors group-hover:border-violet-400/50 group-hover:bg-[#8B5CF6]/20">
                <Plus className="h-6 w-6" />
              </span>
              <span className="text-sm font-bold text-white">Create Playlist</span>
            </button>
          )}

          {visiblePlaylists.length === 0 ? (
            <div className="flex flex-col items-center rounded-2xl border border-dashed border-white/[0.12] bg-white/[0.02] px-5 py-7 text-center">
              <div className="grid h-11 w-11 place-items-center rounded-2xl bg-[#8B5CF6]/15 text-[#A78BFA]">
                <ListMusic className="h-5 w-5" />
              </div>
              <p className="mt-2.5 text-sm font-bold text-white">
                {query
                  ? 'No matching playlists'
                  : filter === 'imported'
                    ? 'No imported playlists yet'
                    : 'Your first playlist starts here'}
              </p>
              <p className="mt-1 max-w-sm text-xs leading-5 text-zinc-500">
                {query
                  ? 'Try another title or track name.'
                  : filter === 'imported'
                    ? 'Paste a Spotify or YouTube Music link to import tracks.'
                    : 'Create a collection for your mood, favorites, or late-night rotation.'}
              </p>
            </div>
          ) : (
            visiblePlaylists.map((playlist) => (
              <article
                key={playlist.id}
                className="group flex items-center gap-3.5 rounded-2xl px-2 py-2 transition-colors hover:bg-white/[0.06]"
              >
                <button
                  type="button"
                  onClick={() => onOpenPlaylist(playlist)}
                  aria-label={`Open playlist ${playlist.name}`}
                  className="relative h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-[#151024] ring-1 ring-white/[0.08]"
                >
                  <CoverImage
                    src={playlist.image || playlist.tracks[0]?.image}
                    alt={playlist.name}
                    className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                  />
                </button>
                <button
                  type="button"
                  onClick={() => onOpenPlaylist(playlist)}
                  className="min-w-0 flex-1 text-left"
                >
                  <div className="truncate text-[15px] font-bold text-white">
                    {playlist.name}
                  </div>
                  <div className="mt-0.5 truncate text-xs text-zinc-400">
                    {playlist.tracks.length} {playlist.tracks.length === 1 ? 'song' : 'songs'}
                    {playlist.sourcePageUrl ? ' · Imported' : ''}
                  </div>
                </button>
                <div className="flex shrink-0 items-center gap-1">
                  {playlist.tracks.length > 0 && (
                    <button
                      type="button"
                      onClick={() => onPlayList(playlist.tracks, 0)}
                      aria-label={`Play ${playlist.name}`}
                      className="grid h-9 w-9 place-items-center rounded-full text-zinc-300 transition hover:bg-[#8B5CF6] hover:text-white"
                    >
                      <Play className="h-4 w-4 fill-current pl-0.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onDeletePlaylist(playlist.id)}
                    aria-label={`Delete playlist ${playlist.name}`}
                    className="grid h-9 w-9 place-items-center rounded-full text-zinc-500 transition hover:bg-red-500/15 hover:text-red-300"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </article>
            ))
          )}

          {visibleCuratedPlaylists.length > 0 && (
            <div className="pt-4">
              <h2 className="px-2 pb-1.5 text-xs font-bold uppercase tracking-wider text-zinc-400">
                Curated Mixes
              </h2>
              <div className="space-y-1">
                {visibleCuratedPlaylists.map((playlist) => (
                  <article
                    key={playlist.id}
                    className="group flex items-center gap-3.5 rounded-2xl px-2 py-2 transition-colors hover:bg-white/[0.06]"
                  >
                    <button
                      type="button"
                      onClick={() => onOpenPlaylist(playlist)}
                      aria-label={`Open playlist ${playlist.name}`}
                      className="relative h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-[#151024] ring-1 ring-white/[0.08]"
                    >
                      <CoverImage
                        src={playlist.image || playlist.tracks[0]?.image}
                        alt={playlist.name}
                        className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                      />
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenPlaylist(playlist)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="truncate text-[15px] font-bold text-white">
                        {playlist.name}
                      </div>
                      <div className="mt-0.5 truncate text-xs text-zinc-400">
                        {playlist.tracks.length} {playlist.tracks.length === 1 ? 'song' : 'songs'} · Curated
                      </div>
                    </button>
                    {playlist.tracks.length > 0 && (
                      <button
                        type="button"
                        onClick={() => onPlayList(playlist.tracks, 0)}
                        aria-label={`Play ${playlist.name}`}
                        className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-zinc-300 transition hover:bg-[#8B5CF6] hover:text-white"
                      >
                        <Play className="h-4 w-4 fill-current pl-0.5" />
                      </button>
                    )}
                  </article>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Liked Songs Tab */}
      {filter === 'liked' && (
        <div className="space-y-3">
          {visibleLiked.length > 0 && (() => {
            const likedDownloadable = visibleLiked.some(
              (t) => t.offlineAvailable !== false && t.sourceProvider !== 'Jamendo'
            );
            const likedAllDownloaded = isCollectionFullyDownloaded(visibleLiked, downloadedIds);
            const likedAnyDownloading = visibleLiked.some((t) => downloadingIds.has(t.id));
            return (
            <div className="flex flex-wrap items-center justify-between gap-2 px-1">
              <span className="text-xs font-semibold text-zinc-400">
                {visibleLiked.length} saved {visibleLiked.length === 1 ? 'song' : 'songs'}
              </span>
              <div className="flex items-center gap-2">
                {onDownloadAll && (
                  <button
                    type="button"
                    disabled={likedAnyDownloading || !likedDownloadable}
                    onClick={() => onDownloadAll(visibleLiked)}
                    aria-pressed={likedAllDownloaded}
                    className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold transition disabled:opacity-45 ${
                      likedAllDownloaded
                        ? 'bg-[#8B5CF6]/25 text-[#DDD6FE] ring-1 ring-violet-400/50'
                        : 'border border-white/12 bg-white/[0.06] text-zinc-200 hover:bg-white/[0.12] hover:text-white'
                    }`}
                  >
                    <DownloadGlyph
                      downloaded={likedAllDownloaded}
                      downloading={likedAnyDownloading}
                      className={`h-3.5 w-3.5 ${likedAllDownloaded ? 'text-[#8B5CF6]' : ''}`}
                    />
                    {likedAnyDownloading ? 'Saving…' : likedAllDownloaded ? 'Downloaded' : 'Download all'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onPlayList(visibleLiked, 0)}
                  className="musickk-glow-btn inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-extrabold"
                >
                  <Play className="h-3.5 w-3.5 fill-current" />
                  Play all
                </button>
              </div>
            </div>
            );
          })()}

          {visibleLiked.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-white/[0.12] bg-white/[0.02] px-5 py-10 text-center">
              <Heart className="mx-auto h-6 w-6 text-[#A78BFA]" />
              <p className="mt-2.5 text-sm font-bold text-white">
                {query ? 'No matching liked songs' : 'No liked songs yet'}
              </p>
              <p className="mt-1 text-xs text-zinc-500">
                Tap the heart on any song to keep it here.
              </p>
            </div>
          ) : (
            <div className="space-y-0.5">
              {visibleLiked.map((track, index) => (
                <LibraryTrackRow
                  key={track.id}
                  track={track}
                  index={index}
                  currentTrackId={currentTrackId}
                  isPlaying={isPlaying}
                  isLiked
                  downloaded={downloadedIds.has(track.id)}
                  downloading={downloadingIds.has(track.id)}
                  onPlay={() => onPlayList(visibleLiked, index)}
                  onEnqueue={() => onEnqueue(track)}
                  onToggleLike={() => onToggleLike(track)}
                  onToggleDownload={() => onToggleDownload(track)}
                  onAddToPlaylist={() => onAddToPlaylist(track)}
                  onOpenVideo={() =>
                    onOpenVideoQuery(`${track.name} ${track.artist} official music video`)
                  }
                  onOpenArtist={onOpenArtist}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {/* Artists Tab */}
      {filter === 'artists' && (
        <div className="space-y-1">
          {visibleFollowedArtists.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-white/[0.12] bg-white/[0.02] px-5 py-10 text-center">
              <UserCheck className="mx-auto h-6 w-6 text-[#A78BFA]" />
              <p className="mt-2.5 text-sm font-bold text-white">
                {query ? 'No matching followed artists' : 'No followed artists yet'}
              </p>
              <p className="mt-1 text-xs text-zinc-500">
                Open any artist page and tap Follow to keep them here.
              </p>
            </div>
          ) : (
            visibleFollowedArtists.map((artist) => (
              <article
                key={`lib-art-${artist.id}`}
                className="group flex items-center gap-3.5 rounded-2xl px-2 py-2 transition-colors hover:bg-white/[0.06]"
              >
                <button
                  type="button"
                  onClick={() => onOpenArtist?.(artist)}
                  aria-label={`Open ${artist.name}`}
                  className="h-14 w-14 shrink-0 overflow-hidden rounded-full bg-[#151024] ring-1 ring-white/10"
                >
                  <CoverImage
                    src={artist.image}
                    alt={artist.name}
                    className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                  />
                </button>
                <button
                  type="button"
                  onClick={() => onOpenArtist?.(artist)}
                  className="min-w-0 flex-1 text-left"
                >
                  <div className="truncate text-[15px] font-bold text-white">{artist.name}</div>
                  <div className="mt-0.5 truncate text-xs text-zinc-400">
                    {[artist.genre || 'Artist', artist.language].filter(Boolean).join(' · ')}
                  </div>
                </button>
                {onToggleFollowArtist && (
                  <button
                    type="button"
                    onClick={() => onToggleFollowArtist(artist)}
                    aria-label={`Unfollow ${artist.name}`}
                    className="shrink-0 rounded-full border border-violet-400/35 bg-[#8B5CF6]/15 px-3 py-1 text-xs font-bold text-[#DDD6FE] hover:bg-[#8B5CF6]/30"
                  >
                    Following
                  </button>
                )}
              </article>
            ))
          )}
        </div>
      )}

      {/* Recently Played Tab */}
      {filter === 'recent' && (
        <div className="space-y-0.5">
          {visibleRecent.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-white/[0.12] bg-white/[0.02] px-5 py-10 text-center">
              <Clock3 className="mx-auto h-6 w-6 text-[#A78BFA]" />
              <p className="mt-2.5 text-sm font-bold text-white">
                {query ? 'No matching listening history' : 'Nothing played recently'}
              </p>
              <p className="mt-1 text-xs text-zinc-500">
                Tracks you play will show up here automatically.
              </p>
            </div>
          ) : (
            visibleRecent.slice(0, 40).map((track, index) => (
              <LibraryTrackRow
                key={`recent-${track.id}-${index}`}
                track={track}
                index={index}
                currentTrackId={currentTrackId}
                isPlaying={isPlaying}
                isLiked={Boolean(likedMap[track.id])}
                downloaded={downloadedIds.has(track.id)}
                downloading={downloadingIds.has(track.id)}
                onPlay={() => onPlayList(visibleRecent, index)}
                onEnqueue={() => onEnqueue(track)}
                onToggleLike={() => onToggleLike(track)}
                onToggleDownload={() => onToggleDownload(track)}
                onAddToPlaylist={() => onAddToPlaylist(track)}
                onOpenVideo={() =>
                  onOpenVideoQuery(`${track.name} ${track.artist} official music video`)
                }
                onOpenArtist={onOpenArtist}
              />
            ))
          )}
        </div>
      )}
    </section>
  );
}

interface LibraryTrackRowProps {
  track: Track;
  index: number;
  currentTrackId?: string;
  isPlaying: boolean;
  isLiked: boolean;
  downloaded: boolean;
  downloading: boolean;
  onPlay: () => void;
  onEnqueue: () => void;
  onToggleLike: () => void;
  onToggleDownload: () => void;
  onAddToPlaylist: () => void;
  onOpenVideo: () => void;
  onOpenArtist?: (artist: ArtistTarget) => void;
}

function LibraryTrackRow({
  track,
  index,
  currentTrackId,
  isPlaying,
  isLiked,
  downloaded,
  downloading,
  onPlay,
  onEnqueue,
  onToggleLike,
  onToggleDownload,
  onAddToPlaylist,
  onOpenVideo,
  onOpenArtist,
}: LibraryTrackRowProps) {
  const isCurrent = track.id === currentTrackId;
  const primaryArtist = extractPrimaryArtistName(track.artist);
  const displayTitle = formatTrackTitle(track.name, track.artist, track.albumName);
  const displayArtist = formatTrackArtist(track.artist);
  return (
    <article
      className={`group flex min-w-0 items-center gap-3 rounded-2xl px-2 py-2 transition-colors hover:bg-white/[0.06] ${
        isCurrent ? 'bg-[#8B5CF6]/14' : ''
      }`}
    >
      <button
        type="button"
        onClick={onPlay}
        aria-label={`Play ${displayTitle}`}
        className="relative h-12 w-12 shrink-0 overflow-hidden rounded-xl bg-black ring-1 ring-white/[0.08]"
      >
        <CoverImage src={track.image} alt={displayTitle} className="h-full w-full object-cover" />
        {isCurrent && isPlaying && (
          <span className="absolute inset-0 grid place-items-center bg-black/50 text-xs font-bold text-[#A78BFA]">
            ♫
          </span>
        )}
      </button>
      <div className="min-w-0 flex-1">
        <button type="button" onClick={onPlay} className="block max-w-full truncate text-left">
          <span
            title={track.name}
            className={`block truncate text-sm font-bold ${
              isCurrent ? 'text-[#A78BFA]' : 'text-zinc-100'
            }`}
          >
            {displayTitle}
          </span>
        </button>
        <div className="mt-0.5 flex min-w-0 items-center truncate text-xs text-zinc-400">
          {onOpenArtist && primaryArtist && primaryArtist !== 'Unknown Artist' ? (
            <button
              type="button"
              onClick={() => onOpenArtist({ id: '', name: primaryArtist, image: '' })}
              className="truncate text-left hover:text-white hover:underline"
              title={track.artist}
            >
              {displayArtist}
            </button>
          ) : (
            <span className="truncate" title={track.artist}>{displayArtist}</span>
          )}
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-0.5">
        <DownloadButton
          trackName={track.name}
          downloaded={downloaded}
          downloading={downloading}
          onClick={onToggleDownload}
          disabled={track.offlineAvailable === false || track.sourceProvider === 'Jamendo'}
          disabledReason="This provider supports online listening only"
          size="xs"
        />
        <button
          type="button"
          onClick={onToggleLike}
          aria-label={isLiked ? `Unlike ${track.name}` : `Like ${track.name}`}
          className={`grid h-8 w-8 place-items-center rounded-full transition hover:bg-white/[0.08] ${
            isLiked ? 'text-[#A78BFA]' : 'text-zinc-500 hover:text-white'
          }`}
        >
          <Heart className={`h-4 w-4 ${isLiked ? 'fill-current' : ''}`} />
        </button>
        <button
          type="button"
          onClick={onEnqueue}
          aria-label={`Add ${track.name} to queue`}
          title="Add to queue"
          className="hidden h-8 w-8 place-items-center rounded-full text-zinc-500 transition hover:bg-white/[0.08] hover:text-white sm:grid"
        >
          <Plus className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={onAddToPlaylist}
          aria-label={`Add ${track.name} to a playlist`}
          title="Add to playlist"
          className="hidden h-8 w-8 place-items-center rounded-full text-zinc-500 transition hover:bg-white/[0.08] hover:text-white sm:grid"
        >
          <ListMusic className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={onOpenVideo}
          aria-label={`Find video for ${track.name}`}
          title="Find video"
          className="hidden h-8 w-8 place-items-center rounded-full text-zinc-500 transition hover:bg-white/[0.08] hover:text-white md:grid"
        >
          <Video className="h-4 w-4" />
        </button>
        <span className="hidden w-6 text-right font-mono text-[10px] text-zinc-600 lg:inline">
          {index + 1}
        </span>
      </div>
    </article>
  );
}
