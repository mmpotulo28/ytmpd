import { apiRoute, apiSuccess } from "@/server/api"
import { retryFailedJobs } from "@/server/queue/runner"
export const runtime = "nodejs"
export async function POST(request: Request) {
  return apiRoute(request, true, async () => {
    await retryFailedJobs()
    return apiSuccess({ status: "queued" }, 202)
  })
}
