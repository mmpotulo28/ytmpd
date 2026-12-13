import { z } from "zod"
import { apiError, apiRoute, apiSuccess, readJson } from "@/server/api"
import { addPlaylistTracks, getPlaylist } from "@/server/services/playlists"
export const runtime = "nodejs"
const schema = z.object({
  trackIds: z.array(z.string().uuid()).min(1).max(2000),
})
export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  return apiRoute(request, false, async () => {
    const { id } = await context.params
    const playlist = await getPlaylist(id)
    return playlist
      ? apiSuccess(playlist.tracks)
      : apiError("FILE_NOT_FOUND", "Playlist was not found.", 404)
  })
}
export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  return apiRoute(request, true, async () => {
    const { id } = await context.params
    const body = await readJson(request, schema)
    return apiSuccess(await addPlaylistTracks(id, body.trackIds))
  })
}
