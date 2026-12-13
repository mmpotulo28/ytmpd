import { z } from "zod"
import { apiRoute, readJson } from "@/server/api"
import { exportPlaylist } from "@/server/services/playlists"
export const runtime = "nodejs"
const schema = z.object({ format: z.enum(["csv", "m3u"]) })
export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  return apiRoute(request, true, async () => {
    const { id } = await context.params
    const { format } = await readJson(request, schema)
    const content = await exportPlaylist(id, format)
    return new Response(content, {
      headers: {
        "content-type":
          format === "csv"
            ? "text/csv; charset=utf-8"
            : "audio/x-mpegurl; charset=utf-8",
        "content-disposition": `attachment; filename="wavevault-playlist.${format}"`,
      },
    })
  })
}
