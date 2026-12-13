import { apiRoute, apiSuccess } from "@/server/api"
import { runProcess, getMediaExecutables } from "@/server/media/process"
import { readConfig } from "@/server/config"
export const runtime = "nodejs"
export const dynamic = "force-dynamic"
async function check(name: string, executable: string, args: string[]) {
  try {
    const result = await runProcess(executable, args, { timeoutMs: 5000 })
    return {
      name,
      available: true,
      version: (result.stdout || result.stderr).split(/\r?\n/)[0].slice(0, 160),
    }
  } catch (error) {
    return {
      name,
      available: false,
      optional: name === "yt-dlp",
      message: error instanceof Error ? error.message : "Not available",
    }
  }
}
export async function GET(request: Request) {
  return apiRoute(request, false, async () => {
    const bins = getMediaExecutables()
    const config = readConfig()
    const [ffmpeg, ffprobe, ytDlp] = await Promise.all([
      check("FFmpeg", bins.ffmpeg, ["-version"]),
      check("FFprobe", bins.ffprobe, ["-version"]),
      check("yt-dlp", bins.ytdlp, ["--version"]),
    ])
    return apiSuccess({
      node: process.version,
      sqlite: "available",
      ffmpeg,
      ffprobe,
      ytDlp,
      youtubeMetadata: Boolean(config.YOUTUBE_API_KEY),
    })
  })
}
