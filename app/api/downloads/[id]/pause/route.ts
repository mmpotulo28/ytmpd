import { apiError, apiRoute, apiSuccess } from "@/server/api"
import { pauseJob } from "@/server/queue/runner"
export const runtime = "nodejs"
export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  return apiRoute(request, true, async () => {
    const { id } = await context.params
    return (await pauseJob(id))
      ? apiSuccess({ id, status: "paused" })
      : apiError("INVALID_JOB_STATE", "This job cannot be paused.", 409)
  })
}
