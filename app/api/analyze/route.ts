import { z } from "zod"
import { apiError, apiRoute, apiSuccess, readJson } from "@/server/api"
import { youtubeProvider } from "@/server/providers/youtube"
import { fetchPublic, validatePublicUrl } from "@/server/security/network"
import { sanitizeFilename } from "@/server/security/paths"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const schema = z.object({ url: z.string().trim().min(1).max(2048) })

export async function POST(request: Request) {
  return apiRoute(request, true, async () => {
    const { url } = await readJson(request, schema)
    if (youtubeProvider.canHandle(url))
      return apiSuccess(await youtubeProvider.analyze(url))
    const validated = await validatePublicUrl(url)
    const response = await fetchPublic(validated, { method: "HEAD" }).catch(
      () => null
    )
    const type = response?.headers.get("content-type")?.split(";")[0] ?? ""
    if (
      type &&
      !type.startsWith("audio/") &&
      !type.startsWith("video/") &&
      type !== "application/octet-stream"
    ) {
      return apiError(
        "UNSUPPORTED_SOURCE",
        "This URL does not appear to point to a media file.",
        415,
        "Use a supported audio file URL, YouTube metadata URL, or local file."
      )
    }
    const filename = decodeURIComponent(
      validated.pathname.split("/").pop() || "Audio file"
    )
    const extension = filename.includes(".")
      ? filename.split(".").pop()!.toLowerCase()
      : "unknown"
    return apiSuccess({
      kind: "track",
      track: {
        provider: "direct-audio",
        sourceUrl: validated.toString(),
        title: sanitizeFilename(filename.replace(/\.[^.]+$/, "")),
        artist: "Unknown Artist",
        format: extension,
        size: Number(response?.headers.get("content-length")) || undefined,
        availability: "acquisition_requires_confirmation",
      },
      notice:
        "The URL is metadata only until you confirm that you have permission to acquire it.",
    })
  })
}
