import { z } from "zod"
import { ApiError, apiRoute, apiSuccess, readJson } from "@/server/api"
import { youtubeProvider } from "@/server/providers/youtube"
import { createPlaylistFromAnalysis } from "@/server/services/playlists"
export const runtime = "nodejs"
const schema = z.object({
  url: z.string().url(),
  name: z.string().trim().min(1).max(200).optional(),
})
export async function POST(request: Request) {
  return apiRoute(request, true, async () => {
    const { url, name } = await readJson(request, schema)
    if (!youtubeProvider.canHandle(url))
      throw new ApiError(
        "UNSUPPORTED_PROVIDER",
        "Only supported playlist URLs can be imported.",
        422
      )
    const result = await youtubeProvider.analyze(url)
    if (result.kind !== "playlist")
      throw new ApiError("INVALID_PLAYLIST", "The URL did not contain a playlist.", 422)
    const playlist = await createPlaylistFromAnalysis(
      name ?? result.playlist.title,
      url,
      result.playlist.tracks
    )
    if (!playlist)
      throw new ApiError("INVALID_PLAYLIST", "Playlist import failed.", 500)
    const partial = Boolean(result.playlist.nextPageToken)
    return apiSuccess(
      {
        id: playlist.id,
        name: playlist.name,
        trackCount: playlist.tracks.length,
        partial,
      },
      201,
      { partial }
    )
  })
}
