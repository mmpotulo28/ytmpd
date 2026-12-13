import { apiError, apiRoute, apiSuccess } from "@/server/api"
import { retryJob } from "@/server/queue/runner"
export const runtime = "nodejs"
export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  return apiRoute(request, true, async () => {
    const { id } = await context.params
    return (await retryJob(id))
      ? apiSuccess({ id, status: "queued" }, 202)
      : apiError(
          "INVALID_JOB_STATE",
          "Only failed or cancelled jobs can be retried.",
          409
        )
  })
}
