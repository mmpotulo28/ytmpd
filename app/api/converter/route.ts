import { createWriteStream } from "node:fs"
import { mkdir, rm } from "node:fs/promises"
import path from "node:path"
import { randomUUID } from "node:crypto"
import { Readable, Transform } from "node:stream"
import { pipeline } from "node:stream/promises"
import { eq } from "drizzle-orm"
import { z } from "zod"
import { apiError, apiRoute, apiSuccess, readJson } from "@/server/api"
import { readConfig } from "@/server/config"
import { getDatabase } from "@/server/database"
import { mediaFiles, storageRoots } from "@/server/database/schema"
import { probeMedia } from "@/server/media/ffprobe"
import { enqueueJob } from "@/server/services/jobs"
import { getSetting } from "@/server/services/settings"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"
const formatSchema = z.enum(["mp3", "m4a", "aac", "wav", "flac", "opus"])
const bodySchema = z.object({
  mediaFileId: z.string().uuid(),
  outputFormat: formatSchema,
  outputQuality: z.number().int().min(64).max(320).optional(),
})
const allowedExtensions = new Set([
  "mp3",
  "mp4",
  "m4a",
  "aac",
  "wav",
  "flac",
  "ogg",
  "oga",
  "opus",
  "webm",
])
const maxBytes = 1024 * 1024 * 1024

export async function POST(request: Request) {
  return apiRoute(request, true, async () => {
    if (request.headers.get("content-type")?.includes("application/json")) {
      const input = await readJson(request, bodySchema)
      const { db } = getDatabase()
      const [source] = await db
        .select({ media: mediaFiles, root: storageRoots })
        .from(mediaFiles)
        .innerJoin(storageRoots, eq(mediaFiles.storageRootId, storageRoots.id))
        .where(eq(mediaFiles.id, input.mediaFileId))
        .limit(1)
      if (!source)
        return apiError(
          "FILE_NOT_FOUND",
          "The source audio file was not found.",
          404
        )
      const id = await enqueueJob({
        operation: "convert",
        trackId: source.media.trackId,
        destinationRootId: source.root.id,
        outputFormat: input.outputFormat,
        outputQuality:
          input.outputQuality ?? readConfig().DEFAULT_AUDIO_BITRATE,
        outputTemplate: await getSetting(
          "outputTemplate",
          "{artist} - {title}"
        ),
        payload: {
          mediaFileId: input.mediaFileId,
          title: source.media.fileName.replace(/\.[^.]+$/, ""),
        },
      })
      return apiSuccess({ id, status: "queued" }, 202)
    }

    if (!request.body)
      return apiError("INVALID_MEDIA", "Choose a file to convert.", 400)
    const filename = path.basename(request.headers.get("x-file-name") ?? "")
    const extension = path.extname(filename).slice(1).toLowerCase()
    const outputFormat = formatSchema.safeParse(
      request.headers.get("x-output-format")
    )
    const quality = z.coerce
      .number()
      .int()
      .min(64)
      .max(320)
      .safeParse(
        request.headers.get("x-output-quality") ??
          readConfig().DEFAULT_AUDIO_BITRATE
      )
    if (!filename || !allowedExtensions.has(extension))
      return apiError(
        "UNSUPPORTED_FORMAT",
        "Choose an MP3, MP4, M4A, AAC, WAV, FLAC, OGG, Opus, or WebM file.",
        415
      )
    if (!outputFormat.success || !quality.success)
      return apiError(
        "INVALID_FORMAT",
        "Choose a supported output format and quality.",
        400
      )
    if ((Number(request.headers.get("content-length")) || 0) > maxBytes)
      return apiError(
        "FILE_TOO_LARGE",
        "The input exceeds the 1 GB limit.",
        413
      )

    const temp = readConfig().tempDirectory
    await mkdir(temp, { recursive: true })
    const relativePath = `convert-${randomUUID()}.${extension}`
    const filePath = path.join(temp, relativePath)
    let bytes = 0
    const limit = new Transform({
      transform(chunk: Buffer, _encoding, callback) {
        bytes += chunk.length
        callback(bytes > maxBytes ? new Error("FILE_TOO_LARGE") : null, chunk)
      },
    })
    try {
      await pipeline(
        Readable.fromWeb(
          request.body as import("node:stream/web").ReadableStream
        ),
        limit,
        createWriteStream(filePath, { flags: "wx" }),
        { signal: request.signal }
      )
      await probeMedia(filePath)
      const id = await enqueueJob({
        operation: "convert",
        outputFormat: outputFormat.data,
        outputQuality: quality.data,
        outputTemplate: await getSetting(
          "outputTemplate",
          "{artist} - {title}"
        ),
        payload: {
          tempSourcePath: relativePath,
          title: filename.replace(/\.[^.]+$/, ""),
        },
      })
      return apiSuccess({ id, status: "queued" }, 202)
    } catch (error) {
      await rm(filePath, { force: true }).catch(() => undefined)
      if (error instanceof Error && error.message === "FILE_TOO_LARGE")
        return apiError(
          "FILE_TOO_LARGE",
          "The input exceeds the 1 GB limit.",
          413
        )
      throw error
    }
  })
}
