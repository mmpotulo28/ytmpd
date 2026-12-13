import "server-only"

import { ApiError } from "../api"
import { readConfig } from "../config"
import type {
  AnalysisResult,
  MusicProvider,
  PlaylistMetadata,
  TrackMetadata,
} from "./types"

type YouTubeVideo = {
  id: string
  snippet?: {
    title: string
    channelTitle: string
    thumbnails?: Record<string, { url: string }>
    publishedAt?: string
  }
  contentDetails?: { duration?: string }
}
type YouTubePlaylist = {
  id: string
  snippet?: {
    title: string
    description?: string
    thumbnails?: Record<string, { url: string }>
  }
}
type YouTubePlaylistItem = {
  id: string
  snippet?: {
    title: string
    videoOwnerChannelTitle?: string
    thumbnails?: Record<string, { url: string }>
    resourceId?: { videoId?: string }
  }
}

function parseDuration(value?: string) {
  if (!value) return undefined
  const match = value.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/)
  if (!match) return undefined
  return (
    Number(match[1] ?? 0) * 3600 +
    Number(match[2] ?? 0) * 60 +
    Number(match[3] ?? 0)
  )
}

function getThumbnail(thumbnails?: Record<string, { url: string }>) {
  return (
    thumbnails?.maxres?.url ??
    thumbnails?.standard?.url ??
    thumbnails?.high?.url ??
    thumbnails?.medium?.url ??
    thumbnails?.default?.url
  )
}

async function youtubeRequest<T>(
  resource: string,
  params: Record<string, string>
) {
  const config = readConfig()
  if (!config.YOUTUBE_API_KEY) return null
  const url = new URL(`https://www.googleapis.com/youtube/v3/${resource}`)
  url.search = new URLSearchParams({
    ...params,
    key: config.YOUTUBE_API_KEY,
  }).toString()
  const response = await fetch(url, {
    signal: AbortSignal.timeout(20_000),
    cache: "no-store",
  })
  if (response.status === 403)
    throw new ApiError(
      "SOURCE_RATE_LIMITED",
      "YouTube metadata access was denied or its API quota was reached.",
      429
    )
  if (!response.ok)
    throw new ApiError(
      "METADATA_UNAVAILABLE",
      "YouTube metadata could not be retrieved.",
      502
    )
  return (await response.json()) as T
}

function youtubeIds(input: string) {
  let url: URL
  try {
    url = new URL(input)
  } catch {
    throw new ApiError("INVALID_URL", "Enter a valid URL.")
  }
  const host = url.hostname.toLowerCase().replace(/^www\./, "")
  if (!(
    [
      "youtube.com",
      "m.youtube.com",
      "music.youtube.com",
      "youtu.be",
      "youtube-nocookie.com",
    ].includes(host) || host.endsWith(".youtube.com")
  ))
    throw new ApiError(
      "UNSUPPORTED_PROVIDER",
      "This is not a supported YouTube URL."
    )
  const videoId =
    host === "youtu.be"
      ? url.pathname.split("/").filter(Boolean)[0]
      : (url.searchParams.get("v") ??
        url.pathname.match(/\/(?:shorts|embed|live)\/([^/?]+)/)?.[1])
  const playlistId =
    url.searchParams.get("list") ??
    (url.pathname.startsWith("/playlist") ? url.searchParams.get("list") : null)
  if (videoId && !/^[\w-]{11}$/.test(videoId))
    throw new ApiError("INVALID_URL", "The video identifier is invalid.")
  if (playlistId && !/^[\w-]{8,128}$/.test(playlistId))
    throw new ApiError("INVALID_URL", "The playlist identifier is invalid.")
  if (!videoId && !playlistId)
    throw new ApiError(
      "INVALID_URL",
      "The URL does not contain a video or playlist identifier."
    )
  return { videoId, playlistId }
}

function mapVideo(video: YouTubeVideo): TrackMetadata {
  const snippet = video.snippet
  return {
    provider: "youtube",
    providerTrackId: video.id,
    sourceUrl: `https://www.youtube.com/watch?v=${video.id}`,
    title: snippet?.title ?? "Unknown title",
    artist: snippet?.channelTitle ?? "Unknown artist",
    duration: parseDuration(video.contentDetails?.duration),
    artworkUrl: getThumbnail(snippet?.thumbnails),
    releaseDate: snippet?.publishedAt,
    availability: "metadata",
  }
}

export const youtubeProvider: MusicProvider = {
  id: "youtube",
  name: "YouTube / YouTube Music",
  canHandle(input) {
    try {
      youtubeIds(input)
      return true
    } catch {
      return false
    }
  },
  getCapabilities() {
    return {
      metadataDiscovery: true,
      playlistDiscovery: true,
      audioAcquisition: false,
      artworkRetrieval: true,
      resumeSupport: false,
      synchronization: true,
    }
  },
  async analyze(input): Promise<AnalysisResult> {
    const { videoId, playlistId } = youtubeIds(input)
    if (!readConfig().YOUTUBE_API_KEY) {
      throw new ApiError(
        "METADATA_UNAVAILABLE",
        "YouTube URL recognized, but metadata lookup needs an optional YouTube Data API key.",
        424,
        "Add YOUTUBE_API_KEY in .env.local or use a local file/direct audio source."
      )
    }

    if (playlistId && videoId) {
      return {
        kind: "choice",
        track: {
          ...mapVideo({ id: videoId }),
          sourceUrl: `https://www.youtube.com/watch?v=${videoId}`,
        },
        playlistUrl: input,
        notice:
          "This URL includes both a video and a playlist. Choose what to analyze.",
      }
    }

    if (videoId) {
      const result = await youtubeRequest<{ items?: YouTubeVideo[] }>(
        "videos",
        { part: "snippet,contentDetails", id: videoId }
      )
      const video = result?.items?.[0]
      if (!video)
        throw new ApiError(
          "SOURCE_UNAVAILABLE",
          "This video is unavailable or not visible to the configured API key.",
          404
        )
      return { kind: "track", track: mapVideo(video) }
    }

    const playlist = await youtubeRequest<{ items?: YouTubePlaylist[] }>(
      "playlists",
      { part: "snippet", id: playlistId! }
    )
    const details = playlist?.items?.[0]
    if (!details)
      throw new ApiError(
        "SOURCE_UNAVAILABLE",
        "This playlist is unavailable or private.",
        404
      )
    const playlistItems: YouTubePlaylistItem[] = []
    let nextPageToken: string | undefined
    for (let page = 0; page < 50; page++) {
      const result = await youtubeRequest<{
        items?: YouTubePlaylistItem[]
        nextPageToken?: string
      }>("playlistItems", {
        part: "snippet,contentDetails",
        playlistId: playlistId!,
        maxResults: "50",
        ...(nextPageToken ? { pageToken: nextPageToken } : {}),
      })
      playlistItems.push(...(result?.items ?? []))
      nextPageToken = result?.nextPageToken
      if (!nextPageToken) break
    }
    const tracks = playlistItems
      .filter((item) => item.snippet?.resourceId?.videoId)
      .map((item) => ({
        provider: "youtube",
        providerTrackId: item.snippet!.resourceId!.videoId!,
        providerPlaylistItemId: item.id,
        sourceUrl: `https://www.youtube.com/watch?v=${item.snippet!.resourceId!.videoId}`,
        title: item.snippet?.title ?? "Unknown title",
        artist: item.snippet?.videoOwnerChannelTitle ?? "Unknown artist",
        artworkUrl: getThumbnail(item.snippet?.thumbnails),
        availability: "metadata" as const,
      }))
    const mapped: PlaylistMetadata = {
      provider: "youtube",
      providerPlaylistId: playlistId!,
      sourceUrl: input,
      title: details.snippet?.title ?? "Untitled playlist",
      description: details.snippet?.description,
      artworkUrl: getThumbnail(details.snippet?.thumbnails),
      tracks,
      nextPageToken,
    }
    return {
      kind: "playlist",
      playlist: mapped,
      notice: nextPageToken
        ? `Showing the first ${tracks.length} tracks. The playlist has more than the 2,500 track analysis limit.`
        : undefined,
    }
  },
}
