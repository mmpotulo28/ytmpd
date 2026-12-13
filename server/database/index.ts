import "server-only"

import Database from "better-sqlite3"
import { drizzle, type BetterSQLite3Database } from "drizzle-orm/better-sqlite3"
import { migrate } from "drizzle-orm/better-sqlite3/migrator"
import { mkdir } from "node:fs/promises"
import path from "node:path"
import { randomUUID } from "node:crypto"
import * as schema from "./schema"
import { readConfig } from "../config"

type WaveVaultDatabase = {
  native: Database.Database
  db: BetterSQLite3Database<typeof schema>
}

declare global {
  // eslint-disable-next-line no-var
  var __wavevaultDatabase: WaveVaultDatabase | undefined
  // eslint-disable-next-line no-var
  var __wavevaultDatabasePromise: Promise<WaveVaultDatabase> | undefined
}

export async function initializeDatabase(): Promise<WaveVaultDatabase> {
  if (globalThis.__wavevaultDatabase) return globalThis.__wavevaultDatabase
  if (globalThis.__wavevaultDatabasePromise)
    return globalThis.__wavevaultDatabasePromise

  const initialization = createDatabase()
  globalThis.__wavevaultDatabasePromise = initialization
  try {
    return await initialization
  } catch (error) {
    globalThis.__wavevaultDatabasePromise = undefined
    throw error
  }
}

async function createDatabase(): Promise<WaveVaultDatabase> {
  const config = readConfig()
  await Promise.all([
    mkdir(path.dirname(config.databasePath), { recursive: true }),
    mkdir(config.musicDirectory, { recursive: true }),
    mkdir(config.tempDirectory, { recursive: true }),
    mkdir(config.artworkDirectory, { recursive: true }),
    mkdir(config.logDirectory, { recursive: true }),
  ])

  const native = new Database(config.databasePath)
  native.pragma("journal_mode = WAL")
  native.pragma("foreign_keys = ON")
  native.pragma("busy_timeout = 5000")
  const db = drizzle(native, { schema })
  migrate(db, {
    migrationsFolder: path.join(
      process.cwd(),
      "server",
      "database",
      "migrations"
    ),
  })

  const now = new Date()
  const rootId = "default-music-root"
  native
    .prepare(
      `INSERT OR IGNORE INTO storage_roots (id, name, path, type, is_default, created_at) VALUES (?, ?, ?, ?, 1, ?)`
    )
    .run(rootId, "Music Library", config.musicDirectory, "music", now.getTime())
  const defaults: Record<string, unknown> = {
    theme: "dark",
    defaultAudioFormat: config.DEFAULT_AUDIO_FORMAT,
    defaultAudioBitrate: config.DEFAULT_AUDIO_BITRATE,
    maxConcurrentDownloads: config.MAX_CONCURRENT_DOWNLOADS,
    maxConcurrentConversions: config.MAX_CONCURRENT_CONVERSIONS,
    maxRetries: config.MAX_RETRIES,
    musicDirectory: config.musicDirectory,
    tempDirectory: config.tempDirectory,
    outputTemplate: "{artist} - {title}",
    duplicatePolicy: "preserve",
    acquisitionDomains: config.ytdlpAllowedDomains,
  }
  const setting = native.prepare(
    "INSERT OR IGNORE INTO settings (key, value, updated_at) VALUES (?, ?, ?)"
  )
  for (const [key, value] of Object.entries(defaults))
    setting.run(key, JSON.stringify(value), now.getTime())

  const value = { native, db }
  globalThis.__wavevaultDatabase = value
  return value
}

export function getDatabase(): WaveVaultDatabase {
  if (!globalThis.__wavevaultDatabase)
    throw new Error("WaveVault database has not been initialized.")
  return globalThis.__wavevaultDatabase
}

export function createId() {
  return randomUUID()
}
