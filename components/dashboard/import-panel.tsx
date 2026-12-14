"use client"

import Image from "next/image"
import { useRouter } from "next/navigation"
import { useRef, useState, type FormEvent } from "react"
import {
  ArrowUpRight,
  Check,
  Clipboard,
  Download,
  FileAudio,
  LoaderCircle,
  Music2,
  Plus,
  Sparkles,
  Upload,
  Video,
} from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { apiMutation, apiRequest } from "@/lib/api-client"
import type { AnalysisResult, TrackMetadata } from "@/server/providers/types"

export function ImportPanel() {
  const router = useRouter()
  const [input, setInput] = useState("")
  const [result, setResult] = useState<AnalysisResult | null>(null)
  const [busy, setBusy] = useState(false)
  const [rightsConfirmed, setRightsConfirmed] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  async function analyze(event: FormEvent) {
    event.preventDefault()
    if (!input.trim()) return
    setBusy(true)
    setResult(null)
    setRightsConfirmed(false)
    try {
      const response = await apiMutation<AnalysisResult>(
        "/api/analyze",
        "POST",
        { url: input.trim() }
      )
      setResult(response)
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not analyze this source"
      )
    } finally {
      setBusy(false)
    }
  }

  async function saveMetadata(track: TrackMetadata) {
    try {
      const result = await apiMutation<{ trackId: string; existing: boolean }>(
        "/api/library",
        "POST",
        {
          provider: track.provider,
          providerTrackId: track.providerTrackId,
          sourceUrl: track.sourceUrl,
          title: track.title,
          artist: track.artist,
          album: track.album,
          duration: track.duration,
          artworkUrl: track.artworkUrl,
        }
      )
      toast.success(
        result.existing
          ? "Track is already in your library"
          : "Track metadata saved to your library"
      )
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not save metadata"
      )
    }
  }

  async function queueDownload(track: TrackMetadata) {
    if (!rightsConfirmed) {
      toast.error(
        "Confirm that you have permission to acquire this audio first."
      )
      return
    }
    try {
      const queued = await apiMutation<{ id: string }>(
        "/api/downloads",
        "POST",
        {
          sourceUrl: track.sourceUrl,
          provider: "direct-audio",
          rightsConfirmed: true,
          title: track.title,
          artist: track.artist,
        }
      )
      toast.success("Added to the processing queue")
      setResult(null)
      setInput("")
      void queued
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not queue this source"
      )
    }
  }

  async function savePlaylist(
    result: Extract<AnalysisResult, { kind: "playlist" }>
  ) {
    try {
      const playlist = await apiMutation<{
        id: string
        name: string
        trackCount: number
        partial: boolean
      }>(
        "/api/playlists/import",
        "POST",
        { url: result.playlist.sourceUrl, name: result.playlist.title }
      )
      toast.success(
        playlist.partial
          ? `Imported ${playlist.name} · first ${playlist.trackCount.toLocaleString()} tracks (2,500 item limit)`
          : `Imported ${playlist.name}`
      )
      router.push(`/playlists/${playlist.id}`)
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Could not import this playlist"
      )
    }
  }

  async function uploadFiles(files: FileList | null) {
    if (!files?.length) return
    setBusy(true)
    let imported = 0
    for (const file of Array.from(files)) {
      try {
        await apiRequest("/api/library/import", {
          method: "POST",
          body: file,
          headers: { "x-file-name": encodeURIComponent(file.name) },
        })
        imported++
      } catch (error) {
        toast.error(
          `${file.name}: ${error instanceof Error ? error.message : "Import failed"}`
        )
      }
    }
    if (imported)
      toast.success(`Imported ${imported} ${imported === 1 ? "file" : "files"}`)
    setBusy(false)
    if (fileRef.current) fileRef.current.value = ""
  }

  const track =
    result?.kind === "track"
      ? result.track
      : result?.kind === "choice"
        ? result.track
        : null
  return (
    <section className="overflow-hidden rounded-2xl border bg-card">
      <div className="border-b bg-[radial-gradient(ellipse_at_top_left,color-mix(in_srgb,var(--primary)_12%,transparent),transparent_60%)] px-5 py-5 sm:px-7 sm:py-7">
        <div className="mb-4 flex items-center gap-2 text-xs font-medium text-primary">
          <Sparkles size={14} />
          Bring music into your vault
        </div>
        <h3 className="text-xl font-semibold tracking-tight sm:text-2xl">
          Paste a song, playlist or supported audio URL
        </h3>
        <p className="mt-1.5 text-sm text-muted-foreground">
          WaveVault separates source metadata from media acquisition. Local
          files work without an internet connection.
        </p>
        <form
          onSubmit={analyze}
          className="mt-5 flex flex-col gap-2 sm:flex-row"
        >
          <div className="relative min-w-0 flex-1">
            <Music2
              size={17}
              className="absolute top-1/2 left-3.5 -translate-y-1/2 text-muted-foreground"
            />
            <input
              value={input}
              onChange={(event) => setInput(event.target.value)}
              placeholder="https://…"
              aria-label="Music or audio URL"
              className="h-12 w-full rounded-xl border bg-background/85 pr-10 pl-10 text-sm outline-none placeholder:text-muted-foreground/70 focus:border-primary/70"
            />
            <button
              type="button"
              aria-label="Paste from clipboard"
              onClick={() =>
                void navigator.clipboard
                  .readText()
                  .then(setInput)
                  .catch(() =>
                    toast.error("Clipboard access was not available")
                  )
              }
              className="absolute top-1/2 right-3 -translate-y-1/2 rounded p-1.5 text-muted-foreground hover:text-foreground"
            >
              <Clipboard size={15} />
            </button>
          </div>
          <Button
            type="submit"
            disabled={busy || !input.trim()}
            className="h-12 rounded-xl px-5"
          >
            {busy ? (
              <>
                <LoaderCircle className="animate-spin" />
                Analyzing
              </>
            ) : (
              <>
                Analyze source
                <ArrowUpRight />
              </>
            )}
          </Button>
        </form>
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-[11px] text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <Video size={13} />
            YouTube metadata
          </span>
          <span className="inline-flex items-center gap-1.5">
            <FileAudio size={13} />
            Public audio URLs
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Upload size={13} />
            Local audio import
          </span>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 sm:px-7">
        <div>
          <p className="text-sm font-medium">Import local audio</p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            MP3, M4A, AAC, WAV, FLAC, OGG and Opus · up to 1 GB per file
          </p>
        </div>
        <input
          ref={fileRef}
          type="file"
          multiple
          accept="audio/*,.flac,.opus"
          className="sr-only"
          onChange={(event) => void uploadFiles(event.target.files)}
        />
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={busy}
          onClick={() => fileRef.current?.click()}
        >
          <Upload size={15} />
          Choose files
        </Button>
      </div>

      {result && (
        <div className="border-t px-5 py-5 sm:px-7">
          {result.kind === "choice" ? (
            <div className="space-y-3">
              <p className="text-sm font-medium">
                This URL contains both a video and a playlist
              </p>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  onClick={() => void saveMetadata(result.track)}
                >
                  Save video metadata
                </Button>
                <Button onClick={() => setInput(result.playlistUrl)}>
                  Analyze playlist
                </Button>
              </div>
            </div>
          ) : result.kind === "playlist" ? (
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
              <div className="grid size-12 shrink-0 place-items-center rounded-xl bg-accent text-accent-foreground">
                {result.playlist.artworkUrl ? (
                  <Image
                    src={result.playlist.artworkUrl}
                    alt=""
                    width={48}
                    height={48}
                    unoptimized
                    className="size-12 rounded-xl object-cover"
                  />
                ) : (
                  <ListIcon />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{result.playlist.title}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {result.playlist.tracks.length} tracks
                  {result.playlist.nextPageToken ? " · first page" : ""} ·
                  metadata only
                </p>
              </div>
              <Button onClick={() => void savePlaylist(result)}>
                <Plus size={15} />
                Save playlist
              </Button>
            </div>
          ) : track ? (
            <TrackPreview
              track={track}
              onSave={() => void saveMetadata(track)}
              onQueue={() => void queueDownload(track)}
              rightsConfirmed={rightsConfirmed}
              setRightsConfirmed={setRightsConfirmed}
            />
          ) : null}
          {result.kind !== "choice" && result.notice && (
            <p className="mt-3 text-xs text-muted-foreground">
              {result.notice}
            </p>
          )}
        </div>
      )}
    </section>
  )
}

function TrackPreview({
  track,
  onSave,
  onQueue,
  rightsConfirmed,
  setRightsConfirmed,
}: {
  track: TrackMetadata
  onSave: () => void
  onQueue: () => void
  rightsConfirmed: boolean
  setRightsConfirmed: (value: boolean) => void
}) {
  const isDirect = track.provider === "direct-audio"
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
      {track.artworkUrl ? (
        <Image
          src={track.artworkUrl}
          alt=""
          width={64}
          height={64}
          unoptimized
          className="size-16 rounded-xl bg-muted object-cover"
        />
      ) : (
        <div className="grid size-16 shrink-0 place-items-center rounded-xl bg-accent text-accent-foreground">
          <Music2 size={24} />
        </div>
      )}
      <div className="min-w-0 flex-1">
        <p className="truncate text-base font-semibold">{track.title}</p>
        <p className="mt-1 truncate text-sm text-muted-foreground">
          {track.artist}
          {track.album ? ` · ${track.album}` : ""}
        </p>
        <p className="mt-1 text-[11px] text-muted-foreground">
          {isDirect
            ? `${track.format ?? "Audio"} · permission required`
            : "Metadata from YouTube · media is not available for acquisition"}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        {isDirect ? (
          <>
            <label className="flex w-full items-center gap-2 text-[11px] text-muted-foreground">
              <input
                type="checkbox"
                checked={rightsConfirmed}
                onChange={(event) => setRightsConfirmed(event.target.checked)}
                className="accent-[var(--primary)]"
              />
              I have permission to acquire this audio
            </label>
            <Button onClick={onQueue} disabled={!rightsConfirmed}>
              <Download size={15} />
              Add to queue
            </Button>
          </>
        ) : (
          <Button variant="outline" onClick={onSave}>
            <Check size={15} />
            Save metadata
          </Button>
        )}
      </div>
    </div>
  )
}

function ListIcon() {
  return <Music2 size={19} />
}
