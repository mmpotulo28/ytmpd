import "server-only"

import { z } from "zod"
import { ApiError } from "../api"
import { readConfig } from "../config"
import { createId, getDatabase } from "../database"
import { trackSources } from "../database/schema"
import { youtubeProvider } from "../providers/youtube"
import { validatePublicUrl } from "../security/network"
import { createTrack } from "./library"
import { enqueueJob } from "./jobs"
import { getSetting } from "./settings"

export const acquisitionSchema = z.object({
  sourceUrl: z.string().url().max(2048),
  provider: z.enum(["direct-audio", "yt-dlp"]).default("direct-audio"),
  rightsConfirmed: z.literal(true),
  trackId: z.string().uuid().optional(),
  playlistId: z.string().uuid().optional(),
  sourceId: z.string().uuid().optional(),
  title: z.string().trim().min(1).max(300).optional(),
  artist: z.string().trim().max(300).optional(),
  album: z.string().trim().max(300).optional(),
  outputFormat: z.enum(["mp3", "m4a", "aac", "wav", "flac", "opus"]).optional(),
  outputQuality: z.number().int().min(64).max(320).optional(),
})

export type AcquisitionInput = z.infer<typeof acquisitionSchema>

export async function createAcquisitionJob(input: AcquisitionInput) {
  const sourceUrl = await validatePublicUrl(input.sourceUrl)
  if (youtubeProvider.canHandle(input.sourceUrl))
    throw new ApiError(
      "DOWNLOAD_NOT_PERMITTED",
      "YouTube links are supported for metadata discovery only. Media acquisition from YouTube is not enabled.",
      403
    )
  if (input.provider === "yt-dlp") {
    const configuredDomains = await getSetting(
      "acquisitionDomains",
      readConfig().ytdlpAllowedDomains
    )
    const configured = configuredDomains.some(
      (domain) =>
        sourceUrl.hostname === domain.toLowerCase() ||
        sourceUrl.hostname.endsWith(`.${domain.toLowerCase()}`)
    )
    if (!configured)
      throw new ApiError(
        "DOWNLOAD_NOT_PERMITTED",
        "This source domain is not configured for yt-dlp acquisition.",
        403,
        "Set YTDLP_ALLOWED_DOMAINS only for sources whose acquisition terms permit it."
      )
  }
  let trackId = input.trackId
  if (!trackId)
    trackId = await createTrack({
      title: input.title ?? "Imported audio",
      artist: input.artist,
      album: input.album,
    })
  const sourceId = input.sourceId ?? createId()
  if (!input.sourceId)
    await getDatabase()
      .db.insert(trackSources)
      .values({
        id: sourceId,
        trackId,
        provider: input.provider,
        providerTrackId: null,
        sourceUrl: sourceUrl.toString(),
        sourceMetadata: JSON.stringify({
          title: input.title,
          artist: input.artist,
          album: input.album,
        }),
        availability: "acquisition_requires_confirmation",
        acquisitionStatus: "queued",
        createdAt: new Date(),
        lastCheckedAt: new Date(),
      })
  const id = await enqueueJob({
    trackId,
    playlistId: input.playlistId,
    sourceId,
    outputFormat:
      input.outputFormat ??
      (await getSetting(
        "defaultAudioFormat",
        readConfig().DEFAULT_AUDIO_FORMAT
      )),
    outputQuality:
      input.outputQuality ??
      (await getSetting(
        "defaultAudioBitrate",
        readConfig().DEFAULT_AUDIO_BITRATE
      )),
    maximumRetries: await getSetting("maxRetries", readConfig().MAX_RETRIES),
    outputTemplate: await getSetting("outputTemplate", "{artist} - {title}"),
    payload: {
      sourceUrl: sourceUrl.toString(),
      provider: input.provider,
      rightsConfirmed: input.rightsConfirmed,
      title: input.title,
      artist: input.artist,
    },
  })
  return { id, trackId, status: "queued" as const }
}
