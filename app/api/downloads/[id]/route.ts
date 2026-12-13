import { eq } from "drizzle-orm"
import { apiError, apiRoute, apiSuccess } from "@/server/api"
import { getDatabase } from "@/server/database"
import { downloadJobs } from "@/server/database/schema"
import { getJob } from "@/server/services/jobs"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

type Context = { params: Promise<{ id: string }> }

export async function GET(request: Request, context: Context) {
  return apiRoute(request, false, async () => {
    const { id } = await context.params
    const job = await getJob(id)
    return job
      ? apiSuccess(job)
      : apiError("FILE_NOT_FOUND", "Job was not found.", 404)
  })
}

export async function DELETE(request: Request, context: Context) {
  return apiRoute(request, true, async () => {
    const { id } = await context.params
    const job = await getJob(id)
    if (!job) return apiError("FILE_NOT_FOUND", "Job was not found.", 404)
    if (["queued", "active", "paused"].includes(job.status))
      return apiError(
        "JOB_ACTIVE",
        "Cancel the job before removing it from history.",
        409
      )
    await getDatabase().db.delete(downloadJobs).where(eq(downloadJobs.id, id))
    return apiSuccess({ removed: true })
  })
}
