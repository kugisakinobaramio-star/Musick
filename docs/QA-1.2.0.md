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


## Additional Android v1.2.0 regression gates

- [ ] Say “Play [song] on MusicKK” using Gemini/Google Assistant; Android must route a MEDIA_PLAY_FROM_SEARCH request and MusicKK must start the best playable match.
- [ ] Say “Play [local playlist name] on MusicKK”; MusicKK must find and play that library playlist, or clearly report when it is not present.
- [ ] Verify Gemini/Assistant pause, resume, next, previous and seek against the active native media session.
- [ ] Share a public Spotify playlist from the Spotify app using Android's Share sheet; MusicKK must appear as a target.
- [ ] Select MusicKK; the Spotify playlist URL must prefill the import dialog exactly once.
- [ ] Import a valid playlist; verify imported entries, ordering, duplicate tracks and unavailable metadata are preserved.
- [ ] Share a track or arbitrary text; MusicKK must show a clear unsupported-content message and must not start a playlist import.
- [ ] Start playback, background MusicKK, lock the screen and wait at least five minutes; audio must continue without the player timer resetting.
- [ ] Verify Android notification and lock-screen metadata, artwork, play/pause, previous/next and seek controls remain in sync with the app.
- [ ] Pause playback; the MediaSession plugin must publish the paused state and remove/settle its foreground notification according to the plugin lifecycle. No duplicate generic MusicKK service notification may remain.
- [ ] Test incoming phone call/audio interruption and resumption; no stuck playing state or overlapping audio.
- [ ] Swipe MusicKK from recents while playing; verify expected playback continuity, then stop playback from system controls.
- [ ] Repeat on Android 13 and Android 14+ where available, including notification permission denied.
- [ ] Test header/status bar, bottom navigation/system navigation, modal keyboard resize, search keyboard and touch targets on a narrow phone screen.

A successful APK build does not satisfy these gates. Physical-device verification is required before v1.2.0 is considered release-ready.


## Mobile interaction and touch-target pass

- [ ] Track-row actions (like, download, queue, add-to-playlist, overflow) each have a tappable area of at least 44 × 44 CSS px.
- [ ] Header icon actions have at least 44 × 44 CSS px hit areas without enlarging their icon artwork.
- [ ] Mini-player like, download and play actions remain independently tappable at 320–360 CSS px viewport widths.
- [ ] Filter chips are at least 40 px high and do not cause horizontal overflow.
- [ ] Modal fields scroll into view when the Android keyboard opens; the focused field and primary action remain reachable.
- [ ] Keyboard dismissal restores the prior scroll position and does not leave a blank viewport.
- [ ] Test Android gesture navigation and three-button navigation; no app controls overlap the system navigation area.
- [ ] Test landscape and short-height screens; player and navigation remain reachable.
- [ ] Test Android display/font scaling at 100%, 125% and 150%.
- [ ] Automated CSS guardrail: `python3 scripts/test-mobile-interactions.py`.

Automated CSS guardrails validate the presence of minimum-size rules. They do not prove rendered hit areas or replace device testing with TalkBack and real taps.


## Native Android background playback acceptance (Media3)
- [ ] Confirm Android build installs the generated `MusicKKPlaybackService` as a `MediaSessionService`.
- [ ] Start a full-length HTTP(S) stream, then background MusicKK and lock the screen for at least 15 minutes.
- [ ] Confirm audio continues while WebView JavaScript is suspended; do not use an active app timer as proof.
- [ ] Confirm Media3 notification and lock-screen metadata show the correct track, artist and artwork.
- [ ] Test system play/pause and seek while MusicKK is backgrounded, then reopen the app and confirm state catches up.
- [ ] Test incoming call, navigation audio, notification sounds, Bluetooth disconnect and wired-headset removal.
- [ ] Test Wi-Fi to mobile-data handoff, weak network, expired stream URL and candidate fallback.
- [ ] Test Android 13/14/15 notification permission states and battery saver.
- [ ] Verify no second player or duplicate MusicKK notification is active.
- [ ] Verify audio stops when the user explicitly pauses, stops playback, or the sleep timer expires.
- [ ] Verify playback survives opening another app and screen-off. Force-stop is a separate expected termination case.
- [ ] Test a long playlist and track transitions; this initial native path owns the active stream, while queue progression still depends on the app process and must be validated separately.

The Android client now uses Media3 ExoPlayer inside a dedicated MediaSessionService with audio-focus handling, noisy-route handling and a local wake mode. This is an architectural implementation, not physical-device proof. Do not mark the background gate complete until the tests above pass on real hardware.
