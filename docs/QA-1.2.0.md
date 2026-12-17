# MusicKK 1.2.0 Manual QA Checklist

Run this on a clean install and on an upgrade from the current stable APK. Record device model, Android version, app build SHA, and result for every test.

## Startup and navigation
- [ ] Cold launch reaches the home screen without a blank view or crash.
- [ ] Navigate through Home, Discover, Search, Library, Downloads, Lyrics, Artist, and Collection views.
- [ ] Rotate/recreate the app where supported; no state corruption.
- [ ] Error boundary presents a usable recovery screen after a render failure.

## Search and discovery
- [ ] Search by exact title, artist, partial title, and non-Latin text.
- [ ] Provider failures do not crash the screen.
- [ ] Results distinguish full streams, previews, and metadata-only entries.
- [ ] Filters, sorting, and recommendation shelves remain responsive.

## Playback
- [ ] Play a full-length source and verify duration and seek behaviour.
- [ ] Play a preview-only result and verify it is identified as a preview.
- [ ] Test pause/resume, seek, next, previous, shuffle, repeat-one, repeat-all, and queue reorder/removal.
- [ ] Test audio focus interruption (call/notification) and resume.
- [ ] Lock the screen and test media notification/session controls.
- [ ] Switch tracks repeatedly; no stale audio continues playing.
- [ ] A failed provider candidate falls back without a stuck loading state.

## Library and persistence
- [ ] Like/unlike tracks and create, rename, edit, and delete playlists.
- [ ] Close and relaunch; library and preferences persist.
- [ ] Verify listening history and recommendation feedback.
- [ ] Import a supported playlist and confirm unmatched entries are not falsely marked playable.

## Offline
- [ ] Download an eligible full track on Wi-Fi.
- [ ] Play the downloaded track in airplane mode.
- [ ] Restart the app offline and verify the download remains available.
- [ ] Remove a download and verify storage is reclaimed.
- [ ] Rapidly tap download/remove on one track; only one operation should run at a time.
- [ ] Start a collection download and a single-track download with an overlapping track; the same track must not be processed twice.
- [ ] Preview-only, metadata-only, and restricted sources are not offered as valid offline downloads.

## Lyrics and accessibility
- [ ] Synced lyrics follow playback position; plain lyrics remain readable.
- [ ] Missing lyrics show a useful empty state.
- [ ] Keyboard/focus navigation and accessible labels work on key controls.
- [ ] Text remains legible at Android display scaling and on a narrow screen.

## Account sync (only when configured)
- [ ] Guest mode remains usable without signing in.
- [ ] Sign-in, sign-out, and expired-session states are handled.
- [ ] Sync conflict/migration preview does not silently overwrite local data.
- [ ] Confirm Firestore rules reject unauthorised reads/writes.

## Release gate
- [ ] CI and Android build are green on the release-candidate commit.
- [ ] Debug APK installs and launches on a physical device.
- [ ] Existing stable install upgrades without losing local data.
- [ ] Signing identity and release secrets are verified before a stable tag.
