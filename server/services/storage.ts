import "server-only"

import { createHash } from "node:crypto"
import { createReadStream } from "node:fs"
import { mkdir, rename, stat, unlink } from "node:fs/promises"
import path from "node:path"
import { eq } from "drizzle-orm"
import { getDatabase } from "../database"
import { storageRoots } from "../database/schema"
import { readConfig } from "../config"
import {
  ensureInsideRoot,
  renderFileTemplate,
  sanitizeFilename,
} from "../security/paths"

export async function getDefaultStorageRoot() {
  const { db } = getDatabase()
  const [root] = await db
    .select()
    .from(storageRoots)
    .where(eq(storageRoots.isDefault, true))
    .limit(1)
  if (!root) throw new Error("No default storage root is configured.")
  return root
}

export function getAppDirectories() {
  const config = readConfig()
  return {
    music: config.musicDirectory,
    temp: config.tempDirectory,
    artwork: config.artworkDirectory,
    logs: config.logDirectory,
  }
}

export async function createOutputPath(
  root: string,
  template: string,
  metadata: {
    artist?: string
    title?: string
    album?: string
    year?: number
    trackNumber?: number
  },
  extension: string
) {
  const directory = path.join(
    root,
    sanitizeFilename(metadata.artist ?? "Unknown Artist"),
    sanitizeFilename(metadata.album ?? "Singles")
  )
  await mkdir(directory, { recursive: true })
  const base = renderFileTemplate(template, metadata)
  const candidate = `${base}.${extension}`
  const safe = await ensureInsideRoot(
    root,
    path.relative(root, path.join(directory, candidate)),
    true
  )
  let filePath = safe
  let suffix = 2
  while (await fileExists(filePath)) {
    filePath = await ensureInsideRoot(
      root,
      path.relative(
        root,
        path.join(directory, `${base} (${suffix++}).${extension}`)
      ),
      true
    )
  }
  return {
    filePath,
    relativePath: path.relative(root, filePath),
    fileName: path.basename(filePath),
  }
}

export async function fileExists(filePath: string) {
  try {
    await stat(filePath)
    return true
  } catch {
    return false
  }
}

export async function checksumFile(filePath: string) {
  const hash = createHash("sha256")
  for await (const chunk of createReadStream(filePath)) hash.update(chunk)
  return hash.digest("hex")
}

export async function atomicMove(source: string, destination: string) {
  await mkdir(path.dirname(destination), { recursive: true })
  try {
    await rename(source, destination)
  } catch (error) {
    // Cross-volume moves cannot be atomic; copy into a destination-side temp file first.
    if ((error as NodeJS.ErrnoException).code !== "EXDEV") throw error
    const staged = `${destination}.partial-${process.pid}`
    const { copyFile } = await import("node:fs/promises")
    await copyFile(source, staged)
    await rename(staged, destination)
    await unlink(source)
  }
}
