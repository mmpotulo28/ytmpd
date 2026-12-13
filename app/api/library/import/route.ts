import { createWriteStream } from "node:fs"
import { randomUUID } from "node:crypto"
import { pipeline } from "node:stream/promises"
import { Readable, Transform } from "node:stream"
import { mkdir, rm } from "node:fs/promises"
import path from "node:path"
import { eq } from "drizzle-orm"
import { apiError, apiRoute, apiSuccess } from "@/server/api"
import { getDatabase } from "@/server/database"
import { mediaFiles } from "@/server/database/schema"
import { readAudioMetadata } from "@/server/media/metadata"
import { probeMedia } from "@/server/media/ffprobe"
import { getSetting } from "@/server/services/settings"
import {
  atomicMove,
  checksumFile,
  createOutputPath,
  getDefaultStorageRoot,
} from "@/server/services/storage"
import { importMediaFile } from "@/server/services/library"
import { sanitizeFilename } from "@/server/security/paths"
import { readConfig } from "@/server/config"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"
const maxBytes = 1024 * 1024 * 1024
const supported = new Set([
  "mp3",
  "m4a",
  "aac",
  "wav",
  "flac",
  "ogg",
  "oga",
  "opus",
])

export async function POST(request: Request) {
  return apiRoute(request, true, async () => {
    if (!request.body)
      return apiError("INVALID_MEDIA", "No file content was provided.", 400)
    const url = new URL(request.url)
    const nameHeader = request.headers.get("x-file-name")
    const nameParam = url.searchParams.get("filename")
    let filename = nameHeader ?? nameParam ?? ""
    try {
      filename = decodeURIComponent(filename)
    } catch {
      return apiError("INVALID_FILENAME", "The file name is invalid.", 400)
    }
    filename = path.basename(sanitizeFilename(filename))
    const extension = filename.split(".").pop()?.toLowerCase() ?? ""
    if (!supported.has(extension))
      return apiError(
        "UNSUPPORTED_FORMAT",
        "Choose an MP3, M4A, AAC, WAV, FLAC, OGG, or Opus file.",
        415
      )
    const length = Number(request.headers.get("content-length")) || 0
    if (length > maxBytes)
      return apiError(
        "FILE_TOO_LARGE",
        "The upload exceeds the 1 GB limit.",
        413
      )

    const tempRoot = readConfig().tempDirectory
    await mkdir(tempRoot, { recursive: true })
    const temporary = path.join(
      tempRoot,
      `import-${randomUUID()}.upload`
    )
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
        createWriteStream(temporary, { flags: "wx" }),
        { signal: request.signal }
      )
      await probeMedia(temporary)
      const checksum = await checksumFile(temporary)
      const { db } = getDatabase()
      const [existing] = await db
        .select({ id: mediaFiles.id, trackId: mediaFiles.trackId })
        .from(mediaFiles)
        .where(eq(mediaFiles.checksum, checksum))
        .limit(1)
      if (existing) {
        await rm(temporary, { force: true })
        return apiSuccess({ trackId: existing.trackId, duplicate: true })
      }
      const metadata = await readAudioMetadata(temporary).catch(() => ({}))
      const root = await getDefaultStorageRoot()
      const template = await getSetting("outputTemplate", "{artist} - {title}")
      const output = await createOutputPath(
        root.path,
        template,
        {
          artist: metadata.artist,
          title: metadata.title ?? filename.replace(/\.[^.]+$/, ""),
          album: metadata.album,
          year: metadata.releaseYear,
        },
        extension
      )
      await atomicMove(temporary, output.filePath)
      const result = await importMediaFile(
        output.filePath,
        root.id,
        root.path,
        output.relativePath,
        output.fileName
      )
      return apiSuccess(result, 201)
    } catch (error) {
      await rm(temporary, { force: true }).catch(() => undefined)
      if (error instanceof Error && error.message === "FILE_TOO_LARGE")
        return apiError(
          "FILE_TOO_LARGE",
          "The upload exceeds the 1 GB limit.",
          413
        )
      throw error
    }
  })
}
