import { apiRoute, apiSuccess, readJson } from "@/server/api"
import {
  createAcquisitionJob,
  acquisitionSchema,
} from "@/server/services/acquisition"
import { listJobs } from "@/server/services/jobs"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function GET(request: Request) {
  return apiRoute(request, false, async () => {
    const url = new URL(request.url)
    const status = url.searchParams.get("status") ?? "all"
    const limit = Number(url.searchParams.get("limit") ?? 100)
    const offset = Number(url.searchParams.get("offset") ?? 0)
    return apiSuccess(await listJobs(status, limit, offset), 200, {
      limit,
      offset,
    })
  })
}

export async function POST(request: Request) {
  return apiRoute(request, true, async () => {
    const input = await readJson(request, acquisitionSchema)
    return apiSuccess(await createAcquisitionJob(input), 202)
  })
}
