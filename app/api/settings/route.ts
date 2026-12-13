import { apiRoute, apiSuccess, readJson } from "@/server/api"
import { getSettings, updateSettings } from "@/server/services/settings"
export const runtime = "nodejs"
export const dynamic = "force-dynamic"
export async function GET(request: Request) {
  return apiRoute(request, false, async () => apiSuccess(await getSettings()))
}
export async function PATCH(request: Request) {
  return apiRoute(request, true, async () =>
    apiSuccess(await updateSettings(await request.json()))
  )
}
