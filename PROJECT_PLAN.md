# WaveVault Project Plan

## Objective

Build a private, single-user music library that runs on the user's computer using Next.js, TypeScript, SQLite, and local media tools. The application must work for local imports, library organization, playback, playlists, and conversion without external credentials or paid infrastructure.

## Priorities and milestones

1. **Foundation:** configure the app shell, server-only runtime configuration, SQLite schema and migrations, diagnostics, and local data directories.
2. **Media core:** provider contracts, URL classification, metadata discovery, authorized direct audio acquisition, local imports, FFmpeg/FFprobe, metadata tagging, and safe file organization.
3. **Persistent jobs:** atomic SQLite claims, bounded concurrency, cancellation/retries, progress events, and interrupted-job recovery.
4. **Core product:** dashboard, downloads, playlists and synchronization, library, global player, converter, settings, history, and backups.
5. **Release readiness:** Windows launcher, documentation, accessibility/security review, deterministic tests, typecheck, lint, and production build.
6. **Advanced DJ work:** BPM/key analysis, waveform, harmonic matching, fingerprints, and DJ exports are tracked separately after core behavior is stable.

## Key constraints

- Bind the local server to `127.0.0.1`; no registration, external database, cloud storage, paid service, or required API key.
- Keep SQLite, music, artwork, logs, temporary files, and executables outside public assets and out of Git.
- Treat public URLs as metadata sources only unless acquisition is permitted. Require per-job user confirmation when permission cannot be checked automatically. Optional yt-dlp support must not use cookies, login extraction, DRM circumvention, or subscription bypasses.
- Preserve existing user files; conversion writes to a new temporary output and moves it atomically after verification.
- Keep the existing root-level App Router layout and pinned compatible framework baseline.

## Acceptance criteria

- Local install/setup and production startup work on Windows; server binds only to localhost.
- Database-backed statistics, library, playlists, settings, and history persist across restarts.
- Local import, permitted source processing, batch jobs, retry/cancel/recovery, and SSE progress work without duplicate processing.
- Conversion and metadata embedding produce verified playable files; audio streaming supports byte ranges and seeking.
- All input, URL, process, and filesystem boundaries are validated; failures return stable error envelopes.
- No fake production data or nonfunctional core controls remain.
- Unit/integration/E2E tests, lint, TypeScript checks, build, and primary local journeys are run and their results recorded.

