import { apiRoute, apiSuccess } from "@/server/api"
import { removePlaylistItem } from "@/server/services/playlists"
export const runtime = "nodejs"
export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string; itemId: string }> }
) {
  return apiRoute(request, true, async () => {
    const { id, itemId } = await context.params
    await removePlaylistItem(id, itemId)
    return apiSuccess({ removed: true })
  })
}
