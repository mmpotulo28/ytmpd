import { apiRoute, apiSuccess } from "@/server/api"
import { syncYouTubePlaylist } from "@/server/services/playlists"
export const runtime = "nodejs"
export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  return apiRoute(request, true, async () => {
    const { id } = await context.params
    return apiSuccess(await syncYouTubePlaylist(id))
  })
}
