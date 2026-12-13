import { statfs } from "node:fs/promises"
import { apiRoute, apiSuccess } from "@/server/api"
import { getDefaultStorageRoot } from "@/server/services/storage"
import { getLibraryStats } from "@/server/services/library"
export const runtime = "nodejs"
export const dynamic = "force-dynamic"
export async function GET(request: Request) {
  return apiRoute(request, false, async () => {
    const root = await getDefaultStorageRoot()
    const [filesystem, stats] = await Promise.all([
      statfs(root.path),
      getLibraryStats(),
    ])
    return apiSuccess({
      usedBytes: stats.storageBytes,
      freeBytes: filesystem.bavail * filesystem.bsize,
      totalBytes: filesystem.blocks * filesystem.bsize,
      rootName: root.name,
    })
  })
}
