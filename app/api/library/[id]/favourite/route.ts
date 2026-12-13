import { apiRoute, apiSuccess } from "@/server/api"
import { setFavourite } from "@/server/services/library"
export const runtime = "nodejs"
export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  return apiRoute(request, true, async () => {
    const { id } = await context.params
    return apiSuccess({ isFavourite: await setFavourite(id) })
  })
}
