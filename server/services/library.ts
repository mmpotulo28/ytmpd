import "server-only"

import { and, asc, desc, eq, inArray, like, or, sql } from "drizzle-orm"
import { getDatabase, createId } from "../database"
import {
  downloadJobs,
  mediaFiles,
  playbackHistory,
  playlistTracks,
  trackSources,
  tracks,
} from "../database/schema"
import { checksumFile } from "./storage"
import { probeMedia } from "../media/ffprobe"
import { readAudioMetadata } from "../media/metadata"
import { storeArtwork } from "../media/artwork"
import { ApiError } from "../api"

export type TrackInput = {
  title: string
  artist?: string
  album?: string
  albumArtist?: string
  genre?: string
  releaseYear?: number
  duration?: number
  artworkId?: string
  bpm?: number
  musicalKey?: string
}

export async function createTrack(input: TrackInput) {
  const { db } = getDatabase()
  const id = createId()
  const now = new Date()
  await db
    .insert(tracks)
    .values({
      id,
      title: input.title,
      artist: input.artist || "Unknown Artist",
      album: input.album ?? null,
      albumArtist: input.albumArtist ?? null,
      genre: input.genre ?? null,
      releaseYear: input.releaseYear ?? null,
      duration: input.duration ?? null,
      artworkId: input.artworkId ?? null,
      bpm: input.bpm ?? null,
      musicalKey: input.musicalKey ?? null,
      createdAt: now,
      updatedAt: now,
    })
  return id
}

export async function attachMediaFile(
  trackId: string,
  rootId: string,
  rootPath: string,
  filePath: string,
  relativePath: string,
  fileName: string
) {
  const { db } = getDatabase()
  const [duplicate] = await db
    .select()
    .from(mediaFiles)
    .where(eq(mediaFiles.checksum, await checksumFile(filePath)))
    .limit(1)
  if (duplicate)
    return {
      mediaFileId: duplicate.id,
      duplicate: true,
      trackId: duplicate.trackId,
    }
  const file = await import("node:fs/promises").then(({ stat }) =>
    stat(filePath)
  )
  const probed = await probeMedia(filePath)
  const embedded = await readAudioMetadata(filePath).catch(() => ({}))
  const artworkId =
    embedded.artworkData && embedded.artworkMimeType
      ? await storeArtwork(
          embedded.artworkData,
          embedded.artworkMimeType
        ).catch(() => undefined)
      : undefined
  const now = new Date()
  const mediaFileId = createId()
  await db
    .insert(mediaFiles)
    .values({
      id: mediaFileId,
      trackId,
      storageRootId: rootId,
      relativePath,
      fileName,
      fileSize: file.size,
      format: fileName.split(".").pop()?.toLowerCase() ?? "unknown",
      codec: probed.codec,
      bitrate: probed.bitrate
        ? Math.round(probed.bitrate / 1000)
        : (embedded.bitrate ?? null),
      sampleRate: probed.sampleRate ?? null,
      channels: probed.channels ?? null,
      checksum: await checksumFile(filePath),
      createdAt: now,
      updatedAt: now,
    })
  if (!embedded.title) return { mediaFileId, duplicate: false, trackId }
  await db
    .update(tracks)
    .set({
      title: embedded.title,
      artist: embedded.artist ?? "Unknown Artist",
      album: embedded.album ?? null,
      albumArtist: embedded.albumArtist ?? null,
      genre: embedded.genre ?? null,
      releaseYear: embedded.releaseYear ?? null,
      duration: probed.duration || embedded.duration || null,
      artworkId: artworkId ?? null,
      updatedAt: now,
    })
    .where(eq(tracks.id, trackId))
  return { mediaFileId, duplicate: false, trackId }
}

export async function importMediaFile(
  filePath: string,
  rootId: string,
  rootPath: string,
  relativePath: string,
  fileName: string,
  source = "local"
) {
  const { db } = getDatabase()
  const checksum = await checksumFile(filePath)
  const [exact] = await db
    .select({ id: mediaFiles.id, trackId: mediaFiles.trackId })
    .from(mediaFiles)
    .where(eq(mediaFiles.checksum, checksum))
    .limit(1)
  if (exact) {
    return {
      trackId: exact.trackId,
      mediaFileId: exact.id,
      duplicate: true,
      possibleDuplicate: false,
    }
  }
  const metadata = await readAudioMetadata(filePath).catch(() => ({}))
  const probe = await probeMedia(filePath)
  const title = metadata.title || fileName.replace(/\.[^.]+$/, "")
  const artist = metadata.artist || "Unknown Artist"
  const normalized = normalize(`${artist} ${title}`)
  const possible = await db
    .select({
      id: tracks.id,
      title: tracks.title,
      artist: tracks.artist,
      duration: tracks.duration,
    })
    .from(tracks)
  const possibleDuplicate = possible.find(
    (track) =>
      normalize(`${track.artist} ${track.title}`) === normalized &&
      (!track.duration ||
        !probe.duration ||
        Math.abs(track.duration - probe.duration) <= 3)
  )
  const trackId =
    possibleDuplicate?.id ??
    (await createTrack({
      title,
      artist,
      album: metadata.album,
      albumArtist: metadata.albumArtist,
      genre: metadata.genre,
      releaseYear: metadata.releaseYear,
      duration: probe.duration || metadata.duration,
    }))
  const attached = await attachMediaFile(
    trackId,
    rootId,
    rootPath,
    filePath,
    relativePath,
    fileName
  )
  const now = new Date()
  await db
    .insert(trackSources)
    .values({
      id: createId(),
      trackId,
      provider: source,
      providerTrackId: null,
      sourceUrl: null,
      sourceMetadata: null,
      availability: "local",
      acquisitionStatus: "available",
      lastCheckedAt: now,
      createdAt: now,
    })
  return { trackId, ...attached, possibleDuplicate: !!possibleDuplicate }
}

export function normalize(value: string) {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
}

export async function getLibrary(
  options: {
    query?: string
    sort?: string
    direction?: string
    favourite?: boolean
    limit?: number
    offset?: number
  } = {}
) {
  const { db } = getDatabase()
  const limit = Math.min(500, Math.max(1, options.limit ?? 100))
  const offset = Math.max(0, options.offset ?? 0)
  const clauses = []
  if (options.favourite) clauses.push(eq(tracks.isFavourite, true))
  if (options.query?.trim()) {
    const query = `%${options.query.trim().replace(/[%_]/g, "\\$&")}%`
    clauses.push(
      or(
        like(tracks.title, query),
        like(tracks.artist, query),
        like(tracks.album, query)
      )!
    )
  }
  const order =
    options.sort === "artist"
      ? tracks.artist
      : options.sort === "added"
        ? tracks.createdAt
        : tracks.title
  const orderBy = options.direction === "desc" ? desc(order) : asc(order)
  const results = await db
    .select()
    .from(tracks)
    .where(clauses.length ? and(...clauses) : undefined)
    .orderBy(orderBy)
    .limit(limit)
    .offset(offset)
  const files = results.length
    ? await db
        .select()
        .from(mediaFiles)
        .where(
          inArray(
            mediaFiles.trackId,
            results.map((track) => track.id)
          )
        )
    : []
  const filesByTrack = new Map<string, typeof files>()
  for (const file of files) {
    const trackFiles = filesByTrack.get(file.trackId) ?? []
    trackFiles.push(file)
    filesByTrack.set(file.trackId, trackFiles)
  }
  const [{ count = 0 } = {}] = await db
    .select({ count: sql<number>`count(*)` })
    .from(tracks)
    .where(clauses.length ? and(...clauses) : undefined)
  return {
    items: results.map((track) => ({
      ...track,
      mediaFiles: filesByTrack.get(track.id) ?? [],
    })),
    total: count,
    limit,
    offset,
  }
}

export async function getTrack(id: string) {
  const { db } = getDatabase()
  const [track] = await db
    .select()
    .from(tracks)
    .where(eq(tracks.id, id))
    .limit(1)
  if (!track) return undefined
  const files = await db
    .select()
    .from(mediaFiles)
    .where(eq(mediaFiles.trackId, id))
  const sources = await db
    .select()
    .from(trackSources)
    .where(eq(trackSources.trackId, id))
  return { ...track, mediaFiles: files, sources }
}

export async function updateTrack(id: string, input: Partial<TrackInput>) {
  const { db } = getDatabase()
  const [existing] = await db
    .select({ id: tracks.id })
    .from(tracks)
    .where(eq(tracks.id, id))
    .limit(1)
  if (!existing)
    throw new ApiError("FILE_NOT_FOUND", "Track was not found.", 404)
  await db
    .update(tracks)
    .set({ ...input, updatedAt: new Date() })
    .where(eq(tracks.id, id))
  return getTrack(id)
}

export async function deleteTrackRecord(id: string) {
  const { db } = getDatabase()
  // Removing a library record never deletes user media from disk.
  await db.delete(tracks).where(eq(tracks.id, id))
}

export async function setFavourite(id: string) {
  const { db } = getDatabase()
  const [track] = await db
    .select({ isFavourite: tracks.isFavourite })
    .from(tracks)
    .where(eq(tracks.id, id))
    .limit(1)
  if (!track) throw new ApiError("FILE_NOT_FOUND", "Track was not found.", 404)
  const isFavourite = !track.isFavourite
  await db
    .update(tracks)
    .set({ isFavourite, updatedAt: new Date() })
    .where(eq(tracks.id, id))
  return isFavourite
}

export async function getLibraryStats() {
  const { db } = getDatabase()
  const [{ tracks: trackCount = 0 } = {}] = await db
    .select({ tracks: sql<number>`count(*)` })
    .from(tracks)
  const [{ playlists: playlistCount = 0 } = {}] = await db
    .select({ playlists: sql<number>`count(*)` })
    .from((await import("../database/schema")).playlists)
  const [{ active = 0 } = {}] = await db
    .select({ active: sql<number>`count(*)` })
    .from(downloadJobs)
    .where(eq(downloadJobs.status, "active"))
  const [{ completed = 0 } = {}] = await db
    .select({ completed: sql<number>`count(*)` })
    .from(downloadJobs)
    .where(eq(downloadJobs.status, "completed"))
  const [{ failed = 0 } = {}] = await db
    .select({ failed: sql<number>`count(*)` })
    .from(downloadJobs)
    .where(eq(downloadJobs.status, "failed"))
  const [{ bytes = 0 } = {}] = await db
    .select({ bytes: sql<number>`coalesce(sum(${mediaFiles.fileSize}), 0)` })
    .from(mediaFiles)
  return {
    tracks: trackCount,
    playlists: playlistCount,
    activeDownloads: active,
    completedDownloads: completed,
    failedDownloads: failed,
    storageBytes: bytes,
  }
}

export async function recordPlayback(trackId: string, playedDuration: number) {
  const { db } = getDatabase()
  const now = new Date()
  await db
    .insert(playbackHistory)
    .values({ id: createId(), trackId, playedAt: now, playedDuration })
  await db
    .update(tracks)
    .set({
      playCount: sql`${tracks.playCount} + 1`,
      lastPlayedAt: now,
      updatedAt: now,
    })
    .where(eq(tracks.id, trackId))
}

export async function findDuplicateCandidates() {
  const { db } = getDatabase()
  const rows = await db
    .select({ track: tracks, file: mediaFiles })
    .from(tracks)
    .leftJoin(mediaFiles, eq(mediaFiles.trackId, tracks.id))
    .orderBy(asc(tracks.artist), asc(tracks.title))
    .limit(5000)
  const results: Array<{
    left: (typeof rows)[number]["track"]
    right: (typeof rows)[number]["track"]
    confidence: "exact" | "possible"
  }> = []
  const seenChecksums = new Map<string, (typeof rows)[number]>()
  const titleGroups = new Map<string, typeof rows>()
  for (const row of rows) {
    if (row.file?.checksum) {
      const previous = seenChecksums.get(row.file.checksum)
      if (previous)
        results.push({
          left: previous.track,
          right: row.track,
          confidence: "exact",
        })
      else seenChecksums.set(row.file.checksum, row)
    }
    const key = `${normalize(row.track.artist)}\u0000${normalize(row.track.title)}`
    const group = titleGroups.get(key) ?? []
    for (const previous of group) {
      const durationMatch =
        !previous.track.duration ||
        !row.track.duration ||
        Math.abs(previous.track.duration - row.track.duration) <= 3
      if (durationMatch && previous.file?.checksum !== row.file?.checksum)
        results.push({
          left: previous.track,
          right: row.track,
          confidence: "possible",
        })
      if (results.length >= 200) return results
    }
    group.push(row)
    titleGroups.set(key, group)
  }
  return results
}

export async function getArtistSummaries() {
  const { db } = getDatabase()
  return db
    .select({
      name: tracks.artist,
      trackCount: sql<number>`count(*)`,
      duration: sql<number>`coalesce(sum(${tracks.duration}), 0)`,
    })
    .from(tracks)
    .groupBy(tracks.artist)
    .orderBy(asc(tracks.artist))
    .limit(2000)
}

export async function getAlbumSummaries() {
  const { db } = getDatabase()
  return db
    .select({
      name: tracks.album,
      artist: tracks.albumArtist,
      trackArtist: tracks.artist,
      trackCount: sql<number>`count(*)`,
      duration: sql<number>`coalesce(sum(${tracks.duration}), 0)`,
    })
    .from(tracks)
    .where(sql`${tracks.album} IS NOT NULL AND ${tracks.album} <> ''`)
    .groupBy(tracks.album, tracks.albumArtist, tracks.artist)
    .orderBy(asc(tracks.album))
    .limit(2000)
}
