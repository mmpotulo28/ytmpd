import { apiError, apiRoute, apiSuccess } from "@/server/api"
import { getJob } from "@/server/services/jobs"
export const runtime = "nodejs"
export const dynamic = "force-dynamic"
export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  return apiRoute(request, false, async () => {
    const { id } = await context.params
    const job = await getJob(id)
    return job
      ? apiSuccess(job)
      : apiError("FILE_NOT_FOUND", "Conversion job was not found.", 404)
  })
}
