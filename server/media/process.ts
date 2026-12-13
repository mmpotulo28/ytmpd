import "server-only"

import { spawn } from "node:child_process"
import path from "node:path"
import { ApiError } from "../api"
import { readConfig } from "../config"

export type ProcessResult = { stdout: string; stderr: string }

export function runProcess(
  command: string,
  args: string[],
  options: { timeoutMs?: number; signal?: AbortSignal; cwd?: string } = {}
): Promise<ProcessResult> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      shell: false,
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"],
      cwd: options.cwd,
      signal: options.signal,
    })
    let stdout = ""
    let stderr = ""
    child.stdout.setEncoding("utf8").on("data", (chunk: string) => {
      stdout = (stdout + chunk).slice(-1_000_000)
    })
    child.stderr.setEncoding("utf8").on("data", (chunk: string) => {
      stderr = (stderr + chunk).slice(-1_000_000)
    })
    const timer = setTimeout(
      () => child.kill(),
      options.timeoutMs ?? 30 * 60_000
    )
    child.once("error", (error) => {
      clearTimeout(timer)
      if ((error as NodeJS.ErrnoException).code === "ENOENT")
        reject(
          new ApiError(
            "DEPENDENCY_MISSING",
            `${command} was not found. Install it or set its path in settings.`,
            424
          )
        )
      else reject(error)
    })
    child.once("close", (code) => {
      clearTimeout(timer)
      if (options.signal?.aborted)
        return reject(
          options.signal.reason ?? new DOMException("Cancelled", "AbortError")
        )
      if (code !== 0)
        return reject(
          new ApiError(
            "PROCESS_FAILED",
            `${path.basename(command)} could not process this media file.`,
            422
          )
        )
      resolve({ stdout, stderr })
    })
  })
}

export function getMediaExecutables() {
  const config = readConfig()
  return {
    ffmpeg: config.FFMPEG_PATH || "ffmpeg",
    ffprobe: config.FFPROBE_PATH || "ffprobe",
    ytdlp: config.YTDLP_PATH || "yt-dlp",
  }
}
