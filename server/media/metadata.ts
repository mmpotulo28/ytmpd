import "server-only"

import { parseFile } from "music-metadata"

export async function readAudioMetadata(filePath: string) {
  const metadata = await parseFile(filePath, { duration: true, skipCovers: true })
  return {
    title: metadata.common.title?.trim() || undefined,
    artist: metadata.common.artist?.trim() || undefined,
    album: metadata.common.album?.trim() || undefined,
    albumArtist: metadata.common.albumartist?.trim() || undefined,
    genre: metadata.common.genre?.[0],
    releaseYear: metadata.common.year,
    trackNumber: metadata.common.track.no,
    duration: metadata.format.duration,
    bitrate: metadata.format.bitrate ? Math.round(metadata.format.bitrate / 1000) : undefined,
    sampleRate: metadata.format.sampleRate,
    codec: metadata.format.codec,
  }
}
