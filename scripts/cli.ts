import { mkdir, stat, writeFile, unlink } from "node:fs/promises"
import { createRequire } from "node:module"
import path from "node:path"
import { initializeDatabase } from "../server/database"
import { readConfig } from "../server/config"
import { runProcess, getMediaExecutables } from "../server/media/process"

const command = process.argv[2] ?? "help"
const require = createRequire(import.meta.url)
const { loadEnvConfig } = require("@next/env") as typeof import("@next/env")
loadEnvConfig(process.cwd())

async function ensureDirectory(location: string) {
  await mkdir(location, { recursive: true })
  const probe = path.join(location, `.wavevault-write-check-${process.pid}`)
  await writeFile(probe, "ok", { flag: "wx" })
  await unlink(probe)
}

async function checkTool(
  name: string,
  executable: string,
  args: string[] = ["-version"]
) {
  try {
    const result = await runProcess(executable, args, { timeoutMs: 5000 })
    return { name, available: true, version: (result.stdout || result.stderr).split(/\r?\n/)[0] }
  } catch (error) {
    return { name, available: false, message: error instanceof Error ? error.message : "Not available" }
  }
}

async function setup() {
  const major = Number(process.versions.node.split(".")[0])
  if (major < 22) throw new Error(`Node.js 22 or newer is required. Found ${process.version}.`)
  const config = readConfig()
  for (const location of [path.dirname(config.databasePath), config.musicDirectory, config.tempDirectory, config.artworkDirectory, config.logDirectory]) await ensureDirectory(location)
  await initializeDatabase()
  const executables = getMediaExecutables()
  const [ffmpeg, ffprobe] = await Promise.all([checkTool("FFmpeg", executables.ffmpeg), checkTool("FFprobe", executables.ffprobe)])
  const database = await stat(config.databasePath)
  console.log("WaveVault setup complete")
  console.log(`Node.js: ${process.version}`)
  console.log(`Database: initialized (${database.size} bytes)`)
  console.log(`Music folder: ${config.musicDirectory}`)
  console.log(`FFmpeg: ${ffmpeg.available ? ffmpeg.version : "not detected (converter unavailable)"}`)
  console.log(`FFprobe: ${ffprobe.available ? ffprobe.version : "not detected (media verification unavailable)"}`)
  console.log("Optional metadata API keys: YouTube Data API key is not required for local library or converter features.")
}

async function doctor() {
  const config = readConfig()
  const database = await initializeDatabase()
  const executables = getMediaExecutables()
  const [ffmpeg, ffprobe, ytdlp] = await Promise.all([
    checkTool("FFmpeg", executables.ffmpeg),
    checkTool("FFprobe", executables.ffprobe),
    checkTool("yt-dlp", executables.ytdlp, ["--version"]),
  ])
  const sqliteVersion = database.native
    .prepare("select sqlite_version() as version")
    .get() as { version: string }
  const rows = [
    ["Node.js", process.version, Number(process.versions.node.split(".")[0]) >= 22],
    ["SQLite", sqliteVersion.version, true],
    ["FFmpeg", ffmpeg.version ?? "Not installed", ffmpeg.available],
    ["FFprobe", ffprobe.version ?? "Not installed", ffprobe.available],
    ["yt-dlp", ytdlp.version ?? "Optional · not installed", ytdlp.available],
    ["YouTube metadata", config.YOUTUBE_API_KEY ? "API key configured" : "API key not configured", Boolean(config.YOUTUBE_API_KEY)],
  ] as Array<[string, string, boolean]>
  for (const [name, detail, available] of rows) console.log(`${available ? "[ok]" : "[--]"} ${name}: ${detail}`)
  if (!ffmpeg.available || !ffprobe.available) process.exitCode = 1
}

async function backup() {
  const config = readConfig()
  const { native } = await initializeDatabase()
  native.pragma("wal_checkpoint(FULL)")
  const destination = path.resolve(process.cwd(), "data", "backups")
  await mkdir(destination, { recursive: true })
  const timestamp = new Date().toISOString().replace(/[:.]/g, "-")
  const backupPath = path.join(destination, `wavevault-${timestamp}.sqlite`)
  await native.backup(backupPath)
  console.log(`Database backup written to ${backupPath}`)
  console.log(`Media stays in its configured library folder: ${config.musicDirectory}`)
}

if (command === "setup") await setup()
else if (command === "doctor") await doctor()
else if (command === "backup") await backup()
else console.log("Usage: pnpm setup | pnpm doctor | pnpm backup")
