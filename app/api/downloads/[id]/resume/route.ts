import { apiError, apiRoute, apiSuccess } from "@/server/api"
import { resumeJob } from "@/server/queue/runner"
export const runtime = "nodejs"
export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  return apiRoute(request, true, async () => {
    const { id } = await context.params
    return (await resumeJob(id))
      ? apiSuccess({ id, status: "queued" })
      : apiError("INVALID_JOB_STATE", "This job is not paused.", 409)
  })
}
