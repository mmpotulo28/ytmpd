import "server-only"

import { eq } from "drizzle-orm"
import { mkdir, realpath } from "node:fs/promises"
import path from "node:path"
import { z } from "zod"
import { getDatabase } from "../database"
import { settings, storageRoots } from "../database/schema"
import { createId } from "../database"
import { ApiError } from "../api"

const allowedFormats = ["mp3", "m4a", "aac", "wav", "flac", "opus"] as const
const settingsSchema = z.object({
  theme: z.enum(["dark", "light", "system"]).optional(),
  defaultAudioFormat: z.enum(allowedFormats).optional(),
  defaultAudioBitrate: z.number().int().min(64).max(320).optional(),
  maxConcurrentDownloads: z.number().int().min(1).max(8).optional(),
  maxConcurrentConversions: z.number().int().min(1).max(4).optional(),
  maxRetries: z.number().int().min(0).max(10).optional(),
  musicDirectory: z.string().min(1).optional(),
  outputTemplate: z.string().min(1).max(180).optional(),
  duplicatePolicy: z.enum(["preserve", "skip", "keep-both"]).optional(),
  acquisitionDomains: z
    .array(
      z
        .string()
        .trim()
        .toLowerCase()
        .max(253)
        .regex(/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*$/)
    )
    .optional(),
})

export async function getSettings() {
  const { db } = getDatabase()
  const rows = await db.select().from(settings)
  return Object.fromEntries(
    rows.map(({ key, value }) => [key, safeParse(value)])
  )
}

export async function updateSettings(input: unknown) {
  const parsed = settingsSchema.safeParse(input)
  if (!parsed.success)
    throw new ApiError(
      "INVALID_SETTINGS",
      "One or more settings are invalid.",
      400
    )
  const { db } = getDatabase()
  const now = new Date()
  const values = { ...parsed.data }
  if (values.musicDirectory) {
    const resolved = path.resolve(values.musicDirectory)
    const publicPath = path.resolve(process.cwd(), "public")
    if (resolved === publicPath || resolved.startsWith(publicPath + path.sep))
      throw new ApiError(
        "UNSAFE_PATH",
        "The music directory cannot be inside public assets.",
        400
      )
    await mkdir(resolved, { recursive: true })
    const canonical = await realpath(resolved)
    const [existingRoot] = await db
      .select()
      .from(storageRoots)
      .where(eq(storageRoots.path, canonical))
      .limit(1)
    await db
      .update(storageRoots)
      .set({ isDefault: false })
      .where(eq(storageRoots.isDefault, true))
    if (existingRoot)
      await db
        .update(storageRoots)
        .set({ isDefault: true })
        .where(eq(storageRoots.id, existingRoot.id))
    else
      await db.insert(storageRoots).values({
        id: createId(),
        name: "Music Library",
        path: canonical,
        type: "music",
        isDefault: true,
        createdAt: now,
      })
    values.musicDirectory = canonical
  }
  for (const [key, value] of Object.entries(values))
    await db
      .insert(settings)
      .values({ key, value: JSON.stringify(value), updatedAt: now })
      .onConflictDoUpdate({
        target: settings.key,
        set: { value: JSON.stringify(value), updatedAt: now },
      })
  const { refreshQueueConcurrency } = await import("../queue/runner")
  refreshQueueConcurrency()
  return getSettings()
}

export async function getSetting<T>(key: string, fallback: T): Promise<T> {
  const { db } = getDatabase()
  const [row] = await db
    .select()
    .from(settings)
    .where(eq(settings.key, key))
    .limit(1)
  return row ? (safeParse(row.value) as T) : fallback
}

function safeParse(value: string) {
  try {
    return JSON.parse(value) as unknown
  } catch {
    return value
  }
}
