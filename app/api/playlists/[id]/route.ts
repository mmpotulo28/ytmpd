import { z } from "zod"
import { apiError, apiRoute, apiSuccess, readJson } from "@/server/api"
import {
  deletePlaylist,
  getPlaylist,
  updatePlaylist,
} from "@/server/services/playlists"
export const runtime = "nodejs"
export const dynamic = "force-dynamic"
const schema = z.object({
  name: z.string().trim().min(1).max(200).optional(),
  description: z.string().max(2000).optional(),
  syncEnabled: z.boolean().optional(),
  syncInterval: z.enum(["manual", "6h", "12h", "daily", "weekly"]).optional(),
})
type Context = { params: Promise<{ id: string }> }
export async function GET(request: Request, context: Context) {
  return apiRoute(request, false, async () => {
    const { id } = await context.params
    const item = await getPlaylist(id)
    return item
      ? apiSuccess(item)
      : apiError("FILE_NOT_FOUND", "Playlist was not found.", 404)
  })
}
export async function PATCH(request: Request, context: Context) {
  return apiRoute(request, true, async () => {
    const { id } = await context.params
    const result = await updatePlaylist(id, await readJson(request, schema))
    return result
      ? apiSuccess(result)
      : apiError("FILE_NOT_FOUND", "Playlist was not found.", 404)
  })
}
export async function DELETE(request: Request, context: Context) {
  return apiRoute(request, true, async () => {
    const { id } = await context.params
    await deletePlaylist(id)
    return apiSuccess({ deleted: true })
  })
}
