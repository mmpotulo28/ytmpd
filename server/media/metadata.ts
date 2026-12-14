import "server-only"

import { parseFile } from "music-metadata"

export type AudioMetadata = {
  title?: string
  artist?: string
  album?: string
  albumArtist?: string
  genre?: string
  releaseYear?: number
  trackNumber?: number
  duration?: number
  bitrate?: number
  sampleRate?: number
  codec?: string
  artworkData?: Buffer
  artworkMimeType?: string
}

export async function readAudioMetadata(
  filePath: string
): Promise<AudioMetadata> {
  const metadata = await parseFile(filePath, {
    duration: true,
    skipCovers: false,
  })
  const picture = metadata.common.picture?.[0]
  return {
    title: metadata.common.title?.trim() || undefined,
    artist: metadata.common.artist?.trim() || undefined,
    album: metadata.common.album?.trim() || undefined,
    albumArtist: metadata.common.albumArtist?.trim() || undefined,
    genre: metadata.common.genres?.[0],
    releaseYear: metadata.common.year,
    trackNumber: metadata.common.trackNumber,
    duration: metadata.format.duration,
    bitrate: metadata.format.bitrate
      ? Math.round(metadata.format.bitrate / 1000)
      : undefined,
    sampleRate: metadata.format.sampleRate,
    codec: metadata.format.codec,
    artworkData:
      picture?.data && picture.data.length <= 8 * 1024 * 1024
        ? Buffer.from(picture.data)
        : undefined,
    artworkMimeType: picture?.format,
  }
}

export async function readAudioMetadataOrEmpty(
  filePath: string
): Promise<AudioMetadata> {
  try {
    return await readAudioMetadata(filePath)
  } catch {
    return {}
  }
}
