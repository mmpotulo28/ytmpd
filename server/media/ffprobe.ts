import "server-only"

import { runProcess, getMediaExecutables } from "./process"
import { ApiError } from "../api"

export type ProbedMedia = {
  duration: number
  format: string
  codec?: string
  bitrate?: number
  sampleRate?: number
  channels?: number
}

export async function probeMedia(filePath: string): Promise<ProbedMedia> {
  const { stdout } = await runProcess(
    getMediaExecutables().ffprobe,
    [
      "-v",
      "error",
      "-show_entries",
      "format=duration,bit_rate,format_name:stream=codec_name,sample_rate,channels,codec_type",
      "-of",
      "json",
      filePath,
    ],
    { timeoutMs: 30_000 }
  )
  try {
    const data = JSON.parse(stdout) as {
      format?: { duration?: string; bit_rate?: string; format_name?: string }
      streams?: Array<{
        codec_type?: string
        codec_name?: string
        sample_rate?: string
        channels?: number
      }>
    }
    const audio = data.streams?.find((stream) => stream.codec_type === "audio")
    if (!audio) throw new Error("No audio stream")
    return {
      duration: Number(data.format?.duration ?? 0),
      format: data.format?.format_name ?? "unknown",
      codec: audio.codec_name,
      bitrate: Number(data.format?.bit_rate ?? 0) || undefined,
      sampleRate: Number(audio.sample_rate ?? 0) || undefined,
      channels: audio.channels,
    }
  } catch {
    throw new ApiError(
      "INVALID_MEDIA",
      "The selected file does not contain readable audio.",
      422
    )
  }
}
