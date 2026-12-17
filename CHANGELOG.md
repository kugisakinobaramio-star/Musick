# MusicKK 1.2.0 Release Candidate

Status: in preparation. This is not a published stable release.

## Release scope

This candidate is based on the current main branch and intentionally excludes backend changes. It preserves the existing API, Cloudflare Worker, Firebase configuration, Firestore rules, server routes, and deployment setup.

## Candidate highlights

- More reliable public playlist import work is being evaluated separately; it is not included here because its YouTube import path requires new backend endpoints.
- Existing local library, playback, offline storage, recommendations, lyrics, and account integrations are retained from main.
- Package metadata is aligned to 1.2.0 for the candidate.

## Verification required before stable release

- [ ] GitHub Actions CI: tests, type-check, web build, Worker dry-run, and API smoke tests.
- [ ] Android CI: Capacitor sync, branding checks, and debug APK build.
- [ ] Install and upgrade test on a physical Android device.
- [ ] Playback test: search, full track, preview fallback, queue, next/previous, repeat, shuffle, and screen-off/background behaviour.
- [ ] Offline test: download, playback without network, remove, and storage persistence after restart.
- [ ] Library test: likes, playlists, history, import/export, and persistence after app restart.
- [ ] Lyrics and search tests across supported providers.
- [ ] Firebase sign-in and sync test only if the existing Firebase configuration is available.
- [ ] Release signing secrets verified before creating a stable Android tag.

## Explicit exclusions

- No backend route, server, Worker, Firebase project, Firestore rules, or deployment configuration changes.
- No YouTube playlist resolver that depends on new server endpoints.
- No stable release tag or public APK publication until all required checks pass.
