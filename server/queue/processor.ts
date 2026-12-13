import "server-only"

import { createWriteStream } from "node:fs"
import { mkdir, readdir, rename, rm, stat } from "node:fs/promises"
import path from "node:path"
import { Readable } from "node:stream"
import { pipeline } from "node:stream/promises"
import { and, eq } from "drizzle-orm"
import { getDatabase, createId } from "../database"
import {
  downloadJobs,
  mediaFiles,
  playlists,
  storageRoots,
  trackSources,
  tracks,
} from "../database/schema"
import { ApiError } from "../api"
import { readConfig } from "../config"
import { fetchPublic, validatePublicUrl } from "../security/network"
import { ensureInsideRoot } from "../security/paths"
import {
  atomicMove,
  attachMediaFile,
  createOutputPath,
  getDefaultStorageRoot,
} from "../services/storage"
import { createTrack } from "../services/library"
import {
  appendJobEvent,
  safeJson,
  updateJobProgress,
  updateJobStatus,
} from "../services/jobs"
import { convertAudio } from "../media/ffmpeg"
import { probeMedia } from "../media/ffprobe"
import { readAudioMetadata } from "../media/metadata"
import { getMediaExecutables, runProcess } from "../media/process"
import { getSetting } from "../services/settings"

const outputFormats = new Set(["mp3", "m4a", "aac", "wav", "flac", "opus"])
const maxSourceBytes = 2 * 1024 * 1024 * 1024

export async function executeJob(
  jobId: string,
  workerId: string,
  signal: AbortSignal
) {
  const { db } = getDatabase()
  const [job] = await db
    .select()
    .from(downloadJobs)
    .where(
      and(
        eq(downloadJobs.id, jobId),
        eq(downloadJobs.workerId, workerId),
        eq(downloadJobs.status, "active")
      )
    )
    .limit(1)
  if (!job) return
  const payload = safeJson(job.payload)
  const temp = readConfig().tempDirectory
  const sourcePath = path.join(temp, `${job.id}.source`)
  const outputPath = path.join(temp, `${job.id}.partial.${job.outputFormat}`)
  let temporaryInputToCleanup: string | undefined

  try {
    if (!outputFormats.has(job.outputFormat))
      throw new ApiError(
        "INVALID_FORMAT",
        "The requested audio format is not supported."
      )
    await reportProgress(job.id, workerId, {
      stage: job.operation === "convert" ? "preparing" : "connecting",
      progress: 2,
    })

    let trackId = job.trackId ?? undefined
    let sourceInfo = payload.source as Record<string, unknown> | undefined
    if (job.operation === "convert") {
      const mediaId = String(payload.mediaFileId ?? "")
      let originalPath: string
      if (mediaId) {
        const [media] = await db
          .select({ media: mediaFiles, root: storageRoots })
          .from(mediaFiles)
          .innerJoin(
            storageRoots,
            eq(mediaFiles.storageRootId, storageRoots.id)
          )
          .where(eq(mediaFiles.id, mediaId))
          .limit(1)
        if (!media)
          throw new ApiError(
            "FILE_NOT_FOUND",
            "The source audio file is no longer in the library.",
            404
          )
        originalPath = await ensureInsideRoot(
          media.root.path,
          media.media.relativePath
        )
        trackId = media.media.trackId
        sourceInfo = {
          sourcePath: originalPath,
          title: payload.title ?? media.media.fileName.replace(/\.[^.]+$/, ""),
        }
      } else {
        const relativePath = String(payload.tempSourcePath ?? "")
        originalPath = await ensureInsideRoot(temp, relativePath)
        temporaryInputToCleanup = originalPath
        sourceInfo = { sourcePath: originalPath, title: payload.title }
      }
      await reportProgress(job.id, workerId, {
        stage: "converting",
        progress: 10,
      })
      await convertAudio(originalPath, outputPath, {
        format: job.outputFormat as
          "mp3" | "m4a" | "aac" | "wav" | "flac" | "opus",
        bitrate: job.outputQuality,
        signal,
        metadata: {
          title: String(payload.title ?? sourceInfo?.title ?? ""),
          artist: String(payload.artist ?? ""),
          album: String(payload.album ?? ""),
        },
      })
    } else {
      const sourceUrl = String(payload.sourceUrl ?? "")
      if (payload.rightsConfirmed !== true)
        throw new ApiError(
          "DOWNLOAD_NOT_PERMITTED",
          "Confirm that you have permission to acquire this media before adding it to the queue.",
          403
        )
      if (payload.provider === "yt-dlp") {
        await reportProgress(job.id, workerId, {
          stage: "downloading",
          progress: 5,
        })
        await downloadWithYtDlp(sourceUrl, sourcePath, signal)
      } else {
        await downloadDirect(
          sourceUrl,
          sourcePath,
          signal,
          job.id,
          workerId
        )
      }
      await reportProgress(job.id, workerId, {
        stage: "converting",
        progress: 65,
      })
      const sourceProbe = await probeMedia(sourcePath)
      const inputFormat = String(payload.sourceFormat ?? "").toLowerCase()
      const probedFormat = sourceProbe.format.toLowerCase()
      const canCopy =
        inputFormat === job.outputFormat ||
        probedFormat.includes(job.outputFormat) ||
        (job.outputFormat === "m4a" && probedFormat.includes("mp4"))
      if (canCopy)
        await rename(sourcePath, outputPath)
      else
        await convertAudio(sourcePath, outputPath, {
          format: job.outputFormat as
            "mp3" | "m4a" | "aac" | "wav" | "flac" | "opus",
          bitrate: job.outputQuality,
          signal,
        })
    }

    if (signal.aborted)
      throw signal.reason ?? new DOMException("Cancelled", "AbortError")
    const probe = await probeMedia(outputPath)
    const embedded = await readAudioMetadata(outputPath).catch(() => ({}))
    const title = String(
      payload.title ??
        embedded.title ??
        sourceInfo?.title ??
        path.basename(
          String(payload.sourceUrl ?? "Track"),
          path.extname(String(payload.sourceUrl ?? ""))
        )
    )
    const artist = String(
      payload.artist ??
        embedded.artist ??
        sourceInfo?.artist ??
        "Unknown Artist"
    )
    if (!trackId)
      trackId = await createTrack({
        title,
        artist,
        album: embedded.album,
        albumArtist: embedded.albumArtist,
        genre: embedded.genre,
        releaseYear: embedded.releaseYear,
        duration: probe.duration || embedded.duration,
      })

    const duplicateChecksum = await import("../services/storage").then(
      ({ checksumFile }) => checksumFile(outputPath)
    )
    const [duplicate] = await db
      .select({ id: mediaFiles.id, trackId: mediaFiles.trackId })
      .from(mediaFiles)
      .where(eq(mediaFiles.checksum, duplicateChecksum))
      .limit(1)
    if (duplicate) {
      await rm(outputPath, { force: true })
      const completed = await updateJobStatus(
        job.id,
        "completed",
        "duplicate reused",
        workerId
      )
      if (!completed) return
      if (job.playlistId)
        await linkToPlaylist(job.playlistId, duplicate.trackId)
      return
    }

    const destination = job.destinationRootId
      ? await db
          .select()
          .from(storageRoots)
          .where(eq(storageRoots.id, job.destinationRootId))
          .limit(1)
      : []
    const root = destination[0] ?? (await getDefaultStorageRoot())
    const output = await createOutputPath(
      root.path,
      job.outputTemplate,
      {
        artist,
        title,
        album: embedded.album ?? undefined,
        year: embedded.releaseYear,
      },
      job.outputFormat
    )
    await reportProgress(job.id, workerId, {
      stage: "organizing",
      progress: 88,
    })
    await atomicMove(outputPath, output.filePath)
    const attached = await attachMediaFile(
      trackId,
      root.id,
      root.path,
      output.filePath,
      output.relativePath,
      output.fileName
    )
    if (payload.sourceUrl && job.sourceId)
      await db
        .update(trackSources)
        .set({
          acquisitionStatus: "available",
          availability: "local",
          lastCheckedAt: new Date(),
        })
        .where(eq(trackSources.id, job.sourceId))
    if (job.playlistId) await linkToPlaylist(job.playlistId, attached.trackId)
    await reportProgress(job.id, workerId, {
      stage: "verified",
      progress: 100,
      downloadedBytes: (await stat(output.filePath)).size,
    })
    const completed = await updateJobStatus(
      job.id,
      "completed",
      "Completed and verified",
      workerId
    )
    if (!completed)
      throw new ApiError(
        "JOB_LEASE_LOST",
        "The worker no longer owns this job.",
        409
      )
  } catch (error) {
    await rm(sourcePath, { force: true }).catch(() => undefined)
    await rm(outputPath, { force: true }).catch(() => undefined)
    const latest = await db
      .select({ status: downloadJobs.status, workerId: downloadJobs.workerId })
      .from(downloadJobs)
      .where(eq(downloadJobs.id, job.id))
      .limit(1)
    if (
      signal.aborted ||
      latest[0]?.status === "paused" ||
      latest[0]?.status === "cancelled" ||
      latest[0]?.status !== "active" ||
      latest[0]?.workerId !== workerId
    )
      return
    const failure =
      error instanceof ApiError
        ? error
        : new ApiError("DOWNLOAD_FAILED", "The media job failed.", 500)
    const retryCount = job.retryCount + 1
    if (retryCount <= job.maximumRetries) {
      const retryAt = new Date(
        Date.now() + Math.min(60_000, 1000 * 2 ** retryCount)
      )
      const rows = await db
        .update(downloadJobs)
        .set({
          status: "queued",
          stage: "retry scheduled",
          progress: 0,
          downloadedBytes: 0,
          totalBytes: null,
          speed: null,
          eta: null,
          retryCount,
          nextRetryAt: retryAt,
          workerId: null,
          leaseExpiresAt: null,
          errorCode: failure.code,
          errorMessage: failure.message,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(downloadJobs.id, job.id),
            eq(downloadJobs.status, "active"),
            eq(downloadJobs.workerId, workerId)
          )
        )
        .returning({ id: downloadJobs.id })
      if (!rows.length) return
      await appendJobEvent(job.id, "retry", `Retry ${retryCount} scheduled.`, {
        code: failure.code,
        retryAt: retryAt.toISOString(),
      })
    } else {
      const rows = await db
        .update(downloadJobs)
        .set({
          status: "failed",
          stage: "failed",
          retryCount,
          completedAt: new Date(),
          errorCode: failure.code,
          errorMessage: failure.message,
          workerId: null,
          leaseExpiresAt: null,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(downloadJobs.id, job.id),
            eq(downloadJobs.status, "active"),
            eq(downloadJobs.workerId, workerId)
          )
        )
        .returning({ id: downloadJobs.id })
      if (!rows.length) return
      await appendJobEvent(job.id, "failed", failure.message, {
        code: failure.code,
      })
    }
  } finally {
    if (temporaryInputToCleanup)
      await rm(temporaryInputToCleanup, { force: true }).catch(() => undefined)
    await rm(sourcePath, { force: true }).catch(() => undefined)
    await rm(outputPath, { force: true }).catch(() => undefined)
    await db
      .update(downloadJobs)
      .set({ workerId: null, leaseExpiresAt: null })
      .where(
        and(eq(downloadJobs.id, job.id), eq(downloadJobs.workerId, workerId))
      )
  }
}

async function downloadDirect(
  sourceUrl: string,
  filePath: string,
  signal: AbortSignal,
  jobId: string,
  workerId: string
) {
  const url = await validatePublicUrl(sourceUrl)
  const response = await fetchPublic(url, {
    method: "GET",
    signal,
    headers: { "user-agent": "WaveVault/1.0 (local authorized media manager)" },
  })
  if (!response.ok || !response.body)
    throw new ApiError(
      "SOURCE_UNAVAILABLE",
      `The source returned HTTP ${response.status}.`,
      502
    )
  const type =
    response.headers.get("content-type")?.split(";")[0].toLowerCase() ?? ""
  if (
    type &&
    !type.startsWith("audio/") &&
    !type.startsWith("video/") &&
    type !== "application/octet-stream"
  )
    throw new ApiError(
      "INVALID_MEDIA",
      "The URL did not return an audio file or supported media container.",
      415
    )
  const total = Number(response.headers.get("content-length")) || undefined
  if (total && total > maxSourceBytes)
    throw new ApiError(
      "FILE_TOO_LARGE",
      "The source file exceeds the 2 GB limit.",
      413
    )
  await reportProgress(jobId, workerId, {
    stage: "downloading",
    progress: 5,
    totalBytes: total,
  })
  let bytes = 0
  let lastUpdate = Date.now()
  let lastBytes = 0
  let progressUpdate = Promise.resolve()
  const source = Readable.fromWeb(
    response.body as import("node:stream/web").ReadableStream
  )
  source.on("data", (chunk: Buffer) => {
    bytes += chunk.length
    if (bytes > maxSourceBytes)
      source.destroy(
        new ApiError(
          "FILE_TOO_LARGE",
          "The source file exceeds the 2 GB limit.",
          413
        )
      )
    if (Date.now() - lastUpdate > 500) {
      const now = Date.now()
      const speed = ((bytes - lastBytes) * 1000) / (now - lastUpdate)
      lastUpdate = now
      lastBytes = bytes
      const values = {
        stage: "downloading",
        progress: total ? Math.min(60, 5 + (bytes / total) * 55) : 0,
        downloadedBytes: bytes,
        totalBytes: total,
        speed,
        eta: total && speed > 0 ? Math.ceil((total - bytes) / speed) : undefined,
      }
      progressUpdate = progressUpdate.then(() =>
        reportProgress(jobId, workerId, values)
      )
      void progressUpdate.catch((error: unknown) => {
        source.destroy(
          error instanceof Error
            ? error
            : new ApiError(
                "JOB_LEASE_LOST",
                "The worker no longer owns this job.",
                409
              )
        )
      })
    }
  })
  await pipeline(source, createWriteStream(filePath), { signal })
  await progressUpdate
}

async function reportProgress(
  jobId: string,
  workerId: string,
  values: Parameters<typeof updateJobProgress>[1]
) {
  const updated = await updateJobProgress(jobId, values, workerId)
  if (!updated)
    throw new ApiError(
      "JOB_LEASE_LOST",
      "The worker no longer owns this job.",
      409
    )
}

async function downloadWithYtDlp(
  sourceUrl: string,
  basePath: string,
  signal: AbortSignal
) {
  const url = await validatePublicUrl(sourceUrl)
  const allowedDomains = await getSetting(
    "acquisitionDomains",
    readConfig().ytdlpAllowedDomains
  )
  const allowlisted = allowedDomains.some(
    (domain) =>
      url.hostname === domain.toLowerCase() ||
      url.hostname.endsWith(`.${domain.toLowerCase()}`)
  )
  if (!allowlisted)
    throw new ApiError(
      "DOWNLOAD_NOT_PERMITTED",
      "This source is not enabled for yt-dlp. Add its domain to YTDLP_ALLOWED_DOMAINS only if acquisition is permitted.",
      403
    )
  const outputTemplate = `${basePath}.%(ext)s`
  const args = [
    "--no-config",
    "--no-playlist",
    "--no-progress",
    "--no-warnings",
    "--socket-timeout",
    "20",
    "--retries",
    "2",
    "--max-filesize",
    "2G",
    "-f",
    "bestaudio/best",
    "-o",
    outputTemplate,
    "--",
    url.toString(),
  ]
  await runProcess(getMediaExecutables().ytdlp, args, {
    timeoutMs: 45 * 60_000,
    signal,
  })
  const directory = path.dirname(basePath)
  const prefix = `${path.basename(basePath)}.`
  const generated = (await readdir(directory)).find(
    (name) => name.startsWith(prefix) && !name.endsWith(".partial")
  )
  if (!generated)
    throw new ApiError(
      "DOWNLOAD_FAILED",
      "yt-dlp completed without producing an output file.",
      422
    )
  await rename(path.join(directory, generated), basePath)
}

async function linkToPlaylist(playlistId: string, trackId: string) {
  const { db } = getDatabase()
  const [{ maxPosition = -1 } = {}] = await db
    .select({
      maxPosition: (await import("drizzle-orm"))
        .sql<number>`coalesce(max(position), -1)`,
    })
    .from((await import("../database/schema")).playlistTracks)
    .where(
      eq(
        (await import("../database/schema")).playlistTracks.playlistId,
        playlistId
      )
    )
  await db
    .insert((await import("../database/schema")).playlistTracks)
    .values({
      id: createId(),
      playlistId,
      trackId,
      position: maxPosition + 1,
      addedAt: new Date(),
    })
}
