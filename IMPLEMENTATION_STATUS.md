# WaveVault Implementation Status

Updated: 2026-12-13

## Implemented

- [x] Replaced the starter dashboard with a real local-library overview and added navigation, dark/light theme support, and a persistent audio player.
- [x] Added strict runtime configuration, a SQLite/Drizzle schema, database initialization, structured logging, and a Windows launcher.
- [x] Added YouTube URL recognition and optional Data API metadata/playlist lookup. YouTube media acquisition is rejected.
- [x] Added bounded public-URL analysis and direct audio acquisition, per-job rights attestation, configurable yt-dlp domain allowlisting, safe child-process execution, and SSRF/path checks.
- [x] Added local audio imports, metadata parsing, FFmpeg/FFprobe conversion and verification, checksum duplicate detection, storage organization, and media streaming with ranges.
- [x] Added persistent queue jobs, atomic SQLite claims, worker leases, progress events/SSE, concurrency settings, pause/resume/cancel/retry, batch queueing, and stale-lease recovery.
- [x] Added library, artist/album, playlist/import/sync/export, download/history, converter, settings, diagnostics, and backup screens/services/APIs.
- [x] Added installation/configuration, architecture, API, security, and implementation-status documentation.
- [x] Added local unit tests for URL/filesystem protections and Playwright smoke tests for the dashboard, navigation, and health route.
- [x] Updated the Node ESM launcher and CLI/config loaders to load Next's CommonJS environment module through `createRequire`.

## Release verification pending

- [ ] Dependency installation/relink is incomplete. pnpm reported Windows file-lock errors while importing packages into `node_modules`. Per the user's instruction, no further install attempts will be made here.
- [ ] Generate the initial Drizzle migration with `pnpm db:generate`; the schema is ready but no migration journal exists yet.
- [ ] Run `pnpm setup` and verify the database initializes.
- [ ] Run typecheck, ESLint, Vitest, Playwright, and the production build.
- [ ] Start the local server and exercise import, playback/range seeking, queue controls/recovery, playlist sync, conversion, settings persistence, and library relinking.
- [ ] Inspect the rendered interface in a browser.

## Known limitations

- YouTube remote metadata and playlist discovery require the optional YouTube Data API key. URL recognition and local-library features work without it.
- Playlist metadata analysis is capped at 2,500 items per request; a remaining-page token is reported when the cap is reached.
- `yt-dlp` is optional and limited to user-allowlisted domains and rights-confirmed jobs. No cookie, login, DRM, subscription bypass, or YouTube acquisition path is enabled.
- BPM, key, Camelot key, waveform, cue-point, beat-grid, and harmonic analysis are not calculated automatically; these are advanced DJ follow-up work.
- A persistent job continues while the local server process is running. Jobs interrupted by server shutdown are recovered from SQLite on restart.

## Verification log

- [x] Read the installed Next.js 16.4.6 guidance for Route Handlers, layouts, and instrumentation before implementation.
- [x] `node --check scripts/run-next.mjs` and `git diff --check` pass.
- [ ] No application test, lint, typecheck, build, database initialization, or browser journey has been run successfully yet; the dependency tree was unavailable while the user takes over installation.
