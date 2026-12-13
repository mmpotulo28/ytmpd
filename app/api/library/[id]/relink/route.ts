import path from "node:path"
import { stat } from "node:fs/promises"
import { z } from "zod"
import { eq } from "drizzle-orm"
import { ApiError, apiRoute, apiSuccess, readJson } from "@/server/api"
import { getDatabase } from "@/server/database"
import { mediaFiles, storageRoots } from "@/server/database/schema"
import { ensureInsideRoot } from "@/server/security/paths"
import { probeMedia } from "@/server/media/ffprobe"
import { checksumFile } from "@/server/services/storage"
const schema = z.object({
  mediaFileId: z.string().uuid(),
  relativePath: z.string().min(1).max(1000),
})
export const runtime = "nodejs"
export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  return apiRoute(request, true, async () => {
    const { id } = await context.params
    const { mediaFileId, relativePath } = await readJson(request, schema)
    const { db } = getDatabase()
    const [row] = await db
      .select({ media: mediaFiles, root: storageRoots })
      .from(mediaFiles)
      .innerJoin(storageRoots, eq(mediaFiles.storageRootId, storageRoots.id))
      .where(eq(mediaFiles.id, mediaFileId))
      .limit(1)
    if (!row || row.media.trackId !== id)
      throw new ApiError("FILE_NOT_FOUND", "Media record was not found.", 404)
    const fullPath = await ensureInsideRoot(row.root.path, relativePath)
    const probe = await probeMedia(fullPath)
    const file = await stat(fullPath)
    if (!file.isFile())
      throw new ApiError("INVALID_MEDIA", "Selected path is not a file.", 422)
    await db
      .update(mediaFiles)
      .set({
        relativePath: path.relative(row.root.path, fullPath),
        fileName: path.basename(fullPath),
        fileSize: file.size,
        checksum: await checksumFile(fullPath),
        codec: probe.codec,
        isMissing: false,
        updatedAt: new Date(),
      })
      .where(eq(mediaFiles.id, mediaFileId))
    return apiSuccess({ relinked: true })
  })
}
