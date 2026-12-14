CREATE TABLE `artwork` (
	`id` text PRIMARY KEY NOT NULL,
	`relative_path` text NOT NULL,
	`checksum` text NOT NULL,
	`mime_type` text NOT NULL,
	`width` integer,
	`height` integer,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `artwork_checksum_unique` ON `artwork` (`checksum`);--> statement-breakpoint
CREATE TABLE `download_batches` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`playlist_id` text,
	`status` text DEFAULT 'queued' NOT NULL,
	`created_at` integer NOT NULL,
	`completed_at` integer,
	FOREIGN KEY (`playlist_id`) REFERENCES `playlists`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE TABLE `download_jobs` (
	`id` text PRIMARY KEY NOT NULL,
	`operation` text DEFAULT 'download' NOT NULL,
	`track_id` text,
	`playlist_id` text,
	`source_id` text,
	`batch_id` text,
	`status` text DEFAULT 'queued' NOT NULL,
	`stage` text DEFAULT 'queued' NOT NULL,
	`progress` real DEFAULT 0 NOT NULL,
	`priority` integer DEFAULT 0 NOT NULL,
	`payload` text DEFAULT '{}' NOT NULL,
	`output_format` text DEFAULT 'mp3' NOT NULL,
	`output_quality` integer DEFAULT 320 NOT NULL,
	`destination_root_id` text,
	`output_template` text DEFAULT '{artist} - {title}' NOT NULL,
	`downloaded_bytes` integer DEFAULT 0 NOT NULL,
	`total_bytes` integer,
	`speed` real,
	`eta` integer,
	`retry_count` integer DEFAULT 0 NOT NULL,
	`maximum_retries` integer DEFAULT 3 NOT NULL,
	`next_retry_at` integer,
	`worker_id` text,
	`lease_expires_at` integer,
	`error_code` text,
	`error_message` text,
	`created_at` integer NOT NULL,
	`started_at` integer,
	`completed_at` integer,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`track_id`) REFERENCES `tracks`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`playlist_id`) REFERENCES `playlists`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`source_id`) REFERENCES `track_sources`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`batch_id`) REFERENCES `download_batches`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`destination_root_id`) REFERENCES `storage_roots`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `jobs_queue_idx` ON `download_jobs` (`status`,`priority`,`created_at`);--> statement-breakpoint
CREATE INDEX `jobs_lease_idx` ON `download_jobs` (`lease_expires_at`);--> statement-breakpoint
CREATE INDEX `jobs_track_idx` ON `download_jobs` (`track_id`);--> statement-breakpoint
CREATE TABLE `job_events` (
	`id` text PRIMARY KEY NOT NULL,
	`job_id` text NOT NULL,
	`event_type` text NOT NULL,
	`message` text NOT NULL,
	`details` text,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`job_id`) REFERENCES `download_jobs`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `job_events_created_idx` ON `job_events` (`created_at`);--> statement-breakpoint
CREATE INDEX `job_events_job_idx` ON `job_events` (`job_id`);--> statement-breakpoint
CREATE TABLE `media_files` (
	`id` text PRIMARY KEY NOT NULL,
	`track_id` text NOT NULL,
	`storage_root_id` text NOT NULL,
	`relative_path` text NOT NULL,
	`file_name` text NOT NULL,
	`file_size` integer NOT NULL,
	`format` text NOT NULL,
	`codec` text,
	`bitrate` integer,
	`sample_rate` integer,
	`channels` integer,
	`checksum` text NOT NULL,
	`fingerprint` text,
	`is_missing` integer DEFAULT false NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`track_id`) REFERENCES `tracks`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`storage_root_id`) REFERENCES `storage_roots`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `media_files_relative_path_unique` ON `media_files` (`relative_path`);--> statement-breakpoint
CREATE INDEX `media_files_track_idx` ON `media_files` (`track_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `media_files_checksum_idx` ON `media_files` (`checksum`);--> statement-breakpoint
CREATE TABLE `playback_history` (
	`id` text PRIMARY KEY NOT NULL,
	`track_id` text NOT NULL,
	`played_at` integer NOT NULL,
	`played_duration` real DEFAULT 0 NOT NULL,
	FOREIGN KEY (`track_id`) REFERENCES `tracks`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `playback_history_track_idx` ON `playback_history` (`track_id`,`played_at`);--> statement-breakpoint
CREATE TABLE `playlist_tracks` (
	`id` text PRIMARY KEY NOT NULL,
	`playlist_id` text NOT NULL,
	`track_id` text,
	`provider_playlist_item_id` text,
	`position` integer NOT NULL,
	`added_at` integer NOT NULL,
	`removed_at` integer,
	FOREIGN KEY (`playlist_id`) REFERENCES `playlists`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`track_id`) REFERENCES `tracks`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `playlist_tracks_order_idx` ON `playlist_tracks` (`playlist_id`,`position`);--> statement-breakpoint
CREATE INDEX `playlist_tracks_track_idx` ON `playlist_tracks` (`track_id`);--> statement-breakpoint
CREATE TABLE `playlists` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`description` text,
	`source_type` text DEFAULT 'local' NOT NULL,
	`source_id` text,
	`source_url` text,
	`artwork_id` text,
	`sync_enabled` integer DEFAULT false NOT NULL,
	`sync_interval` text DEFAULT 'manual' NOT NULL,
	`last_synced_at` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`artwork_id`) REFERENCES `artwork`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `playlists_name_idx` ON `playlists` (`name`);--> statement-breakpoint
CREATE TABLE `settings` (
	`key` text PRIMARY KEY NOT NULL,
	`value` text NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `storage_roots` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`path` text NOT NULL,
	`type` text DEFAULT 'music' NOT NULL,
	`is_default` integer DEFAULT false NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `storage_roots_path_unique` ON `storage_roots` (`path`);--> statement-breakpoint
CREATE TABLE `sync_history` (
	`id` text PRIMARY KEY NOT NULL,
	`playlist_id` text NOT NULL,
	`previous_count` integer NOT NULL,
	`current_count` integer NOT NULL,
	`added_count` integer NOT NULL,
	`removed_count` integer NOT NULL,
	`matched_count` integer NOT NULL,
	`failed_count` integer NOT NULL,
	`status` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`playlist_id`) REFERENCES `playlists`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `track_sources` (
	`id` text PRIMARY KEY NOT NULL,
	`track_id` text NOT NULL,
	`provider` text NOT NULL,
	`provider_track_id` text,
	`source_url` text,
	`source_metadata` text,
	`availability` text DEFAULT 'unknown' NOT NULL,
	`acquisition_status` text DEFAULT 'metadata_only' NOT NULL,
	`last_checked_at` integer,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`track_id`) REFERENCES `tracks`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `track_sources_provider_track_idx` ON `track_sources` (`provider`,`provider_track_id`);--> statement-breakpoint
CREATE INDEX `track_sources_track_idx` ON `track_sources` (`track_id`);--> statement-breakpoint
CREATE TABLE `tracks` (
	`id` text PRIMARY KEY NOT NULL,
	`title` text NOT NULL,
	`artist` text DEFAULT 'Unknown Artist' NOT NULL,
	`album` text,
	`album_artist` text,
	`genre` text,
	`release_year` integer,
	`duration` real,
	`artwork_id` text,
	`bpm` real,
	`musical_key` text,
	`camelot_key` text,
	`analysis_confidence` real,
	`is_favourite` integer DEFAULT false NOT NULL,
	`play_count` integer DEFAULT 0 NOT NULL,
	`last_played_at` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`artwork_id`) REFERENCES `artwork`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `tracks_title_idx` ON `tracks` (`title`);--> statement-breakpoint
CREATE INDEX `tracks_artist_idx` ON `tracks` (`artist`);--> statement-breakpoint
CREATE INDEX `tracks_added_idx` ON `tracks` (`created_at`);