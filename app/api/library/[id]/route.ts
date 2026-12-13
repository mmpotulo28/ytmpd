import { z } from "zod"
import { apiError, apiRoute, apiSuccess, readJson } from "@/server/api"
import {
  deleteTrackRecord,
  getTrack,
  updateTrack,
} from "@/server/services/library"
export const runtime = "nodejs"
export const dynamic = "force-dynamic"
const schema = z.object({
  title: z.string().trim().min(1).max(300).optional(),
  artist: z.string().trim().max(300).optional(),
  album: z.string().trim().max(300).optional(),
  albumArtist: z.string().trim().max(300).optional(),
  genre: z.string().trim().max(100).optional(),
  releaseYear: z.number().int().min(1800).max(3000).optional(),
  bpm: z.number().min(1).max(400).optional(),
  musicalKey: z.string().max(20).optional(),
})
export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  return apiRoute(request, false, async () => {
    const { id } = await context.params
    const track = await getTrack(id)
    return track
      ? apiSuccess(track)
      : apiError("FILE_NOT_FOUND", "Track was not found.", 404)
  })
}
export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  return apiRoute(request, true, async () => {
    const { id } = await context.params
    return apiSuccess(await updateTrack(id, await readJson(request, schema)))
  })
}
export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  return apiRoute(request, true, async () => {
    const { id } = await context.params
    await deleteTrackRecord(id)
    return apiSuccess({ removed: true, mediaPreserved: true })
  })
}
