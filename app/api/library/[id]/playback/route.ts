import { z } from "zod"
import { apiRoute, apiSuccess, readJson } from "@/server/api"
import { recordPlayback } from "@/server/services/library"
const schema = z.object({
  playedDuration: z
    .number()
    .min(0)
    .max(24 * 60 * 60),
})
export const runtime = "nodejs"
export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  return apiRoute(request, true, async () => {
    const { id } = await context.params
    const { playedDuration } = await readJson(request, schema)
    await recordPlayback(id, playedDuration)
    return apiSuccess({ recorded: true })
  })
}
