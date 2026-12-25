import {
  ArrowDown,
  ArrowUp,
  Clock,
  Heart,
  ListPlus,
  Play,
  Plus,
  Search,
  Shuffle,
  Video,
  X,
} from 'lucide-react';
import { useState } from 'react';
import type { CollectionTarget, MusicLanguage, MusicRegion, Track } from '../types/music';
import { extractPrimaryArtistName } from '../utils/artistProfile';
import { isCollectionFullyDownloaded } from '../utils/offlineStore';
import { formatTime, sortTracks } from '../utils/playerEngine';
import { getDisplayTrackMeta } from '../utils/trackMetadata';
import { CoverImage } from './CoverImage';
import { DownloadButton, DownloadGlyph } from './DownloadButton';
import { SuggestedMusic } from './SuggestedMusic';

interface CollectionViewProps {
  collection: CollectionTarget;
  currentTrackId?: string;
  isPlaying: boolean;
  likedMap: Record<string, Track>;
  downloadedIds: Set<string>;
  downloadingIds: Set<string>;
  onPlayList: (tracks: Track[], startIndex: number, shuffle?: boolean) => void;
  onToggleLike: (track: Track) => void;
  onToggleDownload: (track: Track) => void;
  onDownloadAll: (tracks: Track[]) => void;
  onEnqueue: (track: Track) => void;
  onAddToPlaylist: (track: Track) => void;
  onOpenVideo: (track: Track) => void;
  onOpenArtistName?: (artistName: string) => void;
  isUserEditable?: boolean;
  onMoveTrack?: (fromIndex: number, toIndex: number) => void;
  onRemoveTrack?: (removeIndex: number) => void;
  suggestionCandidates: Track[];
  region?: MusicRegion;
  preferredLanguages?: MusicLanguage[];
}

export function CollectionView({
  collection,
  currentTrackId,
  isPlaying,
  likedMap,
  downloadedIds,
  downloadingIds,
  onPlayList,
  onToggleLike,
  onToggleDownload,
  onDownloadAll,
  onEnqueue,
  onAddToPlaylist,
  onOpenVideo,
  onOpenArtistName,
  isUserEditable = false,
  onMoveTrack,
  onRemoveTrack,
  suggestionCandidates,
  region,
  preferredLanguages,
}: CollectionViewProps) {
  const [filterText, setFilterText] = useState('');
  const [sortBy, setSortBy] = useState<'default' | 'title' | 'artist' | 'duration'>('default');
  const [showFilterBar, setShowFilterBar] = useState(false);

  const filtered = collection.tracks.filter((t) => {
    const q = filterText.trim().toLowerCase();
    if (!q) return true;
    return (
      t.name.toLowerCase().includes(q) ||
      t.artist.toLowerCase().includes(q) ||
      t.albumName.toLowerCase().includes(q)
    );
  });

  const sorted = sortTracks(filtered, sortBy);
  const totalSeconds = sorted.reduce((acc, t) => acc + (t.duration || 0), 0);
  const totalMins = Math.round(totalSeconds / 60);
  const hours = Math.floor(totalMins / 60);
  const remMins = totalMins % 60;
  const durationLabel =
    totalMins <= 0
      ? ''
      : hours > 0
        ? ` · ${hours}h ${remMins}m`
        : ` · ${totalMins} min`;

  const allDownloaded = isCollectionFullyDownloaded(sorted, downloadedIds);
  const hasDownloadable = sorted.some(
    (t) => t.offlineAvailable !== false && t.sourceProvider !== 'Jamendo'
  );
  const anyDownloading = sorted.some((t) => downloadingIds.has(t.id));

  return (
    <section aria-label={collection.title} className="mx-auto w-full max-w-5xl pb-12">
      {/* Full-bleed atmospheric artwork hero matching Screen 6 */}
      <div className="relative -mx-4 -mt-2 overflow-hidden sm:mx-0 sm:mt-0 sm:rounded-3xl">
        <div className="absolute inset-0" aria-hidden="true">
          <CoverImage
            src={collection.image}
            alt=""
            className="h-full w-full scale-105 object-cover object-center opacity-70"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#06040b]/25 via-[#06040b]/70 to-[#06040b]" />
        </div>

        <div className="relative z-10 flex flex-col justify-end px-5 pb-5 pt-28 sm:flex-row sm:items-end sm:gap-6 sm:px-7 sm:pb-7 sm:pt-20">
          <CoverImage
            src={collection.image}
            alt={collection.title}
            className={`hidden h-40 w-40 shrink-0 object-cover shadow-2xl ring-1 ring-white/15 sm:block ${
              collection.kind === 'artist' ? 'rounded-full' : 'rounded-2xl'
            }`}
          />

          <div className="min-w-0 flex-1">
            <h1 className="text-3xl font-extrabold tracking-tight text-white drop-shadow sm:text-5xl">
              {collection.title}
            </h1>
            <p className="mt-1.5 font-mono-num text-xs font-medium text-zinc-200/90 sm:text-sm">
              {filterText.trim()
                ? `${sorted.length} of ${collection.tracks.length} ${collection.tracks.length === 1 ? 'song' : 'songs'}`
                : `${sorted.length} ${sorted.length === 1 ? 'song' : 'songs'}`}
              {durationLabel}
            </p>
            {collection.subtitle && (
              <p className="mt-1 line-clamp-2 max-w-xl text-xs text-zinc-300/80">
                {collection.subtitle}
              </p>
            )}
            {collection.sourcePageUrl && (
              <a
                href={collection.sourcePageUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-2 inline-flex text-xs font-semibold text-[#A78BFA] hover:underline"
              >
                Imported from Spotify · View original
              </a>
            )}
            {typeof collection.sourceEntriesReceived === 'number' && (
              <div className="mt-3 flex flex-wrap gap-2 text-[11px] font-semibold">
                <span className="rounded-full bg-black/45 px-2.5 py-0.5 text-zinc-200">
                  {collection.sourceEntriesReceived} entries
                </span>
                <span className="rounded-full bg-[#8B5CF6]/25 px-2.5 py-0.5 text-[#DDD6FE]">
                  {collection.matchedTrackCount ?? 0} matched
                </span>
                {(collection.unmatchedTrackCount ?? 0) > 0 && (
                  <span className="rounded-full bg-amber-400/15 px-2.5 py-0.5 text-amber-200">
                    {collection.unmatchedTrackCount} metadata only
                  </span>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {collection.spotifyEmbedUrl && (
        <div className="mt-5 rounded-2xl border border-white/10 bg-[#120d20] p-4">
          <div className="mb-1 text-sm font-bold text-white">Listen on Spotify</div>
          <p className="mb-3 text-xs leading-relaxed text-zinc-400">
            Playback is handled by Spotify here. Sign in to Spotify in this browser if the player only offers previews.
          </p>
          <iframe
            title={`Spotify player for ${collection.title}`}
            src={collection.spotifyEmbedUrl}
            width="100%"
            height="352"
            frameBorder="0"
            allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
            allowFullScreen
            loading="lazy"
            className="w-full rounded-xl"
          />
        </div>
      )}

      {/* Action Bar matching Screen 6: Download, Shuffle, Glowing Violet Play, Search/Sort */}
      <div className="mt-3 flex items-center justify-between gap-3 px-1">
        <div className="flex items-center gap-3 sm:gap-4">
          {sorted.length > 0 && !collection.spotifyEmbedUrl && (
            <>
              <button
                type="button"
                onClick={() => onDownloadAll(sorted)}
                disabled={anyDownloading || !hasDownloadable}
                aria-label={
                  !hasDownloadable
                    ? `Offline download is unavailable for ${collection.title}`
                    : anyDownloading
                      ? `Downloading ${collection.title}`
                      : allDownloaded
                        ? `Remove downloaded tracks in ${collection.title}`
                        : `Download all songs in ${collection.title}`
                }
                aria-pressed={allDownloaded}
                className={`inline-flex h-10 items-center gap-2 rounded-full px-3.5 text-xs font-bold transition-all disabled:cursor-not-allowed disabled:opacity-45 ${
                  allDownloaded
                    ? 'bg-[#8B5CF6]/20 text-[#EDE9FE] ring-1 ring-violet-400/45'
                    : anyDownloading
                      ? 'bg-[#8B5CF6]/15 text-[#A78BFA]'
                      : 'border border-white/12 bg-white/[0.05] text-zinc-200 hover:bg-white/[0.1] hover:text-white'
                }`}
              >
                <DownloadGlyph
                  downloaded={allDownloaded}
                  downloading={anyDownloading}
                  className={`h-[17px] w-[17px] ${allDownloaded ? 'text-[#8B5CF6]' : ''}`}
                />
                <span>{anyDownloading ? 'Saving…' : allDownloaded ? 'Downloaded' : 'Download all'}</span>
              </button>

              <button
                type="button"
                onClick={() => onPlayList(sorted, 0, true)}
                aria-label={`Shuffle play ${collection.title}`}
                className="grid h-10 w-10 place-items-center rounded-full text-zinc-300 transition-colors hover:bg-white/[0.08] hover:text-white"
              >
                <Shuffle className="h-5 w-5" />
              </button>

              <button
                type="button"
                onClick={() => onPlayList(sorted, 0, false)}
                aria-label={`Play ${collection.title}`}
                className="musickk-glow-btn grid h-14 w-14 place-items-center rounded-full active:scale-95"
              >
                <Play className="h-6 w-6 fill-current pl-0.5" />
              </button>
            </>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowFilterBar((prev) => !prev)}
            aria-label="Filter or sort tracks"
            className={`grid h-9 w-9 place-items-center rounded-full transition-colors ${
              showFilterBar || filterText || sortBy !== 'default'
                ? 'bg-[#8B5CF6]/20 text-[#DDD6FE]'
                : 'text-zinc-300 hover:bg-white/[0.08] hover:text-white'
            }`}
          >
            <Search className="h-4 w-4" />
          </button>
        </div>
      </div>

      {showFilterBar && (
        <div className="mt-3 flex flex-wrap items-center gap-2 rounded-2xl border border-violet-300/12 bg-[#120d20] p-2.5">
          <div className="relative flex min-w-[160px] flex-1 items-center gap-2 rounded-xl border border-white/[0.08] bg-black/35 px-3 py-1.5 focus-within:border-violet-400/60">
            <Search className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
            <input
              type="text"
              autoFocus
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              placeholder="Filter tracks..."
              aria-label="Filter tracks in playlist"
              className="w-full bg-transparent pr-6 text-xs text-white placeholder-zinc-500 focus:outline-none"
            />
            {filterText && (
              <button
                type="button"
                onClick={() => setFilterText('')}
                aria-label="Clear track filter"
                className="absolute right-1.5 top-1/2 grid h-6 w-6 -translate-y-1/2 place-items-center rounded-full text-zinc-400 hover:bg-white/10 hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          <select
            aria-label="Sort tracks"
            value={sortBy}
            onChange={(e) =>
              setSortBy(e.target.value as 'default' | 'title' | 'artist' | 'duration')
            }
            className="rounded-xl border border-white/[0.08] bg-[#1a1330] px-3 py-1.5 text-xs font-semibold text-zinc-200 focus:border-violet-400/60 focus:outline-none"
          >
            <option value="default" className="bg-[#120d20] text-zinc-100">Custom order</option>
            <option value="title" className="bg-[#120d20] text-zinc-100">Title</option>
            <option value="artist" className="bg-[#120d20] text-zinc-100">Artist</option>
            <option value="duration" className="bg-[#120d20] text-zinc-100">Duration</option>
          </select>
        </div>
      )}

      {/* Clean Minimalist Track List matching Screen 6 */}
      {sorted.length === 0 ? (
        <div className="mt-6 flex flex-col items-center gap-3 rounded-2xl border border-white/[0.07] bg-white/[0.03] px-6 py-8 text-center text-sm text-zinc-400">
          {filterText.trim() ? (
            <>
              <p>No tracks match &ldquo;{filterText.trim()}&rdquo;.</p>
              <button
                type="button"
                onClick={() => setFilterText('')}
                className="rounded-full border border-violet-400/35 bg-[#8B5CF6]/15 px-4 py-1.5 text-xs font-bold text-[#EDE9FE] transition hover:bg-[#8B5CF6]/25"
              >
                Clear filter
              </button>
            </>
          ) : (
            <p>No tracks found here yet. Play or like songs to fill this collection.</p>
          )}
        </div>
      ) : (
        <div className="mt-5">
          <div className="hidden grid-cols-[28px_minmax(0,1.6fr)_minmax(0,1fr)_220px] items-center gap-3 border-b border-white/[0.07] px-3 pb-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 md:grid">
            <span className="text-center">#</span>
            <span>Title</span>
            <span>Album</span>
            <span className="flex items-center justify-end pr-2">
              <Clock className="h-3.5 w-3.5" />
            </span>
          </div>

          <div className="mt-1 space-y-0.5">
            {sorted.map((track, idx) => {
              const isCurrent = track.id === currentTrackId;
              const isLiked = Boolean(likedMap[track.id]);
              const isDownloaded = downloadedIds.has(track.id);
              const isDownloading = downloadingIds.has(track.id);
              const meta = getDisplayTrackMeta(track);
              const canEditOrder = isUserEditable && sortBy === 'default' && !filterText.trim();
              return (
                <div
                  key={`${collection.id}-${track.id}-${idx}`}
                  className={`group flex items-center gap-3 rounded-2xl px-2 py-2 transition-colors md:grid md:grid-cols-[28px_minmax(0,1.6fr)_minmax(0,1fr)_220px] md:px-3 ${
                    isCurrent ? 'bg-[#8B5CF6]/15' : 'hover:bg-white/[0.06]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      if (!collection.spotifyEmbedUrl) onPlayList(sorted, idx);
                    }}
                    disabled={Boolean(collection.spotifyEmbedUrl)}
                    className="hidden font-mono-num text-center text-xs text-zinc-500 group-hover:text-white md:block"
                    aria-label={`Play ${meta.title}`}
                  >
                    {isCurrent && isPlaying ? (
                      <span className="text-[#A78BFA]">♫</span>
                    ) : (
                      idx + 1
                    )}
                  </button>

                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        if (!collection.spotifyEmbedUrl) onPlayList(sorted, idx);
                      }}
                      disabled={Boolean(collection.spotifyEmbedUrl)}
                      aria-label={`Play ${meta.title}`}
                      className="h-12 w-12 shrink-0 overflow-hidden rounded-xl bg-black ring-1 ring-white/[0.07] md:h-10 md:w-10 md:rounded-lg"
                    >
                      <CoverImage
                        src={track.image}
                        alt={meta.title}
                        className="h-full w-full object-cover"
                      />
                    </button>
                    <div className="min-w-0 flex-1 text-left">
                      <button
                        type="button"
                        onClick={() => {
                          if (!collection.spotifyEmbedUrl) onPlayList(sorted, idx);
                        }}
                        disabled={Boolean(collection.spotifyEmbedUrl)}
                        title={track.name}
                        className={`block max-w-full truncate text-left text-sm font-bold ${
                          isCurrent ? 'text-[#A78BFA]' : 'text-white'
                        }`}
                      >
                        {meta.title}
                      </button>
                      {onOpenArtistName ? (
                        <button
                          type="button"
                          onClick={() => onOpenArtistName(extractPrimaryArtistName(track.artist))}
                          className="block max-w-full truncate text-left text-xs text-zinc-400 hover:text-white hover:underline"
                        >
                          {meta.artist}
                        </button>
                      ) : (
                        <div className="truncate text-xs text-zinc-400">{meta.artist}</div>
                      )}
                    </div>
                  </div>

                  <div className="hidden truncate text-xs text-zinc-400 md:block">
                    {meta.album}
                  </div>

                  <div className="flex shrink-0 items-center justify-end gap-1">
                    <DownloadButton
                      trackName={track.name}
                      downloaded={isDownloaded}
                      downloading={isDownloading}
                      onClick={() => onToggleDownload(track)}
                      disabled={track.offlineAvailable === false}
                      disabledReason="This provider supports online listening only"
                      size="xs"
                      className={
                        isDownloaded || isDownloading
                          ? 'opacity-100'
                          : 'hidden sm:inline-flex md:opacity-0 md:group-hover:opacity-100'
                      }
                    />
                    <button
                      type="button"
                      onClick={() => onToggleLike(track)}
                      aria-label={isLiked ? `Unlike ${track.name}` : `Like ${track.name}`}
                      className={`grid h-8 w-8 place-items-center rounded-full transition-colors ${
                        isLiked
                          ? 'text-[#A78BFA]'
                          : 'text-zinc-500 hover:text-white md:opacity-0 md:group-hover:opacity-100'
                      }`}
                    >
                      <Heart className={`h-4 w-4 ${isLiked ? 'fill-current' : ''}`} />
                    </button>
                    <button
                      type="button"
                      onClick={() => onEnqueue(track)}
                      aria-label={`Add ${track.name} to queue`}
                      title="Add to queue"
                      className="hidden h-8 w-8 place-items-center rounded-full text-zinc-400 hover:text-white sm:grid md:opacity-0 md:group-hover:opacity-100"
                    >
                      <ListPlus className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onAddToPlaylist(track)}
                      aria-label={`Add ${track.name} to playlist`}
                      title="Add to playlist"
                      className="hidden h-8 w-8 place-items-center rounded-full text-zinc-400 hover:text-white sm:grid md:opacity-0 md:group-hover:opacity-100"
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenVideo(track)}
                      aria-label={`Watch video for ${track.name}`}
                      title="Watch video"
                      className="hidden h-8 w-8 place-items-center rounded-full text-zinc-400 hover:text-white md:grid md:opacity-0 md:group-hover:opacity-100"
                    >
                      <Video className="h-4 w-4" />
                    </button>
                    {canEditOrder && onMoveTrack && (
                      <>
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => onMoveTrack(idx, idx - 1)}
                          aria-label={`Move ${meta.title} up`}
                          title="Move up"
                          className="grid h-7 w-7 place-items-center rounded-full text-zinc-500 hover:bg-white/[0.08] hover:text-white disabled:opacity-25 md:opacity-0 md:group-hover:opacity-100"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === sorted.length - 1}
                          onClick={() => onMoveTrack(idx, idx + 1)}
                          aria-label={`Move ${meta.title} down`}
                          title="Move down"
                          className="grid h-7 w-7 place-items-center rounded-full text-zinc-500 hover:bg-white/[0.08] hover:text-white disabled:opacity-25 md:opacity-0 md:group-hover:opacity-100"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                      </>
                    )}
                    {canEditOrder && onRemoveTrack && (
                      <button
                        type="button"
                        onClick={() => onRemoveTrack(idx)}
                        aria-label={`Remove ${meta.title} from playlist`}
                        title="Remove from playlist"
                        className="grid h-7 w-7 place-items-center rounded-full text-zinc-500 hover:bg-red-500/15 hover:text-red-300 md:opacity-0 md:group-hover:opacity-100"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                    <span className="hidden w-10 text-right font-mono-num text-xs text-zinc-500 sm:inline">
                      {formatTime(track.duration)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {!collection.spotifyEmbedUrl && sorted.length > 0 && (
        <div className="mt-10 border-t border-white/[0.08] pt-6">
          <SuggestedMusic
            title="Fits this playlist"
            description="Recommendations shaped by the shared sound across this collection."
            playlistTitle={collection.title}
            region={region}
            preferredLanguages={preferredLanguages}
            sourceTracks={sorted}
            candidates={suggestionCandidates}
            onPlay={(track) => onPlayList([track], 0)}
            onEnqueue={onEnqueue}
            onAddToPlaylist={onAddToPlaylist}
          />
        </div>
      )}
    </section>
  );
}
