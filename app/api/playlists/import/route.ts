import { z } from "zod"
import { apiRoute, apiSuccess, readJson } from "@/server/api"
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
      throw new Error("Only supported playlist URLs can be imported.")
    const result = await youtubeProvider.analyze(url)
    if (result.kind !== "playlist")
      throw new Error("The URL did not contain a playlist.")
    return apiSuccess(
      await createPlaylistFromAnalysis(
        name ?? result.playlist.title,
        url,
        result.playlist.tracks
      ),
      201,
      { partial: Boolean(result.playlist.nextPageToken) }
    )
  })
}
