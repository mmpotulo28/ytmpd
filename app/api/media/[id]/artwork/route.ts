import { createReadStream } from "node:fs"
import { stat } from "node:fs/promises"
import { Readable } from "node:stream"
import { eq } from "drizzle-orm"
import { apiError, apiRoute } from "@/server/api"
import { getDatabase } from "@/server/database"
import { artwork, tracks } from "@/server/database/schema"
import { readConfig } from "@/server/config"
import { ensureInsideRoot } from "@/server/security/paths"
export const runtime = "nodejs"
export const dynamic = "force-dynamic"
export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  return apiRoute(request, false, async () => {
    const { id } = await context.params
    const { db } = getDatabase()
    let artworkId = id
    const [direct] = await db
      .select()
      .from(artwork)
      .where(eq(artwork.id, id))
      .limit(1)
    if (!direct) {
      const [track] = await db
        .select({ artworkId: tracks.artworkId })
        .from(tracks)
        .where(eq(tracks.id, id))
        .limit(1)
      if (!track?.artworkId)
        return apiError("FILE_NOT_FOUND", "Artwork is not available.", 404)
      artworkId = track.artworkId
    }
    const [record] = await db
      .select()
      .from(artwork)
      .where(eq(artwork.id, artworkId))
      .limit(1)
    if (!record)
      return apiError("FILE_NOT_FOUND", "Artwork is not available.", 404)
    const filePath = await ensureInsideRoot(
      readConfig().artworkDirectory,
      record.relativePath
    )
    const info = await stat(filePath).catch(() => null)
    if (!info)
      return apiError("FILE_NOT_FOUND", "Artwork is missing from storage.", 404)
    return new Response(
      Readable.toWeb(createReadStream(filePath)) as ReadableStream,
      {
        headers: {
          "content-type": record.mimeType,
          "content-length": String(info.size),
          "cache-control": "private, max-age=86400",
        },
      }
    )
  })
}
