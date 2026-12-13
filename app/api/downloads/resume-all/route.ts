import { apiRoute, apiSuccess } from "@/server/api"
import { resumeAllJobs } from "@/server/queue/runner"
export const runtime = "nodejs"
export async function POST(request: Request) {
  return apiRoute(request, true, async () => {
    await resumeAllJobs()
    return apiSuccess({ status: "queued" })
  })
}
