import { apiRoute, apiSuccess } from "@/server/api"
import { getLibrary } from "@/server/services/library"
export const runtime = "nodejs"
export const dynamic = "force-dynamic"
export async function GET(request: Request) {
  return apiRoute(request, false, async () => {
    const params = new URL(request.url).searchParams
    const query = params.get("q") ?? undefined
    const favourite = params.get("filter") === "favourites"
    const limit = Number(params.get("limit") ?? 100)
    const offset = Number(params.get("offset") ?? 0)
    return apiSuccess(await getLibrary({ query, favourite, limit, offset, sort: params.get("sort") ?? "title", direction: params.get("direction") ?? "asc" }))
  })
}
