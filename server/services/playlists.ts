import "server-only"

import { and, asc, desc, eq, inArray, isNull, sql } from "drizzle-orm"
import { getDatabase, createId } from "../database"
import {
  mediaFiles,
  playlistTracks,
  playlists,
  trackSources,
  tracks,
  syncHistory,
} from "../database/schema"
import { ApiError } from "../api"
import { youtubeProvider } from "../providers/youtube"
import type { TrackMetadata } from "../providers/types"

export async function listPlaylists(query?: string) {
  const { db } = getDatabase()
  const rows = await db.select().from(playlists).orderBy(desc(playlists.updatedAt))
  const needle = query?.trim().toLowerCase()
  const filtered = rows.filter(
    (playlist) => !needle || playlist.name.toLowerCase().includes(needle)
  )
  return Promise.all(
    filtered.map(async (playlist) => {
      const [summary] = await db
        .select({
          trackCount: sql<number>`count(${playlistTracks.id})`,
          availableCount: sql<number>`coalesce(sum(case when exists (select 1 from media_files mf where mf.track_id = ${playlistTracks.trackId} and mf.is_missing = 0) then 1 else 0 end), 0)`,
          duration: sql<number>`coalesce(sum(${tracks.duration}), 0)`,
        })
        .from(playlistTracks)
        .leftJoin(tracks, eq(tracks.id, playlistTracks.trackId))
        .where(
          and(
            eq(playlistTracks.playlistId, playlist.id),
            isNull(playlistTracks.removedAt)
          )
        )
      return {
        ...playlist,
        trackCount: summary?.trackCount ?? 0,
        availableCount: summary?.availableCount ?? 0,
        duration: summary?.duration ?? 0,
      }
    })
  )
}

export async function createPlaylist(input: {
  name: string
  description?: string
  sourceType?: string
  sourceUrl?: string
}) {
  const { db } = getDatabase()
  const id = createId()
  const now = new Date()
  await db
    .insert(playlists)
    .values({
      id,
      name: input.name.trim(),
      description: input.description ?? null,
      sourceType: input.sourceType ?? "local",
      sourceUrl: input.sourceUrl ?? null,
      createdAt: now,
      updatedAt: now,
    })
  return getPlaylist(id)
}

export async function getPlaylist(id: string) {
  const { db } = getDatabase()
  const [playlist] = await db
    .select()
    .from(playlists)
    .where(eq(playlists.id, id))
    .limit(1)
  if (!playlist) return undefined
  const baseItems = await db
    .select({ item: playlistTracks, track: tracks })
    .from(playlistTracks)
    .leftJoin(tracks, eq(playlistTracks.trackId, tracks.id))
    .where(
      and(eq(playlistTracks.playlistId, id), isNull(playlistTracks.removedAt))
    )
    .orderBy(asc(playlistTracks.position))
  const trackIds = [
    ...new Set(
      baseItems
        .map(({ track }) => track?.id)
        .filter((value): value is string => Boolean(value))
    ),
  ]
  const files = trackIds.length
    ? await db
        .select()
        .from(mediaFiles)
        .where(inArray(mediaFiles.trackId, trackIds))
    : []
  const sources = trackIds.length
    ? await db
        .select()
        .from(trackSources)
        .where(inArray(trackSources.trackId, trackIds))
    : []
  const items = baseItems.map(({ item, track }) => {
    const trackFiles = track
      ? files.filter((file) => file.trackId === track.id)
      : []
    const source = track
      ? sources.find((entry) => entry.trackId === track.id)
      : undefined
    return {
      item,
      track: track
        ? {
            ...track,
            hasLocalFile: trackFiles.some((file) => !file.isMissing),
            mediaFiles: trackFiles,
            source: source?.provider,
            sourceUrl: source?.sourceUrl,
            providerTrackId: source?.providerTrackId,
          }
        : null,
    }
  })
  const history = await db
    .select()
    .from(syncHistory)
    .where(eq(syncHistory.playlistId, id))
    .orderBy(desc(syncHistory.createdAt))
    .limit(10)
  return {
    ...playlist,
    tracks: items.map(({ item, track }) => ({ ...item, track })),
    syncHistory: history,
  }
}

export async function updatePlaylist(
  id: string,
  input: Partial<{
    name: string
    description: string
    syncEnabled: boolean
    syncInterval: string
  }>
) {
  const { db } = getDatabase()
  await db
    .update(playlists)
    .set({ ...input, updatedAt: new Date() })
    .where(eq(playlists.id, id))
  return getPlaylist(id)
}

export async function deletePlaylist(id: string) {
  const { db } = getDatabase()
  await db.delete(playlists).where(eq(playlists.id, id))
}

export async function addPlaylistTracks(
  playlistId: string,
  trackIds: string[]
) {
  const { db } = getDatabase()
  const [playlist] = await db
    .select()
    .from(playlists)
    .where(eq(playlists.id, playlistId))
    .limit(1)
  if (!playlist)
    throw new ApiError("FILE_NOT_FOUND", "Playlist was not found.", 404)
  const [{ maxPosition = -1 } = {}] = await db
    .select({
      maxPosition: sql<number>`coalesce(max(${playlistTracks.position}), -1)`,
    })
    .from(playlistTracks)
    .where(eq(playlistTracks.playlistId, playlistId))
  const now = new Date()
  db.transaction((tx) => {
    for (let index = 0; index < trackIds.length; index++)
      tx.insert(playlistTracks)
        .values({
          id: createId(),
          playlistId,
          trackId: trackIds[index],
          position: maxPosition + index + 1,
          addedAt: now,
        })
        .run()
  })
  return getPlaylist(playlistId)
}

export async function removePlaylistItem(playlistId: string, itemId: string) {
  const { db } = getDatabase()
  await db
    .delete(playlistTracks)
    .where(
      and(
        eq(playlistTracks.playlistId, playlistId),
        eq(playlistTracks.id, itemId)
      )
    )
}

export async function syncYouTubePlaylist(playlistId: string) {
  const playlist = await getPlaylist(playlistId)
  if (!playlist)
    throw new ApiError("FILE_NOT_FOUND", "Playlist was not found.", 404)
  if (!playlist.sourceUrl || !youtubeProvider.canHandle(playlist.sourceUrl))
    throw new ApiError(
      "UNSUPPORTED_PROVIDER",
      "This playlist does not have a supported synchronization source.",
      422
    )
  const analysis = await youtubeProvider.analyze(playlist.sourceUrl)
  if (analysis.kind !== "playlist")
    throw new ApiError(
      "INVALID_PLAYLIST",
      "The source URL did not resolve to a playlist.",
      422
    )
  const { db } = getDatabase()
  const existing = playlist.tracks
  const incoming = analysis.playlist.tracks
  const incomingIds = new Set(
    incoming.map(
      (track) => track.providerPlaylistItemId ?? track.providerTrackId
    )
  )
  const now = new Date()
  let addedCount = 0
  let matchedCount = 0
  db.transaction((tx) => {
    for (let index = 0; index < incoming.length; index++) {
      const metadata = incoming[index]
      const matchingSource = metadata.providerTrackId
        ? tx
            .select({ trackId: trackSources.trackId })
            .from(trackSources)
            .where(
              and(
                eq(trackSources.provider, "youtube"),
                eq(trackSources.providerTrackId, metadata.providerTrackId)
              )
            )
            .limit(1)
            .get()
        : undefined
      let trackId = matchingSource?.trackId
      if (!trackId) {
        trackId = createId()
        tx.insert(tracks)
          .values({
            id: trackId,
            title: metadata.title,
            artist: metadata.artist,
            createdAt: now,
            updatedAt: now,
          })
          .run()
        tx.insert(trackSources)
          .values({
            id: createId(),
            trackId,
            provider: "youtube",
            providerTrackId: metadata.providerTrackId ?? null,
            sourceUrl: metadata.sourceUrl,
            sourceMetadata: JSON.stringify(metadata),
            availability: "metadata",
            acquisitionStatus: "metadata_only",
            lastCheckedAt: now,
            createdAt: now,
          })
          .run()
      } else matchedCount++
      const providerItemId =
        metadata.providerPlaylistItemId ?? metadata.providerTrackId
      const old = existing.find(
        (entry) => entry.providerPlaylistItemId === providerItemId
      )
      if (old) {
        tx.update(playlistTracks)
          .set({ position: index, removedAt: null })
          .where(eq(playlistTracks.id, old.id))
          .run()
      } else {
        tx.insert(playlistTracks)
          .values({
            id: createId(),
            playlistId,
            trackId,
            providerPlaylistItemId: providerItemId ?? null,
            position: index,
            addedAt: now,
          })
          .run()
        addedCount++
      }
    }
    for (const old of existing) {
      if (
        old.providerPlaylistItemId &&
        !incomingIds.has(old.providerPlaylistItemId)
      )
        tx.update(playlistTracks)
          .set({ removedAt: now })
          .where(eq(playlistTracks.id, old.id))
          .run()
    }
    tx.update(playlists)
      .set({
        name: analysis.playlist.title,
        description: analysis.playlist.description ?? null,
        lastSyncedAt: now,
        updatedAt: now,
      })
      .where(eq(playlists.id, playlistId))
      .run()
    tx.insert(syncHistory)
      .values({
        id: createId(),
        playlistId,
        previousCount: existing.length,
        currentCount: incoming.length,
        addedCount,
        removedCount: Math.max(
          0,
          existing.length - incoming.length + addedCount
        ),
        matchedCount,
        failedCount: 0,
        status: analysis.playlist.nextPageToken ? "partial" : "completed",
        createdAt: now,
      })
      .run()
  })
  return {
    addedCount,
    removedCount: Math.max(0, existing.length - incoming.length + addedCount),
    matchedCount,
    currentCount: incoming.length,
    partial: Boolean(analysis.playlist.nextPageToken),
  }
}

export async function exportPlaylist(
  playlistId: string,
  format: "csv" | "m3u"
) {
  const detail = await getPlaylist(playlistId)
  if (!detail)
    throw new ApiError("FILE_NOT_FOUND", "Playlist was not found.", 404)
  if (format === "csv") {
    const escape = (value: unknown) =>
      `"${String(value ?? "").replace(/"/g, '""')}"`
    const rows = [
      "position,title,artist,album,duration,available",
      ...detail.tracks.map((entry) =>
        [
          entry.position + 1,
          entry.track?.title,
          entry.track?.artist,
          entry.track?.album,
          entry.track?.duration,
          entry.track?.hasLocalFile,
        ]
          .map(escape)
          .join(",")
      ),
    ]
    return rows.join("\r\n")
  }
  const lines = [
    "#EXTM3U",
    ...detail.tracks.map(
      (entry) =>
        `#EXTINF:${Math.round(entry.track?.duration ?? -1)},${entry.track?.artist ?? "Unknown Artist"} - ${entry.track?.title ?? "Unknown Title"}\n${entry.track?.mediaFiles?.[0]?.relativePath ?? entry.track?.title ?? ""}`
    ),
  ]
  return lines.join("\n")
}

export async function createPlaylistFromAnalysis(
  name: string,
  sourceUrl: string,
  tracks: TrackMetadata[]
) {
  const created = await createPlaylist({
    name,
    sourceType: "youtube",
    sourceUrl,
  })
  if (!created) throw new Error("Playlist creation failed.")
  const { db } = getDatabase()
  const now = new Date()
  await db.transaction(async (tx) => {
    for (let position = 0; position < tracks.length; position++) {
      const metadata = tracks[position]
      const source = metadata.providerTrackId
        ? tx
            .select()
            .from(trackSources)
            .where(
              and(
                eq(trackSources.provider, metadata.provider),
                eq(trackSources.providerTrackId, metadata.providerTrackId)
              )
            )
            .limit(1)
            .get()
        : undefined
      let trackId = source?.trackId
      if (!trackId) {
        trackId = createId()
        tx.insert(tracks)
          .values({
            id: trackId,
            title: metadata.title,
            artist: metadata.artist,
            duration: metadata.duration ?? null,
            createdAt: now,
            updatedAt: now,
          })
          .run()
        tx.insert(trackSources)
          .values({
            id: createId(),
            trackId,
            provider: metadata.provider,
            providerTrackId: metadata.providerTrackId ?? null,
            sourceUrl: metadata.sourceUrl,
            sourceMetadata: JSON.stringify(metadata),
            availability: "metadata",
            acquisitionStatus: "metadata_only",
            createdAt: now,
            lastCheckedAt: now,
          })
          .run()
      }
      tx.insert(playlistTracks)
        .values({
          id: createId(),
          playlistId: created.id,
          trackId,
          providerPlaylistItemId:
            metadata.providerPlaylistItemId ?? metadata.providerTrackId ?? null,
          position,
          addedAt: now,
        })
        .run()
    }
  })
  return getPlaylist(created.id)
}
