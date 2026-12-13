import { readdir, stat } from "node:fs/promises"
import path from "node:path"
import { eq, inArray } from "drizzle-orm"
import { apiRoute, apiSuccess } from "@/server/api"
import { getDatabase } from "@/server/database"
import { mediaFiles } from "@/server/database/schema"
import { importMediaFile } from "@/server/services/library"
import { getDefaultStorageRoot } from "@/server/services/storage"
import { ensureInsideRoot } from "@/server/security/paths"
export const runtime = "nodejs"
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
    const root = await getDefaultStorageRoot()
    const { db } = getDatabase()
    const known = new Set(
      (
        await db
          .select({ relativePath: mediaFiles.relativePath })
          .from(mediaFiles)
      ).map((row) => row.relativePath)
    )
    const discovered: string[] = []
    const stack = [root.path]
    while (stack.length && discovered.length < 10000) {
      const folder = stack.pop()!
      const entries = await readdir(folder, { withFileTypes: true }).catch(
        () => []
      )
      for (const entry of entries) {
        if (entry.name.startsWith(".") || entry.isSymbolicLink()) continue
        const full = path.join(folder, entry.name)
        if (entry.isDirectory()) stack.push(full)
        else if (
          entry.isFile() &&
          supported.has(path.extname(entry.name).slice(1).toLowerCase())
        )
          discovered.push(full)
      }
    }
    let imported = 0
    let duplicates = 0
    let failed = 0
    for (const filePath of discovered) {
      const relativePath = path.relative(root.path, filePath)
      if (known.has(relativePath)) continue
      try {
        await ensureInsideRoot(root.path, relativePath)
        const file = await stat(filePath)
        const result = await importMediaFile(
          filePath,
          root.id,
          root.path,
          relativePath,
          path.basename(filePath)
        )
        if (result.duplicate) duplicates++
        else imported++
        void file
      } catch {
        failed++
      }
    }
    for (const file of await db
      .select()
      .from(mediaFiles)
      .where(eq(mediaFiles.storageRootId, root.id))) {
      const exists = await stat(path.join(root.path, file.relativePath))
        .then(() => true)
        .catch(() => false)
      if (file.isMissing === !exists) continue
      await db
        .update(mediaFiles)
        .set({ isMissing: !exists, updatedAt: new Date() })
        .where(eq(mediaFiles.id, file.id))
    }
    return apiSuccess({
      scanned: discovered.length,
      imported,
      duplicates,
      failed,
    })
  })
}
