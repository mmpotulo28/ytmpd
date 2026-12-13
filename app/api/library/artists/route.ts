import { apiRoute, apiSuccess } from "@/server/api"
import { getArtistSummaries } from "@/server/services/library"
export const runtime = "nodejs"
export const dynamic = "force-dynamic"
export async function GET(request: Request) {
  return apiRoute(request, false, async () =>
    apiSuccess(await getArtistSummaries())
  )
}
