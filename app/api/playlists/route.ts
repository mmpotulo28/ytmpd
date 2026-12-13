import { z } from "zod"
import { apiRoute, apiSuccess, readJson } from "@/server/api"
import { createPlaylist, listPlaylists } from "@/server/services/playlists"
export const runtime = "nodejs"
export const dynamic = "force-dynamic"
const schema = z.object({
  name: z.string().trim().min(1).max(200),
  description: z.string().max(2000).optional(),
  sourceType: z.string().max(40).optional(),
  sourceUrl: z.string().url().optional(),
})
export async function GET(request: Request) {
  return apiRoute(request, false, async () =>
    apiSuccess(
      await listPlaylists(
        new URL(request.url).searchParams.get("q") ?? undefined
      )
    )
  )
}
export async function POST(request: Request) {
  return apiRoute(request, true, async () =>
    apiSuccess(await createPlaylist(await readJson(request, schema)), 201)
  )
}
