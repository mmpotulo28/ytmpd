import { apiRoute, apiSuccess } from "@/server/api"
import { getLibrary } from "@/server/services/library"
import { z } from "zod"
import { apiError, readJson } from "@/server/api"
import { createTrack } from "@/server/services/library"
import { getDatabase, createId } from "@/server/database"
import { trackSources } from "@/server/database/schema"
import { storeArtworkFromUrl } from "@/server/media/artwork"
import { addPlaylistTracks } from "@/server/services/playlists"
export const runtime = "nodejs"
export const dynamic = "force-dynamic"
export async function GET(request: Request) {
  return apiRoute(request, false, async () => {
    const params = new URL(request.url).searchParams
    const query = params.get("q") ?? undefined
    const favourite = params.get("filter") === "favourites"
    const limit = Number(params.get("limit") ?? 100)
    const offset = Number(params.get("offset") ?? 0)
    return apiSuccess(
      await getLibrary({
        query,
        favourite,
        limit,
        offset,
        sort: params.get("sort") ?? "title",
        direction: params.get("direction") ?? "asc",
      })
    )
  })
}

const metadataSchema = z.object({
  provider: z.string().min(1).max(40),
  providerTrackId: z.string().max(200).optional(),
  sourceUrl: z.string().url(),
  title: z.string().trim().min(1).max(300),
  artist: z.string().trim().max(300),
  album: z.string().max(300).optional(),
  duration: z.number().nonnegative().optional(),
  artworkUrl: z.string().url().optional(),
  playlistId: z.string().uuid().optional(),
})
export async function POST(request: Request) {
  return apiRoute(request, true, async () => {
    const input = await readJson(request, metadataSchema)
    const { db } = getDatabase()
    if (input.providerTrackId) {
      const [existing] = await db
        .select()
        .from(trackSources)
        .where(
          (await import("drizzle-orm")).and(
            (await import("drizzle-orm")).eq(
              trackSources.provider,
              input.provider
            ),
            (await import("drizzle-orm")).eq(
              trackSources.providerTrackId,
              input.providerTrackId
            )
          )
        )
        .limit(1)
      if (existing)
        return apiSuccess({ trackId: existing.trackId, existing: true })
    }
    const artworkId = input.artworkUrl
      ? await storeArtworkFromUrl(input.artworkUrl).catch(() => undefined)
      : undefined
    const trackId = await createTrack({
      title: input.title,
      artist: input.artist,
      album: input.album,
      duration: input.duration,
      artworkId,
    })
    await db
      .insert(trackSources)
      .values({
        id: createId(),
        trackId,
        provider: input.provider,
        providerTrackId: input.providerTrackId ?? null,
        sourceUrl: input.sourceUrl,
        sourceMetadata: JSON.stringify(input),
        availability: "metadata",
        acquisitionStatus: "metadata_only",
        createdAt: new Date(),
        lastCheckedAt: new Date(),
      })
    if (input.playlistId) await addPlaylistTracks(input.playlistId, [trackId])
    return apiSuccess({ trackId, existing: false }, 201)
  })
}
