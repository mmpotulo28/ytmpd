import { apiError, apiRoute, apiSuccess } from "@/server/api"
import { cancelJob } from "@/server/queue/runner"
export const runtime = "nodejs"
export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  return apiRoute(request, true, async () => {
    const { id } = await context.params
    return (await cancelJob(id))
      ? apiSuccess({ id, status: "cancelled" })
      : apiError(
          "INVALID_JOB_STATE",
          "This conversion cannot be cancelled.",
          409
        )
  })
}
