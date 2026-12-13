import { z } from "zod"
import { apiError, apiRoute, apiSuccess, readJson } from "@/server/api"
import {
  acquisitionSchema,
  createAcquisitionJob,
} from "@/server/services/acquisition"

export const runtime = "nodejs"
const schema = z.object({ items: z.array(acquisitionSchema).min(1).max(500) })

export async function POST(request: Request) {
  return apiRoute(request, true, async () => {
    const { items } = await readJson(request, schema)
    const accepted: Array<{ id: string; trackId: string }> = []
    const rejected: Array<{ index: number; message: string }> = []
    for (const [index, item] of items.entries()) {
      try {
        accepted.push(await createAcquisitionJob(item))
      } catch (error) {
        rejected.push({
          index,
          message:
            error instanceof Error
              ? error.message
              : "The source could not be queued.",
        })
      }
    }
    if (!accepted.length)
      return apiError(
        "BATCH_REJECTED",
        "None of the selected tracks could be queued.",
        422
      )
    return apiSuccess({ accepted, rejected }, 202)
  })
}
