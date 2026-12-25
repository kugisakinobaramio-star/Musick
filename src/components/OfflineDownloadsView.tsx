import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  FolderOpen,
  HardDrive,
  Heart,
  Loader2,
  Music2,
  Play,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { CuratedPlaylist, Track } from '../types/music';
import {
  formatStorageBytes,
  normalizeImportedAudioBlob,
} from '../utils/offlineHelpers';
import {
  clearAllOfflineTracks,
  getOrCreateOfflineObjectUrl,
  isCollectionFullyDownloaded,
  listOfflineTracks,
  offlineItemToTrack,
  removeOfflineTrack,
  removeOfflineTracks,
  saveOfflineTrack,
  triggerBrowserFileSave,
  type OfflineTrackRecord,
} from '../utils/offlineStore';
import { formatTime } from '../utils/playerEngine';
import { formatTrackArtist, formatTrackTitle } from '../utils/trackMetadata';
import { CoverImage } from './CoverImage';
import { DownloadGlyph } from './DownloadButton';

type FilterTab = 'all' | 'downloads' | 'imports';
type SortMode = 'recent' | 'size' | 'title';

function notifyOfflineLibraryChanged() {
  window.dispatchEvent(new Event('harmonia-offline-library-change'));
}

function probeAudioDuration(blob: Blob): Promise<number> {
  if (typeof document === 'undefined' || typeof URL === 'undefined') return Promise.resolve(0);
  return new Promise((resolve) => {
    const url = URL.createObjectURL(blob);
    const audio = document.createElement('audio');
    let settled = false;
    const finish = (seconds: number) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      audio.removeAttribute('src');
      audio.load();
      URL.revokeObjectURL(url);
      resolve(Number.isFinite(seconds) && seconds > 0 ? Math.round(seconds) : 0);
    };
    const timer = setTimeout(() => finish(0), 2500);
    audio.preload = 'metadata';
    audio.onloadedmetadata = () => finish(audio.duration);
    audio.onerror = () => finish(0);
    audio.src = url;
  });
}

export function OfflineDownloadsView({
  likedTracks = [],
  playlists = [],
  downloadedIds = new Set<string>(),
  downloadingIds = new Set<string>(),
  onDownloadAll,
  onPlayList,
  onToast,
}: {
  likedTracks?: Track[];
  playlists?: CuratedPlaylist[];
  downloadedIds?: Set<string>;
  downloadingIds?: Set<string>;
  onDownloadAll?: (tracks: Track[]) => void;
  onPlayList: (tracks: Track[], index: number) => void;
  onToast: (message: string) => void;
}) {
  const [items, setItems] = useState<OfflineTrackRecord[]>([]);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [filterTab, setFilterTab] = useState<FilterTab>('all');
  const [sortBy, setSortBy] = useState<SortMode>('recent');
  const [searchQuery, setSearchQuery] = useState('');
  const [confirmClear, setConfirmClear] = useState<'none' | 'downloads' | 'all'>('none');
  const [browserStorage, setBrowserStorage] = useState<{ usage?: number; quota?: number } | null>(null);

  const refreshBrowserStorage = useCallback(async () => {
    if (typeof navigator === 'undefined' || !navigator.storage?.estimate) return;
    try {
      const estimate = await navigator.storage.estimate();
      setBrowserStorage({ usage: estimate.usage, quota: estimate.quota });
    } catch {
      setBrowserStorage(null);
    }
  }, []);

  const refresh = useCallback(async () => {
    try {
      setItems(await listOfflineTracks());
    } catch {
      onToast('Offline storage is unavailable in this browser.');
    } finally {
      setLoading(false);
      void refreshBrowserStorage();
    }
  }, [onToast, refreshBrowserStorage]);

  useEffect(() => {
    void refresh();
    window.addEventListener('harmonia-offline-library-change', refresh);
    return () => {
      window.removeEventListener('harmonia-offline-library-change', refresh);
    };
  }, [refresh]);

  const importFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true);
    let imported = 0;
    let skipped = 0;
    let failed = 0;
    try {
      for (const file of Array.from(files)) {
        if (!file.type.startsWith('audio/') && !/\.(mp3|m4a|aac|ogg|opus|wav|flac)$/i.test(file.name)) {
          skipped += 1;
          continue;
        }
        try {
          const base = file.name.replace(/\.[^.]+$/, '');
          const split = base.split(' - ');
          const artist = split.length > 1 ? split.shift()!.trim() : 'Local audio';
          const name = split.join(' - ').trim() || base;
          const audioBlob = normalizeImportedAudioBlob(file, file.name);
          const duration = await probeAudioDuration(audioBlob);
          const record: OfflineTrackRecord = {
            id: 'local-' + file.name + '-' + file.size + '-' + file.lastModified,
            name,
            artist,
            albumName: 'Imported files',
            image: '',
            duration,
            size: audioBlob.size,
            blob: audioBlob,
            provider: 'Local import',
            downloadedAt: Date.now(),
          };
          await saveOfflineTrack(record);
          imported += 1;
        } catch {
          failed += 1;
        }
      }
      await refresh();
      notifyOfflineLibraryChanged();
      if (imported === 0 && skipped === files.length) {
        onToast('No supported audio files were selected.');
      } else {
        const details = [
          `${imported} imported`,
          skipped ? `${skipped} skipped` : '',
          failed ? `${failed} failed (check device storage)` : '',
        ]
          .filter(Boolean)
          .join(', ');
        onToast(details ? `Import finished: ${details}.` : 'No audio files were imported.');
      }
    } finally {
      setBusy(false);
    }
  };

  const play = (list: OfflineTrackRecord[], index: number) => {
    const tracks: Track[] = list.map((item) => {
      const url = getOrCreateOfflineObjectUrl(item.id, item.blob);
      return offlineItemToTrack(item, url);
    });
    onPlayList(tracks, index);
  };

  const remove = async (id: string) => {
    try {
      await removeOfflineTrack(id);
      await refresh();
      notifyOfflineLibraryChanged();
      onToast('Removed from downloads.');
    } catch {
      onToast('Could not remove this file.');
    }
  };

  const handleClearConfirmed = async (mode: 'downloads' | 'all') => {
    setBusy(true);
    setConfirmClear('none');
    try {
      if (mode === 'all') {
        await clearAllOfflineTracks();
        onToast('Cleared all offline audio files.');
      } else {
        const downloadIds = items.filter((item) => item.provider !== 'Local import').map((item) => item.id);
        await removeOfflineTracks(downloadIds);
        onToast(`Cleared ${downloadIds.length} downloaded ${downloadIds.length === 1 ? 'song' : 'songs'}. Imports kept.`);
      }
      await refresh();
      notifyOfflineLibraryChanged();
    } catch {
      onToast('Could not clear offline storage.');
    } finally {
      setBusy(false);
    }
  };

  const totalBytes = items.reduce((sum, item) => sum + item.size, 0);
  const importCount = items.filter((item) => item.provider === 'Local import').length;
  const downloadCount = items.length - importCount;
  const usagePct =
    browserStorage?.usage != null && browserStorage?.quota && browserStorage.quota > 0
      ? Math.min(100, Math.max(1, Math.round((browserStorage.usage / browserStorage.quota) * 100)))
      : null;

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const base = items.filter((item) => {
      if (filterTab === 'imports' && item.provider !== 'Local import') return false;
      if (filterTab === 'downloads' && item.provider === 'Local import') return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.artist.toLowerCase().includes(q) ||
        (item.albumName || '').toLowerCase().includes(q)
      );
    });
    if (sortBy === 'size') return [...base].sort((a, b) => b.size - a.size);
    if (sortBy === 'title') return [...base].sort((a, b) => a.name.localeCompare(b.name));
    return [...base].sort((a, b) => (b.downloadedAt || 0) - (a.downloadedAt || 0));
  }, [items, filterTab, sortBy, searchQuery]);

  const syncTargets = useMemo(() => {
    const targets: Array<{
      id: string;
      title: string;
      image?: string;
      isLiked?: boolean;
      tracks: Track[];
    }> = [];
    if (likedTracks.length > 0) {
      targets.push({ id: '__liked__', title: 'Liked Songs', isLiked: true, tracks: likedTracks });
    }
    for (const pl of playlists) {
      if (pl.tracks?.length) {
        targets.push({
          id: pl.id,
          title: pl.name,
          image: pl.image || pl.tracks[0]?.image,
          tracks: pl.tracks,
        });
      }
    }
    return targets;
  }, [likedTracks, playlists]);

  const fileInput = (label: React.ReactNode, className: string) => (
    <label className={`${className} focus-within:ring-2 focus-within:ring-violet-400/70`}>
      {label}
      <input
        type="file"
        accept="audio/*,.mp3,.m4a,.aac,.ogg,.opus,.wav,.flac"
        multiple
        disabled={busy}
        className="sr-only"
        onChange={(event) => {
          const input = event.currentTarget;
          void importFiles(input.files).finally(() => {
            input.value = '';
          });
        }}
      />
    </label>
  );

  return (
    <section aria-label="Downloads" className="mx-auto w-full max-w-5xl space-y-6 pb-12 pt-1">
      {/* Minimal hero header */}
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
            Downloads
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            {items.length > 0
              ? `${items.length} saved · ${formatStorageBytes(totalBytes)}`
              : 'Play saved songs offline or import audio from your device'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {items.length > 0 && filteredItems.length > 0 && (
            <button
              type="button"
              onClick={() => play(filteredItems, 0)}
              className="musickk-glow-btn inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-bold transition-transform hover:scale-[1.02] active:scale-95 sm:text-sm"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              Play all
            </button>
          )}
          {items.length > 0 &&
            fileInput(
              <>
                {busy ? (
                  <Loader2 className="h-4 w-4 animate-spin text-[#C4B5FD]" />
                ) : (
                  <Upload className="h-4 w-4 text-[#C4B5FD]" />
                )}
                <span>{busy ? 'Importing…' : 'Import audio'}</span>
              </>,
              'inline-flex cursor-pointer items-center gap-2 rounded-full border border-white/12 bg-white/[0.06] px-4 py-2 text-xs font-semibold text-zinc-100 backdrop-blur-md transition hover:border-violet-300/45 hover:bg-[#8B5CF6]/18 hover:text-white sm:text-sm'
            )}
        </div>
      </header>

      {/* Compact single-strip storage summary (only when files exist) */}
      {items.length > 0 && (
        <div className="flex flex-col gap-3 rounded-2xl border border-violet-300/12 bg-white/[0.025] px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-[#8B5CF6]/15 text-[#C4B5FD]">
              <HardDrive className="h-4 w-4" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-zinc-200">
                  {formatStorageBytes(totalBytes)} offline
                </span>
                <span className="font-mono-num text-[11px] text-zinc-500">
                  {downloadCount} downloaded{importCount > 0 ? ` · ${importCount} imported` : ''}
                  {usagePct !== null ? ` · ${usagePct}% device space` : ''}
                </span>
              </div>
              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#8B5CF6] to-[#C4B5FD] transition-[width] duration-300"
                  style={{ width: `${usagePct ?? Math.min(100, Math.max(4, items.length * 4))}%` }}
                />
              </div>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {confirmClear !== 'none' ? (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="text-amber-200/90">
                  {confirmClear === 'all'
                    ? `Delete all ${items.length} files?`
                    : `Remove ${downloadCount} downloads?`}
                </span>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleClearConfirmed(confirmClear)}
                  className="rounded-full bg-red-500/90 px-3 py-1 font-semibold text-white transition hover:bg-red-500 disabled:opacity-50"
                >
                  Delete
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear('none')}
                  className="rounded-full bg-white/[0.08] px-3 py-1 font-semibold text-zinc-200 transition hover:bg-white/[0.15]"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <>
                {downloadCount > 0 && importCount > 0 && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setConfirmClear('downloads')}
                    className="rounded-full px-3 py-1.5 text-xs font-medium text-zinc-400 transition hover:bg-white/[0.06] hover:text-white disabled:opacity-50"
                  >
                    Clear downloads
                  </button>
                )}
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setConfirmClear('all')}
                  className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium text-zinc-400 transition hover:bg-red-500/12 hover:text-red-300 disabled:opacity-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Clear all
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* Downloaded & imported song list */}
      {loading ? (
        <div className="flex items-center justify-center gap-2 py-12 text-sm text-zinc-500">
          <Loader2 className="h-4 w-4 animate-spin text-[#A78BFA]" />
          Loading downloads…
        </div>
      ) : items.length === 0 ? (
        <div className="flex flex-col items-center rounded-3xl border border-violet-300/12 bg-gradient-to-b from-[#130d24]/80 to-[#0a0712]/60 px-6 py-12 text-center">
          <span className="grid h-14 w-14 place-items-center rounded-2xl bg-[#8B5CF6]/15 text-[#C4B5FD] ring-1 ring-violet-400/25">
            <DownloadGlyph className="h-7 w-7" />
          </span>
          <h2 className="mt-4 text-lg font-extrabold text-white">No downloads yet</h2>
          <p className="mt-1.5 max-w-sm text-sm text-zinc-400">
            {syncTargets.length > 0
              ? 'Save songs for offline listening, sync a playlist below, or import your own audio files.'
              : 'Tap the download icon on any song to save it for offline listening, or import your own audio files.'}
          </p>
          {fileInput(
            <>
              <FolderOpen className="h-4 w-4" />
              <span>Import MP3, M4A, or FLAC</span>
            </>,
            'mt-5 inline-flex cursor-pointer items-center gap-2 rounded-full border border-violet-300/30 bg-[#8B5CF6]/15 px-4 py-2 text-xs font-semibold text-[#EDE9FE] transition hover:border-violet-300/55 hover:bg-[#8B5CF6]/28 hover:text-white'
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {/* Controls bar: borderless pills, search, clean sort pills */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-1.5 overflow-x-auto [scrollbar-width:none]">
              {(
                [
                  ['all', `All · ${items.length}`],
                  ['downloads', `Downloaded · ${downloadCount}`],
                  ['imports', `Imported · ${importCount}`],
                ] as Array<[FilterTab, string]>
              ).map(([tab, label]) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setFilterTab(tab)}
                  className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                    filterTab === tab
                      ? 'bg-[#8B5CF6] text-white shadow-[0_4px_14px_rgba(139,92,246,0.35)]'
                      : 'bg-white/[0.05] text-zinc-300 hover:bg-white/[0.1] hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 sm:flex-initial">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filter saved songs…"
                  aria-label="Filter offline tracks"
                  className="w-full rounded-full border border-white/10 bg-white/[0.04] py-1.5 pl-8 pr-7 text-xs text-white placeholder-zinc-500 transition focus:border-violet-400/50 focus:bg-white/[0.06] focus:outline-none sm:w-48"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear filter"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-white"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              <div
                className="inline-flex rounded-full border border-white/10 bg-white/[0.03] p-0.5 text-[11px] font-semibold"
                role="group"
                aria-label="Sort offline tracks"
              >
                {(
                  [
                    ['recent', 'Recent'],
                    ['size', 'Size'],
                    ['title', 'Title'],
                  ] as Array<[SortMode, string]>
                ).map(([mode, label]) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setSortBy(mode)}
                    className={`rounded-full px-2.5 py-1 transition ${
                      sortBy === mode
                        ? 'bg-[#8B5CF6]/25 text-[#EDE9FE]'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {filteredItems.length === 0 ? (
            <p className="rounded-2xl bg-white/[0.03] py-10 text-center text-sm text-zinc-400">
              No saved songs match this filter.
            </p>
          ) : (
            <div className="divide-y divide-white/[0.05] rounded-2xl bg-white/[0.02]">
              {filteredItems.map((item, index) => {
                const isLocal = item.provider === 'Local import';
                return (
                  <div
                    key={item.id}
                    className="group flex items-center gap-3 px-2.5 py-2.5 transition-colors first:rounded-t-2xl last:rounded-b-2xl hover:bg-white/[0.05] sm:px-3.5"
                  >
                    <button
                      type="button"
                      onClick={() => play(filteredItems, index)}
                      className="flex min-w-0 flex-1 items-center gap-3.5 text-left focus:outline-none"
                    >
                      <div className="relative h-11 w-11 shrink-0 overflow-hidden rounded-xl bg-[#160f28] ring-1 ring-white/[0.08]">
                        {item.image ? (
                          <CoverImage
                            src={item.image}
                            alt={formatTrackTitle(item.name)}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <span className="grid h-full w-full place-items-center text-[#A78BFA]">
                            <Music2 className="h-5 w-5" />
                          </span>
                        )}
                        <span
                          aria-hidden="true"
                          className="absolute inset-0 grid place-items-center bg-black/55 opacity-0 transition-opacity group-hover:opacity-100"
                        >
                          <Play className="h-4 w-4 fill-white text-white pl-0.5" />
                        </span>
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-sm font-semibold text-white" title={item.name}>
                            {formatTrackTitle(item.name)}
                          </span>
                          {isLocal && (
                            <span className="shrink-0 rounded-full bg-violet-400/15 px-2 py-0.5 text-[10px] font-semibold text-[#DDD6FE]">
                              Local
                            </span>
                          )}
                        </div>
                        <span className="block truncate text-xs text-zinc-400">
                          {formatTrackArtist(item.artist)}
                        </span>
                      </div>
                    </button>

                    <div className="hidden shrink-0 items-center gap-3 font-mono-num text-[11px] text-zinc-500 sm:flex">
                      {item.duration && item.duration > 0 ? <span>{formatTime(item.duration)}</span> : null}
                      <span className="w-16 text-right">{formatStorageBytes(item.size)}</span>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => triggerBrowserFileSave(item)}
                        aria-label={`Save audio file for ${item.name}`}
                        title="Save copy to device"
                        className="grid h-8 w-8 place-items-center rounded-full text-zinc-400 transition hover:bg-white/10 hover:text-white"
                      >
                        <DownloadGlyph className="h-[18px] w-[18px]" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void remove(item.id)}
                        aria-label={`Remove ${item.name}`}
                        title="Remove from downloads"
                        className="grid h-8 w-8 place-items-center rounded-full text-zinc-400 transition hover:bg-red-500/15 hover:text-red-300"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* One-Tap Playlist Sync with real artwork */}
      {onDownloadAll && syncTargets.length > 0 && (
        <div className="space-y-3 pt-1">
          <div>
            <h2 className="text-base font-extrabold tracking-tight text-white sm:text-lg">
              Quick sync playlists
            </h2>
            <p className="text-xs text-zinc-400">
              Keep your favorite playlists ready without internet
            </p>
          </div>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {syncTargets.map((target) => {
              const downloadable = target.tracks.filter(
                (t) => t.offlineAvailable !== false && t.sourceProvider !== 'Jamendo'
              );
              const syncedCount = downloadable.filter((t) => downloadedIds.has(t.id)).length;
              const isSynced = isCollectionFullyDownloaded(downloadable, downloadedIds);
              const isSyncing = downloadable.some((t) => downloadingIds.has(t.id));
              const progressPct =
                downloadable.length > 0 ? Math.round((syncedCount / downloadable.length) * 100) : 0;
              return (
                <div
                  key={target.id}
                  className="group relative overflow-hidden rounded-2xl border border-white/[0.07] bg-white/[0.03] p-3 transition hover:border-violet-300/25 hover:bg-white/[0.055]"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      {target.isLiked ? (
                        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-[#7C3AED] to-[#4C1D95] text-white shadow-inner">
                          <Heart className="h-4.5 w-4.5 fill-current" />
                        </span>
                      ) : target.image ? (
                        <CoverImage
                          src={target.image}
                          alt={target.title}
                          className="h-11 w-11 shrink-0 rounded-xl object-cover ring-1 ring-white/10"
                        />
                      ) : (
                        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[#18112b] text-[#C4B5FD]">
                          <Music2 className="h-4 w-4" />
                        </span>
                      )}
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-white">{target.title}</p>
                        <p className="font-mono-num text-[11px] text-zinc-400">
                          {syncedCount} / {downloadable.length} saved
                          {target.tracks.length > downloadable.length
                            ? ` · ${target.tracks.length - downloadable.length} stream-only`
                            : ''}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={downloadable.length === 0 || isSyncing}
                      onClick={() => onDownloadAll(target.tracks)}
                      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition active:scale-95 disabled:cursor-not-allowed disabled:opacity-45 ${
                        isSynced
                          ? 'border-violet-400/45 bg-[#8B5CF6]/20 text-[#EDE9FE] hover:border-red-400/40 hover:bg-red-500/15 hover:text-red-200'
                          : isSyncing
                            ? 'border-violet-400/40 bg-[#8B5CF6]/15 text-[#DDD6FE]'
                            : 'border-white/12 bg-white/[0.06] text-zinc-100 hover:border-violet-300/50 hover:bg-[#8B5CF6]/22 hover:text-white'
                      }`}
                    >
                      {isSyncing ? (
                        <>
                          <DownloadGlyph downloading className="h-4 w-4 text-[#C4B5FD]" />
                          Saving
                        </>
                      ) : isSynced ? (
                        <>
                          <DownloadGlyph downloaded className="h-4 w-4 text-[#8B5CF6]" />
                          Saved
                        </>
                      ) : (
                        <>
                          <DownloadGlyph className="h-4 w-4" />
                          Sync
                        </>
                      )}
                    </button>
                  </div>

                  {syncedCount > 0 && syncedCount < downloadable.length && (
                    <div className="mt-2.5 h-1 w-full overflow-hidden rounded-full bg-white/[0.07]">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#8B5CF6] to-[#C4B5FD] transition-[width] duration-300"
                        style={{ width: `${progressPct}%` }}
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      <p className="text-[11px] leading-relaxed text-zinc-500">
        Saved locally on this device. Clearing browser data removes offline files. Stream-only providers cannot be downloaded.
      </p>
    </section>
  );
}
