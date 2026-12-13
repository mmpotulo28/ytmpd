import { apiRoute, apiSuccess } from "@/server/api"
import { pauseAllJobs } from "@/server/queue/runner"
export const runtime = "nodejs"
export async function POST(request: Request) {
  return apiRoute(request, true, async () => {
    await pauseAllJobs()
    return apiSuccess({ status: "paused" })
  })
}
