import {
  index,
  integer,
  real,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core"

const timestamp = (name: string) =>
  integer(name, { mode: "timestamp_ms" }).notNull()

export const artwork = sqliteTable("artwork", {
  id: text("id").primaryKey(),
  relativePath: text("relative_path").notNull(),
  checksum: text("checksum").notNull().unique(),
  mimeType: text("mime_type").notNull(),
  width: integer("width"),
  height: integer("height"),
  createdAt: timestamp("created_at"),
})

export const storageRoots = sqliteTable("storage_roots", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  path: text("path").notNull().unique(),
  type: text("type").notNull().default("music"),
  isDefault: integer("is_default", { mode: "boolean" })
    .notNull()
    .default(false),
  createdAt: timestamp("created_at"),
})

export const tracks = sqliteTable(
  "tracks",
  {
    id: text("id").primaryKey(),
    title: text("title").notNull(),
    artist: text("artist").notNull().default("Unknown Artist"),
    album: text("album"),
    albumArtist: text("album_artist"),
    genre: text("genre"),
    releaseYear: integer("release_year"),
    duration: real("duration"),
    artworkId: text("artwork_id").references(() => artwork.id, {
      onDelete: "set null",
    }),
    bpm: real("bpm"),
    musicalKey: text("musical_key"),
    camelotKey: text("camelot_key"),
    analysisConfidence: real("analysis_confidence"),
    isFavourite: integer("is_favourite", { mode: "boolean" })
      .notNull()
      .default(false),
    playCount: integer("play_count").notNull().default(0),
    lastPlayedAt: integer("last_played_at", { mode: "timestamp_ms" }),
    createdAt: timestamp("created_at"),
    updatedAt: timestamp("updated_at"),
  },
  (table) => [
    index("tracks_title_idx").on(table.title),
    index("tracks_artist_idx").on(table.artist),
    index("tracks_added_idx").on(table.createdAt),
  ]
)

export const trackSources = sqliteTable(
  "track_sources",
  {
    id: text("id").primaryKey(),
    trackId: text("track_id")
      .notNull()
      .references(() => tracks.id, { onDelete: "cascade" }),
    provider: text("provider").notNull(),
    providerTrackId: text("provider_track_id"),
    sourceUrl: text("source_url"),
    sourceMetadata: text("source_metadata"),
    availability: text("availability").notNull().default("unknown"),
    acquisitionStatus: text("acquisition_status")
      .notNull()
      .default("metadata_only"),
    lastCheckedAt: integer("last_checked_at", { mode: "timestamp_ms" }),
    createdAt: timestamp("created_at"),
  },
  (table) => [
    uniqueIndex("track_sources_provider_track_idx").on(
      table.provider,
      table.providerTrackId
    ),
    index("track_sources_track_idx").on(table.trackId),
  ]
)

export const mediaFiles = sqliteTable(
  "media_files",
  {
    id: text("id").primaryKey(),
    trackId: text("track_id")
      .notNull()
      .references(() => tracks.id, { onDelete: "cascade" }),
    storageRootId: text("storage_root_id")
      .notNull()
      .references(() => storageRoots.id),
    relativePath: text("relative_path").notNull().unique(),
    fileName: text("file_name").notNull(),
    fileSize: integer("file_size").notNull(),
    format: text("format").notNull(),
    codec: text("codec"),
    bitrate: integer("bitrate"),
    sampleRate: integer("sample_rate"),
    channels: integer("channels"),
    checksum: text("checksum").notNull(),
    fingerprint: text("fingerprint"),
    isMissing: integer("is_missing", { mode: "boolean" })
      .notNull()
      .default(false),
    createdAt: timestamp("created_at"),
    updatedAt: timestamp("updated_at"),
  },
  (table) => [
    index("media_files_track_idx").on(table.trackId),
    uniqueIndex("media_files_checksum_idx").on(table.checksum),
  ]
)

export const playlists = sqliteTable(
  "playlists",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    description: text("description"),
    sourceType: text("source_type").notNull().default("local"),
    sourceId: text("source_id"),
    sourceUrl: text("source_url"),
    artworkId: text("artwork_id").references(() => artwork.id, {
      onDelete: "set null",
    }),
    syncEnabled: integer("sync_enabled", { mode: "boolean" })
      .notNull()
      .default(false),
    syncInterval: text("sync_interval").notNull().default("manual"),
    lastSyncedAt: integer("last_synced_at", { mode: "timestamp_ms" }),
    createdAt: timestamp("created_at"),
    updatedAt: timestamp("updated_at"),
  },
  (table) => [index("playlists_name_idx").on(table.name)]
)

export const playlistTracks = sqliteTable(
  "playlist_tracks",
  {
    id: text("id").primaryKey(),
    playlistId: text("playlist_id")
      .notNull()
      .references(() => playlists.id, { onDelete: "cascade" }),
    trackId: text("track_id").references(() => tracks.id, {
      onDelete: "set null",
    }),
    providerPlaylistItemId: text("provider_playlist_item_id"),
    position: integer("position").notNull(),
    addedAt: timestamp("added_at"),
    removedAt: integer("removed_at", { mode: "timestamp_ms" }),
  },
  (table) => [
    index("playlist_tracks_order_idx").on(table.playlistId, table.position),
    index("playlist_tracks_track_idx").on(table.trackId),
  ]
)

export const downloadBatches = sqliteTable("download_batches", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  playlistId: text("playlist_id").references(() => playlists.id, {
    onDelete: "set null",
  }),
  status: text("status").notNull().default("queued"),
  createdAt: timestamp("created_at"),
  completedAt: integer("completed_at", { mode: "timestamp_ms" }),
})

export const downloadJobs = sqliteTable(
  "download_jobs",
  {
    id: text("id").primaryKey(),
    operation: text("operation").notNull().default("download"),
    trackId: text("track_id").references(() => tracks.id, {
      onDelete: "set null",
    }),
    playlistId: text("playlist_id").references(() => playlists.id, {
      onDelete: "set null",
    }),
    sourceId: text("source_id").references(() => trackSources.id, {
      onDelete: "set null",
    }),
    batchId: text("batch_id").references(() => downloadBatches.id, {
      onDelete: "set null",
    }),
    status: text("status").notNull().default("queued"),
    stage: text("stage").notNull().default("queued"),
    progress: real("progress").notNull().default(0),
    priority: integer("priority").notNull().default(0),
    payload: text("payload").notNull().default("{}"),
    outputFormat: text("output_format").notNull().default("mp3"),
    outputQuality: integer("output_quality").notNull().default(320),
    destinationRootId: text("destination_root_id").references(
      () => storageRoots.id
    ),
    outputTemplate: text("output_template")
      .notNull()
      .default("{artist} - {title}"),
    downloadedBytes: integer("downloaded_bytes").notNull().default(0),
    totalBytes: integer("total_bytes"),
    speed: real("speed"),
    eta: integer("eta"),
    retryCount: integer("retry_count").notNull().default(0),
    maximumRetries: integer("maximum_retries").notNull().default(3),
    nextRetryAt: integer("next_retry_at", { mode: "timestamp_ms" }),
    workerId: text("worker_id"),
    leaseExpiresAt: integer("lease_expires_at", { mode: "timestamp_ms" }),
    errorCode: text("error_code"),
    errorMessage: text("error_message"),
    createdAt: timestamp("created_at"),
    startedAt: integer("started_at", { mode: "timestamp_ms" }),
    completedAt: integer("completed_at", { mode: "timestamp_ms" }),
    updatedAt: timestamp("updated_at"),
  },
  (table) => [
    index("jobs_queue_idx").on(table.status, table.priority, table.createdAt),
    index("jobs_lease_idx").on(table.leaseExpiresAt),
    index("jobs_track_idx").on(table.trackId),
  ]
)

export const jobEvents = sqliteTable(
  "job_events",
  {
    id: text("id").primaryKey(),
    jobId: text("job_id")
      .notNull()
      .references(() => downloadJobs.id, { onDelete: "cascade" }),
    eventType: text("event_type").notNull(),
    message: text("message").notNull(),
    details: text("details"),
    createdAt: timestamp("created_at"),
  },
  (table) => [
    index("job_events_created_idx").on(table.createdAt),
    index("job_events_job_idx").on(table.jobId),
  ]
)

export const syncHistory = sqliteTable("sync_history", {
  id: text("id").primaryKey(),
  playlistId: text("playlist_id")
    .notNull()
    .references(() => playlists.id, { onDelete: "cascade" }),
  previousCount: integer("previous_count").notNull(),
  currentCount: integer("current_count").notNull(),
  addedCount: integer("added_count").notNull(),
  removedCount: integer("removed_count").notNull(),
  matchedCount: integer("matched_count").notNull(),
  failedCount: integer("failed_count").notNull(),
  status: text("status").notNull(),
  createdAt: timestamp("created_at"),
})

export const playbackHistory = sqliteTable(
  "playback_history",
  {
    id: text("id").primaryKey(),
    trackId: text("track_id")
      .notNull()
      .references(() => tracks.id, { onDelete: "cascade" }),
    playedAt: timestamp("played_at"),
    playedDuration: real("played_duration").notNull().default(0),
  },
  (table) => [
    index("playback_history_track_idx").on(table.trackId, table.playedAt),
  ]
)

export const settings = sqliteTable("settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
  updatedAt: timestamp("updated_at"),
})
