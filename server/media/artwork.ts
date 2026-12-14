import "server-only"

import { createHash, randomUUID } from "node:crypto"
import { mkdir, writeFile } from "node:fs/promises"
import path from "node:path"
import { Readable } from "node:stream"
import { eq } from "drizzle-orm"
import { ApiError } from "../api"
import { readConfig } from "../config"
import { getDatabase } from "../database"
import { artwork } from "../database/schema"
import { fetchPublic, validatePublicUrl } from "../security/network"

const mimeExtensions: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/avif": "avif",
}

export async function storeArtwork(data: Buffer, mimeType: string) {
  const extension = mimeExtensions[mimeType]
  if (!extension || data.length > 8 * 1024 * 1024)
    throw new ApiError(
      "INVALID_ARTWORK",
      "Artwork must be a supported image smaller than 8 MB.",
      415
    )
  const checksum = createHash("sha256").update(data).digest("hex")
  const { db } = getDatabase()
  const [existing] = await db
    .select()
    .from(artwork)
    .where(eq(artwork.checksum, checksum))
    .limit(1)
  if (existing) return existing.id
  const config = readConfig()
  await mkdir(config.artworkDirectory, { recursive: true })
  const id = randomUUID()
  const relativePath = `${checksum}.${extension}`
  await writeFile(
    path.join(
      /* turbopackIgnore: true */ config.artworkDirectory,
      relativePath
    ),
    data,
    { flag: "wx" }
  ).catch((error) => {
    if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error
  })
  await db
    .insert(artwork)
    .values({ id, relativePath, checksum, mimeType, createdAt: new Date() })
  return id
}

export async function storeArtworkFromUrl(source: string) {
  const url = await validatePublicUrl(source)
  const response = await fetchPublic(url, {
    headers: { accept: "image/jpeg,image/png,image/webp,image/avif" },
  })
  if (!response.ok || !response.body)
    throw new ApiError(
      "ARTWORK_UNAVAILABLE",
      "Artwork could not be retrieved.",
      502
    )
  const mimeType =
    response.headers.get("content-type")?.split(";")[0].toLowerCase() ?? ""
  if (!mimeExtensions[mimeType])
    throw new ApiError(
      "INVALID_ARTWORK",
      "The artwork source returned an unsupported image format.",
      415
    )
  const chunks: Buffer[] = []
  let size = 0
  const body = Readable.fromWeb(
    response.body as import("node:stream/web").ReadableStream
  )
  for await (const chunk of body) {
    const buffer = Buffer.from(chunk)
    size += buffer.length
    if (size > 8 * 1024 * 1024)
      throw new ApiError(
        "INVALID_ARTWORK",
        "Artwork exceeds the 8 MB limit.",
        413
      )
    chunks.push(buffer)
  }
  return storeArtwork(Buffer.concat(chunks), mimeType)
}
