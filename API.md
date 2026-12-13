# API reference

All routes are local Node.js Route Handlers. JSON responses use:

```json
{ "success": true, "data": {}, "meta": {} }
```

Errors use `{ "success": false, "error": { "code": "...", "message": "...", "recovery": "..." } }`. Mutations accept JSON unless noted. IDs are opaque strings. The UI uses same-origin requests; the server binds to `127.0.0.1` and applies local request checks.

## Analysis and downloads

| Method and path | Purpose |
| --- | --- |
| `POST /api/analyze` | Recognize and analyze a YouTube URL or supported direct audio URL. YouTube metadata requires `YOUTUBE_API_KEY`. |
| `GET /api/downloads?status=&limit=&offset=` | List persistent jobs. |
| `POST /api/downloads` | Queue one acquisition. Requires `sourceUrl`, `rightsConfirmed: true`, provider, and optional metadata/output settings. |
| `POST /api/downloads/batch` | Queue up to 500 individually described acquisitions. Each item requires `rightsConfirmed: true`; response includes accepted and rejected items. |
| `GET /api/downloads/events?after=<rowid>` | Server-sent job events. Event IDs are SQLite row IDs and can be sent back as `after`. |
| `POST /api/downloads/{id}/pause` | Pause a queued or active job. |
| `POST /api/downloads/{id}/resume` | Resume a paused job once its previous worker has stopped. |
| `POST /api/downloads/{id}/cancel` | Cancel a job. |
| `POST /api/downloads/{id}/retry` | Retry a failed or cancelled job after worker cleanup. |
| `PATCH /api/downloads/{id}/priority` | Change a queued job's priority. |
| `DELETE /api/downloads/{id}` | Remove a terminal job from history. |
| `POST /api/downloads/pause-all`, `resume-all`, `retry-failed` | Bulk queue controls. |

## Library and media

| Method and path | Purpose |
| --- | --- |
| `GET /api/library?q=&filter=&sort=&direction=&limit=&offset=` | Search and page through tracks and local media. |
| `POST /api/library/import` | Stream one supported audio file as the request body; provide its encoded name in `x-file-name`. Upload limit: 1 GiB. |
| `POST /api/library/scan` | Scan registered library roots and reconcile missing files. |
| `GET /api/library/duplicates` | Find exact checksum duplicates. |
| `GET /api/library/artists`, `GET /api/library/albums` | List library artist and album groupings. |
| `GET`, `PATCH`, `DELETE /api/library/{id}` | Read, edit metadata, or remove a track record. Deletion does not delete original media by default. |
| `POST /api/library/{id}/favourite` | Toggle favourite state. |
| `POST /api/library/{id}/playback` | Record local playback history. |
| `POST /api/library/{id}/relink` | Relink a media record to a path relative to its current storage root. |
| `GET /api/media/{id}/stream` | Stream a local media file. Supports HTTP byte ranges. |
| `GET /api/media/{id}/artwork` | Stream local artwork by artwork ID. |

## Playlists

| Method and path | Purpose |
| --- | --- |
| `GET /api/playlists` | List local and imported playlists. |
| `POST /api/playlists` | Create a local playlist. |
| `POST /api/playlists/import` | Analyze and import a supported remote playlist as metadata; returns its ID, name, track count, and whether the 2,500 item cap was reached. |
| `GET`, `PATCH`, `DELETE /api/playlists/{id}` | Read, rename/update, or delete a playlist. |
| `POST /api/playlists/{id}/tracks` | Add tracks to a local playlist. |
| `DELETE /api/playlists/{id}/tracks/{itemId}` | Remove a playlist item. |
| `POST /api/playlists/{id}/sync` | Synchronize source playlist metadata. |
| `POST /api/playlists/{id}/export` | Export a local playlist; JSON body is `{ "format": "m3u" | "csv" }`. |

## Converter, settings, system

| Method and path | Purpose |
| --- | --- |
| `POST /api/converter` | Upload a local audio file or select a local media ID and queue a conversion. |
| `GET /api/converter/{id}` | Read conversion job status. |
| `POST /api/converter/{id}/cancel` | Cancel a conversion. |
| `GET /api/settings` | Read user settings. Secrets are not returned. |
| `PATCH /api/settings` | Validate and persist settings in SQLite. |
| `GET /api/system/health` | Check local server and SQLite health. |
| `GET /api/system/stats` | Read real library and queue statistics. |
| `GET /api/system/storage` | Read library storage usage and free-space information. |
| `GET /api/system/dependencies` | Check FFmpeg, FFprobe, optional `yt-dlp`, and metadata-key configuration. |

## Common error codes

`INVALID_INPUT`, `INVALID_URL`, `UNSAFE_URL`, `UNSAFE_PATH`, `UNSUPPORTED_PROVIDER`, `DOWNLOAD_NOT_PERMITTED`, `SOURCE_UNAVAILABLE`, `METADATA_UNAVAILABLE`, `DEPENDENCY_MISSING`, `FILE_TOO_LARGE`, `UNSUPPORTED_FORMAT`, `FILE_NOT_FOUND`, `JOB_NOT_FOUND`, `INVALID_SETTINGS`, `BATCH_REJECTED`, and `INTERNAL_ERROR`.

Exact validation constraints are enforced by Zod schemas in the corresponding route/service. Acquisition requests must attest rights; YouTube is metadata-only. Direct URL redirects are revalidated before following them.
