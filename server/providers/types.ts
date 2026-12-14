export type ProviderCapabilities = {
  metadataDiscovery: boolean
  playlistDiscovery: boolean
  audioAcquisition: boolean
  artworkRetrieval: boolean
  resumeSupport: boolean
  synchronization: boolean
}

export type TrackMetadata = {
  provider: string
  providerTrackId?: string
  providerPlaylistItemId?: string
  sourceUrl: string
  title: string
  artist: string
  album?: string
  duration?: number
  format?: string
  artworkUrl?: string
  releaseDate?: string
  availability: "metadata" | "acquisition_requires_confirmation" | "unavailable"
}

export type PlaylistMetadata = {
  provider: string
  providerPlaylistId?: string
  sourceUrl: string
  title: string
  description?: string
  artworkUrl?: string
  tracks: TrackMetadata[]
  nextPageToken?: string
}

export type AnalysisResult =
  | { kind: "track"; track: TrackMetadata; notice?: string }
  | { kind: "playlist"; playlist: PlaylistMetadata; notice?: string }
  | {
      kind: "choice"
      track: TrackMetadata
      playlistUrl: string
      notice: string
    }

export interface MusicProvider {
  id: string
  name: string
  canHandle(input: string): boolean
  getCapabilities(): ProviderCapabilities
  analyze(input: string): Promise<AnalysisResult>
}
