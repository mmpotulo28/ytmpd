import { createReadStream } from "node:fs"
import { stat } from "node:fs/promises"
import { Readable } from "node:stream"
import { eq } from "drizzle-orm"
import { apiError, apiRoute } from "@/server/api"
import { getDatabase } from "@/server/database"
import { mediaFiles, storageRoots } from "@/server/database/schema"
import { ensureInsideRoot } from "@/server/security/paths"
import { getMediaMimeType } from "@/server/services/media"
export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  return apiRoute(request, false, async () => {
    const { id } = await context.params
    const { db } = getDatabase()
    const [record] = await db
      .select({ media: mediaFiles, root: storageRoots })
      .from(mediaFiles)
      .innerJoin(storageRoots, eq(mediaFiles.storageRootId, storageRoots.id))
      .where(eq(mediaFiles.id, id))
      .limit(1)
    if (!record)
      return apiError("FILE_NOT_FOUND", "Audio file was not found.", 404)
    let filePath: string
    try {
      filePath = await ensureInsideRoot(
        record.root.path,
        record.media.relativePath
      )
    } catch {
      return apiError(
        "FILE_NOT_FOUND",
        "Audio file path is no longer available.",
        404
      )
    }
    const info = await stat(filePath).catch(() => null)
    if (!info || !info.isFile()) {
      await db
        .update(mediaFiles)
        .set({ isMissing: true, updatedAt: new Date() })
        .where(eq(mediaFiles.id, id))
      return apiError(
        "FILE_NOT_FOUND",
        "Audio file is missing from storage.",
        404
      )
    }
    const baseHeaders = {
      "content-type": getMediaMimeType(record.media.fileName),
      "accept-ranges": "bytes",
      "cache-control": "private, no-store",
      "content-disposition": "inline",
    }
    const range = request.headers.get("range")
    if (!range)
      return new Response(
        Readable.toWeb(createReadStream(filePath)) as ReadableStream,
        {
          status: 200,
          headers: { ...baseHeaders, "content-length": String(info.size) },
        }
      )
    const match = range.match(/^bytes=(\d*)-(\d*)$/)
    if (!match || (!match[1] && !match[2]))
      return new Response(null, {
        status: 416,
        headers: { ...baseHeaders, "content-range": `bytes */${info.size}` },
      })
    const start = match[1]
      ? Number(match[1])
      : Math.max(0, info.size - Number(match[2]))
    let end = match[2] && match[1] ? Number(match[2]) : info.size - 1
    if (start >= info.size || start < 0 || end < start)
      return new Response(null, {
        status: 416,
        headers: { ...baseHeaders, "content-range": `bytes */${info.size}` },
      })
    end = Math.min(end, info.size - 1)
    const length = end - start + 1
    return new Response(
      Readable.toWeb(
        createReadStream(filePath, { start, end })
      ) as ReadableStream,
      {
        status: 206,
        headers: {
          ...baseHeaders,
          "content-length": String(length),
          "content-range": `bytes ${start}-${end}/${info.size}`,
        },
      }
    )
  })
}
