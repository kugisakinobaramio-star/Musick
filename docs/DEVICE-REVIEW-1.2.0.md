# MusicKK v1.2.0 Device Review and Fix Plan

Reviewed recordings supplied in the conversation:
- `1000153052.mp4` (4:00): app navigation, home, search, library, personalisation and general mobile layout.
- `1000153053.mp4` (1:24): Android media notification and app/background playback transition.

The third previously referenced recording, `1000153054.mp4`, was not present in the latest accessible uploads and remains to be reviewed.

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

### Playback
- The Android media notification transitions to a paused state after the app is backgrounded in the supplied recording.
- Player state and notification state are not reliably consistent.
- The existing native MediaSession integration exposes metadata, position and action handlers. That alone does not provide a persistent Android foreground playback service.
- Playback needs a native lifecycle/audio-focus investigation and an Android foreground media playback implementation. Do not claim background playback is fixed based on a web build or notification appearance alone.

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
