import { apiRoute, apiSuccess } from "@/server/api"
import { getDatabase } from "@/server/database"
export const runtime = "nodejs"
export const dynamic = "force-dynamic"
export async function GET(request: Request) {
  return apiRoute(request, false, async () => {
    getDatabase().native.prepare("SELECT 1").get()
    return apiSuccess({
      status: "ok",
      application: "WaveVault",
      uptimeSeconds: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
    })
  })
}
