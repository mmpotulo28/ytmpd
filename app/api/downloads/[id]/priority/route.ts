import { z } from "zod"
import { apiError, apiRoute, apiSuccess, readJson } from "@/server/api"
import { setJobPriority } from "@/server/queue/runner"
export const runtime = "nodejs"
const schema = z.object({ priority: z.number().int().min(-10).max(10) })
export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  return apiRoute(request, true, async () => {
    const { id } = await context.params
    const { priority } = await readJson(request, schema)
    return (await setJobPriority(id, priority))
      ? apiSuccess({ id, priority })
      : apiError(
          "INVALID_JOB_STATE",
          "Only queued jobs can change priority.",
          409
        )
  })
}
