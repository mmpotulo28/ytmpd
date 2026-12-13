# Architecture

WaveVault is a modular monolith. The Next.js App Router serves the browser UI and Node.js Route Handlers. Server components query services for local views; client components use the JSON API for interactive updates. No external database or queue is required.

```mermaid
flowchart LR
  Browser[Local browser UI] -->|HTTP / SSE| Next[Next.js Node server]
  Next --> Routes[Route handlers]
  Routes --> Services[Domain services]
  Services --> DB[(SQLite / Drizzle)]
  Services --> FS[Local library and artwork]
  Services --> Queue[Single in-process queue runner]
  Queue --> Process[FFmpeg / FFprobe / optional yt-dlp]
  Process --> FS
  Services --> YouTube[YouTube Data API, optional metadata only]
```

## Layers

- **UI:** `app/` contains App Router pages and API routes. `components/` contains reusable UI, query-backed screens, the persistent audio player, and the rights confirmation controls. Zustand owns player state; TanStack Query refreshes server state; Sonner displays operation results.
- **API:** `app/api/` validates requests, applies the local request guard, calls services, and returns a consistent `{ success, data, meta }` or `{ success: false, error }` envelope. Media routes stream local files with byte-range support.
- **Services:** `server/services/` owns acquisition rules, library operations, playlist synchronization, settings, jobs, and safe file organization.
- **Providers:** `server/providers/` separates metadata providers from media acquisition. The YouTube provider discovers metadata; direct HTTP audio and the opt-in `yt-dlp` adapter are acquisition mechanisms.
- **Media:** `server/media/` wraps FFmpeg/FFprobe through `child_process.spawn` with fixed executable arguments, bounded output, timeouts, and abort signals. Audio tags are read with `music-metadata`.
- **Persistence:** `server/database/schema.ts` defines the SQLite model; Drizzle Kit generates SQL migrations in `server/database/migrations`. `better-sqlite3` is the local driver.

## Data model

```mermaid
erDiagram
  TRACKS ||--o{ TRACK_SOURCES : has
  TRACKS ||--o{ MEDIA_FILES : stores
  TRACKS ||--o{ PLAYLIST_TRACKS : appears_in
  PLAYLISTS ||--o{ PLAYLIST_TRACKS : contains
  TRACKS ||--o{ DOWNLOAD_JOBS : acquires
  PLAYLISTS ||--o{ DOWNLOAD_JOBS : groups
  DOWNLOAD_JOBS ||--o{ JOB_EVENTS : records
  STORAGE_ROOTS ||--o{ MEDIA_FILES : owns
  ARTWORK ||--o{ TRACKS : illustrates
```

Tracks are metadata records. A track can have multiple source records and local media files. Media paths are relative to a registered storage root. Playlists keep ordered membership independently of acquisition status. Download jobs and event history persist in SQLite so queue state survives browser closure and can be recovered after a server restart.

## Queue lifecycle

1. An API validates input and rights confirmation, checks source eligibility, and writes a queued job and event to SQLite.
2. `instrumentation.ts` calls the guarded bootstrap. A global promise prevents duplicate database initialization during hot reload; a global queue state prevents multiple runners in one process.
3. The runner atomically claims queued rows in SQLite with a worker ID and lease. The in-memory `p-queue` only limits concurrent execution; SQLite remains the source of truth.
4. Workers renew leases while active and append progress events. An SSE route streams event rows to clients.
5. A worker downloads or reads a local file into a temporary directory, verifies/probes it, converts if needed, detects checksum duplicates, safely organizes it, then records the media row and terminal job event.
6. Failed jobs use bounded exponential retries. Paused and cancelled workers are aborted; ownership is released in worker cleanup. Expired active leases are returned to the queue after interruption.

## Audio pipeline

- **Local import:** bounded streamed upload → temporary file → FFprobe validation → SHA-256 duplicate check → metadata read → safe output template → atomic move → library records.
- **Direct source:** public HTTP(S) URL validation → rights attestation → redirect-by-redirect SSRF validation → size-bounded stream → FFprobe → optional FFmpeg conversion → checksum deduplication → atomic organization.
- **`yt-dlp`:** requires a public URL, an explicitly configured domain, user rights confirmation, and the installed executable. The command ignores config files and passes no cookie or login arguments. YouTube URLs are rejected for acquisition.
- **Playback:** an authorized local media ID maps to a root-relative file; the stream route checks the root boundary and supports `Range` requests. No arbitrary file path is accepted from the browser.

## Filesystem and recovery

All app-owned files live outside `public/`. Requests use root-relative paths, canonicalize with `realpath`, reject traversal and symlinks escaping the root, and use temporary files plus atomic moves where practical. Imported originals are preserved unless the user explicitly deletes library metadata or a job temp file is cleaned. The job runner uses leases and recovery polling; database backups use SQLite's backup API after a WAL checkpoint.

## Operational limits

The queue runner runs in the Next.js server process, not as a separate daemon. Long-running jobs continue while the server is running but stop when it exits; stale leases are recovered on the next start. This design is intended for one local WaveVault process and is not a multi-host deployment architecture.
