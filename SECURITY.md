# Security model

WaveVault is designed for one user on a trusted local computer. It does not provide accounts, multi-user authorization, or remote access controls. Keep it bound to loopback and do not put it behind a public reverse proxy without adding a separate authentication and network-security layer.

## Local network and request protections

- The launcher and runtime configuration require host `127.0.0.1`.
- State-changing routes validate browser request context and reject cross-site requests.
- Remote URL input is limited to HTTP(S), rejects embedded credentials and local/private IP ranges, and validates DNS results. Direct-download redirects are fetched manually and each target is checked again.
- YouTube is available for metadata discovery only. Acquisition requires a rights attestation and a public source.
- `yt-dlp` is disabled unless domains are explicitly allowlisted. The app ignores yt-dlp configuration files and does not pass cookies, browser profiles, credentials, or login options. YouTube acquisition is rejected even if its domain is configured.

## Filesystem boundaries

- Runtime paths are configurable but rejected when they point into the public web assets.
- Browser requests use database media IDs and paths relative to registered roots; they cannot provide arbitrary absolute paths to file routes.
- Root-relative paths are canonicalized, traversal is rejected, and symlink targets must remain inside the configured root.
- Uploads are size-limited and streamed to unique temporary files. Output names are sanitized for Windows and organization uses atomic moves.
- Library metadata deletion preserves user media. Temporary files from failed/cancelled work are cleaned where possible.

## External processes and media

- FFmpeg, FFprobe, and yt-dlp are launched with `spawn` and `shell: false`; arguments are passed as an array. Processing has timeouts, abort signals, bounded captured output, and output verification.
- Executable paths can be configured locally. Only configure paths to binaries you trust.
- Media probing and metadata parsing can consume CPU and memory. Uploads and source downloads are size-limited, though processing time can still vary with input complexity.

## Credentials and logs

- The optional YouTube Data API key is read from `.env.local` and is not returned by the settings API.
- Do not commit `.env.local`, private media, logs, or the SQLite database. These paths are ignored by Git.
- Logs contain operational errors and job identifiers. Review them before sharing; avoid adding secrets to filenames or metadata.

## Rights and source limitations

The rights checkbox records the user's per-job confirmation; it does not establish that the source or rights holder permits acquisition. The user is responsible for checking source terms and permissions. WaveVault does not bypass DRM, logins, cookies, subscriptions, or other access restrictions. External providers can redirect or change behavior; allowlist only domains you trust and are permitted to use. The app is not designed to defend a computer from a malicious administrator or a compromised local executable.
