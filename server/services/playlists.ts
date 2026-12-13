import "server-only"

import { and, asc, desc, eq, isNull, sql } from "drizzle-orm"
import { getDatabase, createId } from "../database"
import { downloadJobs, mediaFiles, playlistTracks, playlists, trackSources, tracks, syncHistory } from "../database/schema"
import { ApiError } from "../api"
import { youtubeProvider } from "../providers/youtube"
import type { TrackMetadata } from "../providers/types"

export async function listPlaylists(query?: string) {
  const { db } = getDatabase()
  const rows = await db.select({ playlist: playlists, trackCount: sql<number>`count(${playlistTracks.id})`, availableCount: sql<number>`sum(case when ${mediaFiles.id} is not null then 1 else 0 end)`, duration: sql<number>`coalesce(sum(${tracks.duration}), 0)` })
    .from(playlists).leftJoin(playlistTracks, and(eq(playlistTracks.playlistId, playlists.id), isNull(playlistTracks.removedAt))).leftJoin(tracks, eq(tracks.id, playlistTracks.trackId)).leftJoin(mediaFiles, eq(mediaFiles.trackId, tracks.id))
    .groupBy(playlists.id).orderBy(desc(playlists.updatedAt))
  const needle = query?.trim().toLowerCase()
  return rows.filter(({ playlist }) => !needle || playlist.name.toLowerCase().includes(needle))
}

export async function createPlaylist(input: { name: string; description?: string; sourceType?: string; sourceUrl?: string }) {
  const { db } = getDatabase()
  const id = createId()
  const now = new Date()
  await db.insert(playlists).values({ id, name: input.name.trim(), description: input.description ?? null, sourceType: input.sourceType ?? "local", sourceUrl: input.sourceUrl ?? null, createdAt: now, updatedAt: now })
  return getPlaylist(id)
}

export async function getPlaylist(id: string) {
  const { db } = getDatabase()
  const [playlist] = await db.select().from(playlists).where(eq(playlists.id, id)).limit(1)
  if (!playlist) return undefined
  const items = await db.select({ item: playlistTracks, track: tracks, media: mediaFiles, source: trackSources })
    .from(playlistTracks).leftJoin(tracks, eq(playlistTracks.trackId, tracks.id)).leftJoin(mediaFiles, eq(mediaFiles.trackId, tracks.id)).leftJoin(trackSources, eq(trackSources.trackId, tracks.id))
    .where(and(eq(playlistTracks.playlistId, id), isNull(playlistTracks.removedAt))).orderBy(asc(playlistTracks.position))
  const history = await db.select().from(syncHistory).where(eq(syncHistory.playlistId, id)).orderBy(desc(syncHistory.createdAt)).limit(10)
  return { ...playlist, tracks: items.map(({ item, track, media, source }) => ({ ...item, track: track ? { ...track, hasLocalFile: Boolean(media), source: source?.provider } : null })), syncHistory: history }
}

export async function updatePlaylist(id: string, input: Partial<{ name: string; description: string; syncEnabled: boolean; syncInterval: string }>) {
  const { db } = getDatabase()
  await db.update(playlists).set({ ...input, updatedAt: new Date() }).where(eq(playlists.id, id))
  return getPlaylist(id)
}

export async function deletePlaylist(id: string) {
  const { db } = getDatabase()
  await db.delete(playlists).where(eq(playlists.id, id))
}

export async function addPlaylistTracks(playlistId: string, trackIds: string[]) {
  const { db } = getDatabase()
  const [playlist] = await db.select().from(playlists).where(eq(playlists.id, playlistId)).limit(1)
  if (!playlist) throw new ApiError("FILE_NOT_FOUND", "Playlist was not found.", 404)
  const [{ maxPosition = -1 } = {}] = await db.select({ maxPosition: sql<number>`coalesce(max(${playlistTracks.position}), -1)` }).from(playlistTracks).where(eq(playlistTracks.playlistId, playlistId))
  const now = new Date()
  await db.transaction(async (tx) => {
    for (let index = 0; index < trackIds.length; index++) await tx.insert(playlistTracks).values({ id: createId(), playlistId, trackId: trackIds[index], position: maxPosition + index + 1, addedAt: now })
  })
  return getPlaylist(playlistId)
}

export async function removePlaylistItem(playlistId: string, itemId: string) {
  const { db } = getDatabase()
  await db.delete(playlistTracks).where(and(eq(playlistTracks.playlistId, playlistId), eq(playlistTracks.id, itemId)))
}

export async function syncYouTubePlaylist(playlistId: string) {
  const playlist = await getPlaylist(playlistId)
  if (!playlist) throw new ApiError("FILE_NOT_FOUND", "Playlist was not found.", 404)
  if (!playlist.sourceUrl || !youtubeProvider.canHandle(playlist.sourceUrl)) throw new ApiError("UNSUPPORTED_PROVIDER", "This playlist does not have a supported synchronization source.", 422)
  const analysis = await youtubeProvider.analyze(playlist.sourceUrl)
  if (analysis.kind !== "playlist") throw new ApiError("INVALID_PLAYLIST", "The source URL did not resolve to a playlist.", 422)
  const { db } = getDatabase()
  const existing = playlist.tracks
  const existingProviderItems = new Set(existing.map((item) => item.providerPlaylistItemId).filter(Boolean))
  const incoming = analysis.playlist.tracks
  const incomingIds = new Set(incoming.map((track) => track.providerTrackId))
  const now = new Date()
  let addedCount = 0
  let matchedCount = 0
  await db.transaction(async (tx) => {
    for (let index = 0; index < incoming.length; index++) {
      const metadata = incoming[index]
      const matchingSource = metadata.providerTrackId ? await tx.select({ trackId: trackSources.trackId }).from(trackSources).where(and(eq(trackSources.provider, "youtube"), eq(trackSources.providerTrackId, metadata.providerTrackId))).limit(1) : []
      let trackId = matchingSource[0]?.trackId
      if (!trackId) {
        trackId = createId()
        await tx.insert(tracks).values({ id: trackId, title: metadata.title, artist: metadata.artist, createdAt: now, updatedAt: now })
        await tx.insert(trackSources).values({ id: createId(), trackId, provider: "youtube", providerTrackId: metadata.providerTrackId ?? null, sourceUrl: metadata.sourceUrl, sourceMetadata: JSON.stringify(metadata), availability: "metadata", acquisitionStatus: "metadata_only", lastCheckedAt: now, createdAt: now })
      } else matchedCount++
      const old = existing.find((entry) => entry.providerPlaylistItemId === metadata.providerTrackId)
      if (old) {
        await tx.update(playlistTracks).set({ position: index }).where(eq(playlistTracks.id, old.id))
      } else {
        await tx.insert(playlistTracks).values({ id: createId(), playlistId, trackId, providerPlaylistItemId: metadata.providerTrackId ?? null, position: index, addedAt: now })
        addedCount++
      }
    }
    for (const old of existing) {
      if (old.providerPlaylistItemId && !incomingIds.has(old.providerPlaylistItemId)) await tx.update(playlistTracks).set({ removedAt: now }).where(eq(playlistTracks.id, old.id))
    }
    await tx.update(playlists).set({ name: analysis.playlist.title, description: analysis.playlist.description ?? null, lastSyncedAt: now, updatedAt: now }).where(eq(playlists.id, playlistId))
    await tx.insert(syncHistory).values({ id: createId(), playlistId, previousCount: existing.length, currentCount: incoming.length, addedCount, removedCount: Math.max(0, existing.length - incoming.length + addedCount), matchedCount, failedCount: 0, status: analysis.playlist.nextPageToken ? "partial" : "completed", createdAt: now })
  })
  return { addedCount, removedCount: Math.max(0, existing.length - incoming.length + addedCount), matchedCount, currentCount: incoming.length, partial: Boolean(analysis.playlist.nextPageToken) }
}

export async function exportPlaylist(playlistId: string, format: "csv" | "m3u") {
  const detail = await getPlaylist(playlistId)
  if (!detail) throw new ApiError("FILE_NOT_FOUND", "Playlist was not found.", 404)
  if (format === "csv") {
    const escape = (value: unknown) => `"${String(value ?? "").replace(/"/g, '""')}"`
    const rows = ["position,title,artist,album,duration,available", ...detail.tracks.map((entry) => [entry.position + 1, entry.track?.title, entry.track?.artist, entry.track?.album, entry.track?.duration, entry.track?.hasLocalFile].map(escape).join(","))]
    return rows.join("\r\n")
  }
  const lines = ["#EXTM3U", ...detail.tracks.map((entry) => `#EXTINF:${Math.round(entry.track?.duration ?? -1)},${entry.track?.artist ?? "Unknown Artist"} - ${entry.track?.title ?? "Unknown Title"}\n${entry.track?.mediaFiles?.[0]?.relativePath ?? entry.track?.title ?? ""}`)]
  return lines.join("\n")
}

export async function createPlaylistFromAnalysis(name: string, sourceUrl: string, tracks: TrackMetadata[]) {
  const created = await createPlaylist({ name, sourceType: "youtube", sourceUrl })
  if (!created) throw new Error("Playlist creation failed.")
  const { db } = getDatabase()
  const now = new Date()
  await db.transaction(async (tx) => {
    for (let position = 0; position < tracks.length; position++) {
      const metadata = tracks[position]
      let source = metadata.providerTrackId ? (await tx.select().from(trackSources).where(and(eq(trackSources.provider, metadata.provider), eq(trackSources.providerTrackId, metadata.providerTrackId))).limit(1))[0] : undefined
      let trackId = source?.trackId
      if (!trackId) {
        trackId = createId()
        await tx.insert(tracks).values({ id: trackId, title: metadata.title, artist: metadata.artist, duration: metadata.duration ?? null, createdAt: now, updatedAt: now })
        await tx.insert(trackSources).values({ id: createId(), trackId, provider: metadata.provider, providerTrackId: metadata.providerTrackId ?? null, sourceUrl: metadata.sourceUrl, sourceMetadata: JSON.stringify(metadata), availability: "metadata", acquisitionStatus: "metadata_only", createdAt: now, lastCheckedAt: now })
      }
      await tx.insert(playlistTracks).values({ id: createId(), playlistId: created.id, trackId, providerPlaylistItemId: metadata.providerTrackId ?? null, position, addedAt: now })
    }
  })
  return getPlaylist(created.id)
}

