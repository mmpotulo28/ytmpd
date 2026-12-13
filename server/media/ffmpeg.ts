import "server-only"

import path from "node:path"
import { runProcess, getMediaExecutables } from "./process"

const encoders: Record<string, string[]> = {
  mp3: ["-c:a", "libmp3lame"],
  m4a: ["-c:a", "aac", "-movflags", "+faststart"],
  aac: ["-c:a", "aac", "-f", "adts"],
  wav: ["-c:a", "pcm_s16le"],
  flac: ["-c:a", "flac"],
  opus: ["-c:a", "libopus"],
}

export async function convertAudio(
  input: string,
  output: string,
  options: {
    format: keyof typeof encoders
    bitrate: number
    metadata?: Record<string, string | undefined>
    signal?: AbortSignal
  }
) {
  const executable = getMediaExecutables().ffmpeg
  const args = [
    "-nostdin",
    "-hide_banner",
    "-y",
    "-i",
    input,
    "-map",
    "0:a:0",
    "-vn",
    ...encoders[options.format],
  ]
  if (["mp3", "m4a", "aac", "opus"].includes(options.format))
    args.push("-b:a", `${options.bitrate}k`)
  for (const [key, value] of Object.entries(options.metadata ?? {}))
    if (value) args.push("-metadata", `${key}=${value.replace(/[\r\n]/g, " ")}`)
  args.push(output)
  await runProcess(executable, args, {
    timeoutMs: 60 * 60_000,
    signal: options.signal,
  })
  return path.extname(output).slice(1)
}
