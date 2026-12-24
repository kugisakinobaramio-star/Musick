import { Compass, Heart, Library, Plus, Settings, X } from 'lucide-react';
import { useState } from 'react';
import { ARTWORK, SEED_ARTISTS, SEED_PLAYLISTS } from '../data/catalog';
import type { ArtistTarget, CuratedPlaylist, FollowedArtist, Track, ViewName } from '../types/music';
import { normalizeArtistNameKey } from '../utils/artistProfile';
import { CoverImage } from './CoverImage';
import { DownloadGlyph } from './DownloadButton';

function PlaylistMosaic({ playlist }: { playlist: CuratedPlaylist }) {
  const uniqueImages = [...new Set(playlist.tracks.map((t) => t.image).filter(Boolean))].slice(0, 4);
  if (uniqueImages.length >= 4) {
    return (
      <div className="grid h-12 w-12 shrink-0 grid-cols-2 grid-rows-2 overflow-hidden rounded-xl bg-[#140e24] ring-1 ring-white/10">
        {uniqueImages.map((img, i) => (
          <CoverImage
            key={`${playlist.id}-tile-${i}`}
            src={img}
            alt=""
            className="h-full w-full object-cover"
          />
        ))}
      </div>
    );
  }
  return (
    <CoverImage
      src={playlist.image || uniqueImages[0] || ARTWORK.englishVinyl}
      alt={playlist.name}
      className="h-12 w-12 shrink-0 rounded-xl object-cover ring-1 ring-white/10"
    />
  );
}

interface SidebarProps {
  activeView: ViewName;
  activeCollectionId?: string;
  activeArtistId?: string;
  onSelectView: (view: ViewName) => void;
  onOpenPlaylist: (pl: CuratedPlaylist) => void;
  onOpenLiked: () => void;
  onOpenArtist: (artist: ArtistTarget) => void;
  onOpenCreatePlaylist: () => void;
  onOpenSpotifyImport: () => void;
  onOpenVideos: () => void;
  likedTracks: Track[];
  userPlaylists: CuratedPlaylist[];
  followedArtists?: FollowedArtist[];
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function Sidebar({
  activeView,
  activeCollectionId,
  activeArtistId,
  onSelectView,
  onOpenPlaylist,
  onOpenLiked,
  onOpenArtist,
  onOpenCreatePlaylist,
  onOpenSpotifyImport,
  onOpenVideos,
  likedTracks,
  userPlaylists,
  followedArtists = [],
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const [libFilter, setLibFilter] = useState<'all' | 'playlists' | 'artists'>('all');

  const allPlaylists = [...userPlaylists, ...SEED_PLAYLISTS];
  const combinedArtists = (() => {
    const seen = new Set<string>();
    const list: Array<{
      id: string;
      name: string;
      image: string;
      genre?: string;
      language?: string;
      monthlyListeners?: string;
      bio?: string;
      isFollowed: boolean;
    }> = [];
    for (const fol of [...followedArtists].sort((a, b) => (b.followedAtMs || 0) - (a.followedAtMs || 0))) {
      const key = normalizeArtistNameKey(fol.name);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      list.push({ ...fol, isFollowed: true });
    }
    for (const seed of SEED_ARTISTS) {
      const key = normalizeArtistNameKey(seed.name);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      list.push({
        id: seed.id,
        name: seed.name,
        image: seed.image,
        genre: seed.genre,
        language: seed.language,
        monthlyListeners: seed.monthlyListeners,
        bio: seed.bio,
        isFollowed: false,
      });
    }
    return list;
  })();

  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/75 backdrop-blur-xs lg:hidden"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}

      <aside
        aria-label="Your Library sidebar"
        className={`harmonia-sidebar fixed inset-y-2 left-2 z-50 flex w-[280px] flex-col rounded-xl p-3 transition-transform duration-200 lg:static lg:h-full lg:w-[272px] lg:translate-x-0 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-[112%]'
        }`}
      >
        <button type="button" onClick={() => { onSelectView('discover'); onCloseMobile(); }} className={`mb-2.5 hidden w-full items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-bold transition-colors lg:flex ${activeView === 'discover' ? 'bg-[#8B5CF6]/20 text-[#DDD6FE] ring-1 ring-violet-400/30' : 'text-zinc-300 hover:bg-white/[0.06] hover:text-white'}`}>
          <Compass className="h-4 w-4 text-[#A78BFA]" /> Discover
        </button>
        <div className="flex items-center justify-between px-1 pb-3">
          <button
            type="button"
            onClick={() => {
              onSelectView('library');
              onCloseMobile();
            }}
            className={`flex items-center gap-2.5 text-sm font-bold transition-colors ${
              activeView === 'library' ? 'text-white' : 'text-zinc-300 hover:text-white'
            }`}
          >
            <Library className="h-5 w-5 text-[#A78BFA]" />
            <span>Your Library</span>
          </button>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={onOpenCreatePlaylist}
              aria-label="Create playlist"
              title="Create playlist"
              className="inline-flex h-8 items-center gap-1 rounded-full border border-violet-300/15 bg-[#161026] px-2.5 text-xs font-bold text-zinc-200 transition-colors hover:border-violet-400/40 hover:bg-[#22193a] hover:text-white"
            >
              <Plus className="h-4 w-4" />
              <span className="hidden sm:inline">Create</span>
            </button>

            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close sidebar"
              className="rounded-full p-1 text-zinc-400 hover:bg-white/10 hover:text-white lg:hidden"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Library filter chips */}
        <div className="mb-3 flex gap-1.5 px-1">
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'playlists', label: 'Playlists' },
              { id: 'artists', label: 'Artists' },
            ] as const
          ).map((chip) => (
            <button
              key={chip.id}
              type="button"
              onClick={() => setLibFilter(chip.id)}
              className={`rounded-full px-3 py-1 text-xs font-semibold transition-all ${
                libFilter === chip.id
                  ? 'musickk-glow-btn'
                  : 'bg-[#171126] text-zinc-300 hover:bg-[#231a3a] hover:text-white'
              }`}
            >
              {chip.label}
            </button>
          ))}
        </div>

        {/* Scrollable Library Items */}
        <div className="min-h-0 flex-1 space-y-1 overflow-y-auto pr-1">
          {libFilter !== 'artists' && (
            <button
              type="button"
              onClick={() => {
                onOpenLiked();
                onCloseMobile();
              }}
              className={`flex w-full items-center gap-3 rounded-xl p-2 text-left transition-colors ${
                activeCollectionId === 'liked-songs' ? 'bg-[#8B5CF6]/18' : 'hover:bg-white/[0.06]'
              }`}
            >
              <div className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-[#7C3AED] to-[#3B0764] text-white shadow-inner">
                <Heart className="h-5 w-5 fill-current text-white" />
              </div>
              <div className="min-w-0 flex-1">
                <div className={`truncate text-sm font-semibold ${activeCollectionId === 'liked-songs' ? 'text-[#DDD6FE]' : 'text-white'}`}>Liked Songs</div>
                <div className="truncate text-xs text-zinc-400">
                  Playlist · {likedTracks.length} {likedTracks.length === 1 ? 'song' : 'songs'}
                </div>
              </div>
            </button>
          )}

          {libFilter !== 'artists' &&
            allPlaylists.map((pl) => {
              const isActive = activeCollectionId === pl.id;
              return (
                <button
                  key={pl.id}
                  type="button"
                  onClick={() => {
                    onOpenPlaylist(pl);
                    onCloseMobile();
                  }}
                  className={`flex w-full items-center gap-3 rounded-xl p-2 text-left transition-colors ${
                    isActive ? 'bg-[#8B5CF6]/18' : 'hover:bg-white/[0.06]'
                  }`}
                >
                  <PlaylistMosaic playlist={pl} />
                  <div className="min-w-0 flex-1">
                    <div
                      className={`truncate text-sm font-semibold ${
                        isActive ? 'text-[#A78BFA]' : 'text-white'
                      }`}
                    >
                      {pl.name}
                    </div>
                    <div className="truncate text-xs text-zinc-400">
                      {pl.isUserCreated ? 'Playlist' : pl.language || 'Mix'} · {pl.tracks.length} songs
                    </div>
                  </div>
                </button>
              );
            })}

          {libFilter !== 'playlists' &&
            combinedArtists.map((art) => {
              const isActive =
                activeCollectionId === art.id ||
                (Boolean(activeArtistId) && activeArtistId === art.id);
              return (
                <button
                  key={`${art.isFollowed ? 'fol' : 'seed'}-${art.id}`}
                  type="button"
                  onClick={() => {
                    onOpenArtist({
                      id: art.id,
                      name: art.name,
                      image: art.image,
                      genre: art.genre,
                      language: art.language,
                      monthlyListeners: art.monthlyListeners,
                      bio: art.bio,
                    });
                    onCloseMobile();
                  }}
                  className={`flex w-full items-center gap-3 rounded-xl p-2 text-left transition-colors ${
                    isActive ? 'bg-[#8B5CF6]/18' : 'hover:bg-white/[0.06]'
                  }`}
                >
                  <CoverImage
                    src={art.image}
                    alt={art.name}
                    className="h-12 w-12 shrink-0 rounded-full object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <div
                      className={`truncate text-sm font-semibold ${
                        isActive ? 'text-[#A78BFA]' : 'text-white'
                      }`}
                    >
                      {art.name}
                    </div>
                    <div className="truncate text-xs text-zinc-400">
                      {art.isFollowed ? 'Following' : 'Artist'}
                      {art.language ? ` · ${art.language}` : ''}
                    </div>
                  </div>
                </button>
              );
            })}
        </div>

        {/* Clean hairline-separated utility footer */}
        <div className="mt-2 space-y-0.5 border-t border-violet-300/10 pt-2">
          <button
            type="button"
            onClick={() => {
              onSelectView('downloads');
              onCloseMobile();
            }}
            className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-semibold transition-colors ${
              activeView === 'downloads'
                ? 'bg-[#8B5CF6]/20 text-[#DDD6FE]'
                : 'text-zinc-300 hover:bg-white/[0.06] hover:text-white'
            }`}
          >
            <DownloadGlyph className="h-4 w-4 text-[#A78BFA]" /> Offline Downloads
          </button>

          <button
            type="button"
            onClick={() => {
              onSelectView('settings');
              onCloseMobile();
            }}
            className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-semibold transition-colors ${
              activeView === 'settings' || activeView === 'profile' || activeView === 'personalise'
                ? 'bg-[#8B5CF6]/20 text-[#DDD6FE]'
                : 'text-zinc-300 hover:bg-white/[0.06] hover:text-white'
            }`}
          >
            <Settings className="h-4 w-4 text-[#A78BFA]" /> Appearance &amp; Settings
          </button>

          <div className="flex items-center gap-1 pt-1">
            <button
              type="button"
              onClick={() => {
                onOpenVideos();
                onCloseMobile();
              }}
              className="flex-1 rounded-lg px-2 py-1.5 text-[11px] font-semibold text-zinc-400 transition-colors hover:bg-white/[0.06] hover:text-white"
            >
              Music Videos
            </button>
            <span aria-hidden="true" className="h-3 w-px bg-white/10" />
            <button
              type="button"
              onClick={() => {
                onOpenSpotifyImport();
                onCloseMobile();
              }}
              className="flex-1 rounded-lg px-2 py-1.5 text-[11px] font-semibold text-zinc-400 transition-colors hover:bg-white/[0.06] hover:text-white"
            >
              Import Link
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}
