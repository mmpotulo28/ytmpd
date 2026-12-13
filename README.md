# WaveVault

WaveVault is a private, self-hosted music library for local audio, metadata discovery, playlists, authorized acquisition, conversion, and playback. The Next.js server, SQLite database, job queue, and media files all run on your computer. WaveVault has no account service, hosted database, cloud storage, or subscription requirement.

## Features

- Import MP3, M4A, AAC, WAV, FLAC, OGG, and Opus files into a managed library.
- Search, filter, favourite, edit, relink, scan, and find exact file duplicates.
- Play local audio with persistent playback, seeking, queue controls, and keyboard shortcuts.
- Recognize YouTube and YouTube Music URLs for metadata discovery. A YouTube Data API key is optional and is only used for metadata.
- Import, synchronize, edit, export, and manage local playlists.
- Queue direct public audio URLs or explicitly allowlisted `yt-dlp` sources after confirming rights for every job.
- Pause, resume, cancel, retry, prioritize, and monitor jobs through server-sent events.
- Convert local audio, verify output with FFprobe, and organize files using a safe filename template.
- Configure the local folders, output format, quality, queue concurrency, and permitted `yt-dlp` domains.
- Inspect health and media dependencies; make a SQLite database backup.

## Requirements

- Windows 10/11 (primary), macOS, or Linux.
- Node.js 22 or newer and pnpm 12. The package manager version is recorded in `package.json`.
- FFmpeg and FFprobe for media probing, conversion, and verified imports. The app still starts if they are missing, but those features will report a dependency error.
- Optional: `yt-dlp` for explicitly permitted, allowlisted sources. WaveVault does not configure cookies or logins and does not enable YouTube acquisition, DRM circumvention, or subscription bypass.
- Optional: a YouTube Data API key for YouTube metadata and playlist discovery. Local library features do not require it.

## Install and run

From the WaveVault folder:

```powershell
pnpm install
Copy-Item .env.example .env.local
pnpm db:generate
pnpm setup
pnpm dev
```

Open [http://127.0.0.1:3000](http://127.0.0.1:3000). The server binds only to the loopback address. `pnpm db:generate` creates the initial migration from the checked-in Drizzle schema on first setup; `pnpm setup` creates configured folders and applies migrations. The Windows launcher runs migration generation automatically if the journal is missing. The database and media are stored under `./data` by default.

On Windows, `Start-WaveVault.bat` starts the app in the current terminal. For a persistent PowerShell window, run `scripts/Start-WaveVault.ps1`. Both launchers check Node, pnpm, install dependencies when needed, and initialize the local database.

For a production run:

```powershell
pnpm build
pnpm start
```

Use `pnpm doctor` to check Node, SQLite, FFmpeg, FFprobe, `yt-dlp`, and metadata configuration. Use `pnpm backup` to create a consistent SQLite backup in `data/backups`.

## Configuration

Copy `.env.example` to `.env.local`. All paths are resolved relative to the project directory unless an absolute path is supplied.

| Variable | Default | Purpose |
| --- | --- | --- |
| `APP_HOST` | `127.0.0.1` | Fixed to loopback for local-only access. |
| `APP_PORT` | `3000` | Local web server port. |
| `DATABASE_PATH` | `./data/wavevault.sqlite` | SQLite database location. |
| `MUSIC_DIRECTORY` | `./data/music` | Default managed audio library. |
| `TEMP_DIRECTORY` | `./data/temp` | Temporary uploads and processing files. |
| `ARTWORK_DIRECTORY` | `./data/artwork` | Artwork cache. |
| `LOG_DIRECTORY` | `./data/logs` | Structured application logs. |
| `FFMPEG_PATH`, `FFPROBE_PATH` | system `PATH` | Override executable locations. |
| `YTDLP_PATH` | system `PATH` | Optional `yt-dlp` executable location. |
| `YTDLP_ALLOWED_DOMAINS` | empty | Initial allowlist; editable later in Settings. Only allow sources whose terms and rights permit acquisition. |
| `YOUTUBE_API_KEY` | empty | Optional YouTube metadata and playlist lookup. |

Concurrency, retry count, format, bitrate, filename template, and the active `yt-dlp` allowlist can be changed in **Settings** and are stored in SQLite.

## Source and rights behavior

Metadata discovery and media acquisition are separate. YouTube URLs are recognized and can be analyzed with the optional Data API key, but WaveVault does not acquire audio from YouTube. A direct URL must be public HTTP(S) audio. `yt-dlp` is disabled until a domain is explicitly allowlisted. Before queueing an acquisition, confirm that you have permission for each job. WaveVault rejects local/private network URLs and validates redirects for direct downloads.

Source access and rights cannot be inferred reliably from a URL. The confirmation is a user attestation, not a legal determination or a claim that the source permits downloading. Check the source's terms and the rights holder's permissions before queueing work.

## Development and verification

```powershell
pnpm typecheck
pnpm lint
pnpm test
pnpm test:e2e
pnpm build
```

The unit tests use only local fixtures. Playwright E2E tests start the local application; install its Chromium browser with `pnpm exec playwright install chromium` if it is not already present.

## Troubleshooting

- **Native SQLite module cannot load:** run `pnpm install` again. On platforms without a compatible prebuilt `better-sqlite3` binary, install the platform's Node native-module build tools and allow the package's install build step.
- **FFmpeg or FFprobe is unavailable:** install FFmpeg and ensure `ffmpeg` and `ffprobe` are on `PATH`, or set their executable paths in `.env.local`; restart WaveVault.
- **YouTube metadata is unavailable:** add a YouTube Data API key to `.env.local` and restart. The key is not returned by the settings API.
- **A source is rejected:** check that it is HTTP(S), publicly reachable, and that you have permission. For `yt-dlp`, add only the permitted source domain in Settings.
- **Port is occupied:** set `APP_PORT` in `.env.local`, then use that local port. `APP_HOST` must remain `127.0.0.1`.
- **A library file is missing:** use the track's relink action to select its new path relative to the configured storage root, or run a library scan.

## Known limitations

- YouTube metadata discovery depends on a user-supplied API key; without it, URLs are recognized and the app explains what is missing.
- External media providers can change their interfaces, availability, and terms. `yt-dlp` is optional and may not support a given permitted source.
- BPM, key, Camelot key, waveform, cue points, and beat-grid analysis are not automatically calculated. The schema leaves room for DJ preparation, but advanced DJ analysis is future work.
- E2E verification requires a local Chromium installation. Online source integrations require network access and, where applicable, credentials.

See [ARCHITECTURE.md](./ARCHITECTURE.md), [API.md](./API.md), [SECURITY.md](./SECURITY.md), and [IMPLEMENTATION_STATUS.md](./IMPLEMENTATION_STATUS.md) for implementation details and current verification status.
