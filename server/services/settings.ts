import "server-only"

import { eq } from "drizzle-orm"
import { z } from "zod"
import { getDatabase } from "../database"
import { settings } from "../database/schema"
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
  acquisitionDomains: z.array(z.string().min(1)).optional(),
})

export async function getSettings() {
  const { db } = getDatabase()
  const rows = await db.select().from(settings)
  return Object.fromEntries(rows.map(({ key, value }) => [key, safeParse(value)]))
}

export async function updateSettings(input: unknown) {
  const parsed = settingsSchema.safeParse(input)
  if (!parsed.success) throw new ApiError("INVALID_SETTINGS", "One or more settings are invalid.", 400)
  const { db } = getDatabase()
  const now = new Date()
  await db.transaction(async (tx) => {
    for (const [key, value] of Object.entries(parsed.data)) await tx.insert(settings).values({ key, value: JSON.stringify(value), updatedAt: now }).onConflictDoUpdate({ target: settings.key, set: { value: JSON.stringify(value), updatedAt: now } })
  })
  return getSettings()
}

export async function getSetting<T>(key: string, fallback: T): Promise<T> {
  const { db } = getDatabase()
  const [row] = await db.select().from(settings).where(eq(settings.key, key)).limit(1)
  return row ? safeParse(row.value) as T : fallback
}

function safeParse(value: string) {
  try { return JSON.parse(value) as unknown } catch { return value }
}

