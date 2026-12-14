import "server-only"

import path from "node:path"
import { z } from "zod"

const environmentSchema = z.object({
  APP_NAME: z.string().default("WaveVault"),
  APP_HOST: z.string().default("127.0.0.1").refine((host) => host === "127.0.0.1", "WaveVault must bind to 127.0.0.1."),
  APP_PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  DATABASE_PATH: z.string().default("./data/wavevault.sqlite"),
  MUSIC_DIRECTORY: z.string().default("./data/music"),
  TEMP_DIRECTORY: z.string().default("./data/temp"),
  ARTWORK_DIRECTORY: z.string().default("./data/artwork"),
  LOG_DIRECTORY: z.string().default("./data/logs"),
  MAX_CONCURRENT_DOWNLOADS: z.coerce.number().int().min(1).max(8).default(3),
  MAX_CONCURRENT_CONVERSIONS: z.coerce.number().int().min(1).max(4).default(1),
  MAX_RETRIES: z.coerce.number().int().min(0).max(10).default(3),
  DEFAULT_AUDIO_FORMAT: z.enum(["mp3", "m4a", "aac", "wav", "flac", "opus"]).default("mp3"),
  DEFAULT_AUDIO_BITRATE: z.coerce.number().int().min(64).max(320).default(320),
  FFMPEG_PATH: z.string().optional().default(""),
  FFPROBE_PATH: z.string().optional().default(""),
  YTDLP_PATH: z.string().optional().default(""),
  YTDLP_ALLOWED_DOMAINS: z.string().optional().default(""),
  YOUTUBE_API_KEY: z.string().optional().default(""),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info"),
})

export type AppConfig = ReturnType<typeof readConfig>

export function readConfig() {
  const parsed = environmentSchema.safeParse(process.env)
  if (!parsed.success) {
    throw new Error(`Invalid WaveVault configuration: ${parsed.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`).join("; ")}`)
  }

  const resolvePath = (value: string) =>
    path.resolve(/* turbopackIgnore: true */ process.cwd(), value)
  const config = parsed.data
  const resolved = {
    ...config,
    databasePath: resolvePath(config.DATABASE_PATH),
    musicDirectory: resolvePath(config.MUSIC_DIRECTORY),
    tempDirectory: resolvePath(config.TEMP_DIRECTORY),
    artworkDirectory: resolvePath(config.ARTWORK_DIRECTORY),
    logDirectory: resolvePath(config.LOG_DIRECTORY),
    ytdlpAllowedDomains: config.YTDLP_ALLOWED_DOMAINS.split(",").map((domain) => domain.trim().toLowerCase()).filter(Boolean),
  }

  const publicRoot = path.resolve(process.cwd(), "public") + path.sep
  for (const location of [resolved.databasePath, resolved.musicDirectory, resolved.tempDirectory, resolved.artworkDirectory, resolved.logDirectory]) {
    if (location === path.resolve(process.cwd(), "public") || location.startsWith(publicRoot)) {
      throw new Error("WaveVault runtime paths must not be inside the public directory.")
    }
  }

  return resolved
}
