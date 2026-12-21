# MusicKK v1.2.0 Device Review and Fix Plan

Reviewed recordings supplied in the conversation:
- `1000153118.mp4` (4:11): personalisation, home, Discover, search, artist and album views, player, lyrics, keyboard and Android system media surface.
- `1000153119.mp4` (3:58): Spotify import modal, long-running loading state, imported library and playlist views.

The review is based on visible recording evidence; it does not establish network behavior or prove device-wide playback reliability.

## Confirmed visible issues

### Android layout
- Header content is too close to the Android status bar; status icons visually compete with app controls.
- The bottom navigation does not consistently clear the Android system navigation area.
- The player bar and bottom navigation consume too much vertical space on small screens.
- Search keyboard, player and bottom navigation compete for the remaining viewport.
- Personalisation dialog does not adapt cleanly when the Android keyboard is open.
- Library and track-list controls are visually dense and several touch targets are undersized.
- Artist selection and custom-artist entry need clearer spacing and feedback.
- Album count copy includes a singular/plural grammar defect (for example, `1 tracks`).
- The Spotify import dialog remains in its generic loading state for a prolonged period, without elapsed-time feedback or meaningful stage information.
- Artist/search content can show a large empty results area without a clear loading, empty or retry explanation.

### Playback
- The Android media notification transitions to a paused state after the app is backgrounded in the supplied recording.
- Player state and notification state are not reliably consistent.
- The existing `@capgo/capacitor-media-session` plugin provides the Android media-session service, metadata, position and action handlers. A second generic foreground service is redundant and can create duplicate notifications.
- The app still needs physical-device validation for background lifecycle, audio focus, interruption recovery and media-control state. Do not claim background playback is fixed based on a web build or notification appearance alone.

### Spotify import
- The import modal currently accepts only playlist URLs/URIs and relies on `resolveSpotifyUrl`.
- `resolveSpotifyUrl` calls the existing `/api/music/spotify/resolve` endpoint. The UI comment claiming "Zero-API" import is inaccurate.
- The backend already contains Spotify embed parsing logic. Keep it unchanged. Diagnose response failures and improve client-side validation, loading, errors and share-intent handoff without modifying server routes or worker code.
- Native Android `ACTION_SEND` reception is implemented for Spotify share links. Android `MEDIA_PLAY_FROM_SEARCH` is also declared so Gemini/Google Assistant can request a song or local playlist; voice-search routing is implemented in the client. Device-level assistant discovery and playback still require testing.

## Implementation order

1. Fix Android safe-area/status-bar/navigation insets and keyboard-aware viewport behavior.
2. Redesign the mobile player/navigation footprint and standardise touch targets.
3. Fix modal sizing, scrolling, keyboard behavior, artist input and form feedback.
4. Fix Spotify import state/error handling and Android shared-text handoff, using the existing backend endpoint unchanged.
5. Use the existing `@capgo/capacitor-media-session` native Android service as the single media-session/foreground-service owner; do not create a second generic foreground service. Verify audio focus, notification actions, lifecycle-safe state synchronisation and clean stop behavior on-device.
6. Add automated tests for parsing, import states, playback state transitions and native configuration.
7. Run CI, build the debug APK, inspect artifacts, then perform physical-device QA for foreground, background, lock-screen, notification controls, incoming share intent and keyboard behavior.

## Non-negotiable boundaries

- Frontend and Android client only.
- Do not modify `server.ts`, `worker/**`, API routes, Firebase/auth backend configuration, Firestore rules, database schema, deployment settings or secrets.
- Keep work on `release/v1.2.0-rc`.
- Do not merge the PR, tag a stable release or publish a stable APK without explicit approval.
- Keep motion restrained and performance-friendly. No decorative animation overhaul.
- A CI pass is not a substitute for physical Android playback/share-intent verification.


## Follow-up implementation: Android-owned playback
The earlier candidate only exposed metadata and media-session controls while the actual decoder remained inside WebView HTML audio. That architecture could be suspended when Android backgrounded the WebView.

The current release-candidate work replaces that arrangement on Android with AndroidX Media3 ExoPlayer hosted by a generated `MediaSessionService`. The service owns the audio decoder, media session, notification, audio focus and screen-off wake lock. The Capacitor bridge sends resolved stream URLs and track metadata to the service. Web playback remains the browser fallback.

This change does not make every provider URL compatible with ExoPlayer automatically. Provider URL expiry, headers, codecs, HLS variants and network handoff still require device testing. YouTube iframe playback is not a reliable background-audio source and must not be presented as such.
