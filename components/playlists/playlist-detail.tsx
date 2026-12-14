"use client"

import Image from "next/image"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useState } from "react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import {
  ArrowLeft,
  CheckCircle2,
  Download,
  FileDown,
  Music2,
  Play,
  RefreshCw,
  Shuffle,
  Trash2,
} from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { EmptyState } from "@/components/shared/empty-state"
import { apiMutation, apiRequest } from "@/lib/api-client"
import { usePlayer, type PlayerTrack } from "@/components/player/store"

type TrackItem = {
  id: string
  position: number
  providerPlaylistItemId?: string | null
  track: null | {
    id: string
    title: string
    artist: string
    album?: string | null
    duration?: number | null
    artworkId?: string | null
    hasLocalFile: boolean
    mediaFiles: Array<{ id: string; format: string; isMissing: boolean }>
    source?: string
    sourceUrl?: string | null
    providerTrackId?: string | null
  }
}
type Playlist = {
  id: string
  name: string
  description?: string | null
  sourceType: string
  sourceUrl?: string | null
  lastSyncedAt?: Date | string | null
  tracks: TrackItem[]
}
function time(value?: number | null) {
  if (!value) return "—"
  return `${Math.floor(value / 60)}:${String(Math.floor(value % 60)).padStart(2, "0")}`
}

export function PlaylistDetail({ initial }: { initial: Playlist }) {
  const router = useRouter()
  const [selected, setSelected] = useState<string[]>([])
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState(initial.name)
  const [rights, setRights] = useState(false)
  const client = useQueryClient()
  const query = useQuery({
    queryKey: ["playlist", initial.id],
    queryFn: () => apiRequest<Playlist>(`/api/playlists/${initial.id}`),
    initialData: initial,
  })
  const playlist = query.data
  const available = playlist.tracks.flatMap((item) => {
    const media = item.track?.mediaFiles.find((file) => !file.isMissing)
    return item.track && media
      ? [
          {
            id: item.track.id,
            mediaFileId: media.id,
            title: item.track.title,
            artist: item.track.artist,
            album: item.track.album,
            artworkId: item.track.artworkId,
            duration: item.track.duration,
          } satisfies PlayerTrack,
        ]
      : []
  })

  async function sync() {
    try {
      const result = await apiMutation<{
        addedCount: number
        removedCount: number
        partial: boolean
      }>(`/api/playlists/${playlist.id}/sync`, "POST")
      toast.success(
        `Sync complete · ${result.addedCount} added · ${result.removedCount} removed${result.partial ? " · first 2,500 items only; no tracks were removed" : ""}`
      )
      await client.invalidateQueries({ queryKey: ["playlist", playlist.id] })
      await client.invalidateQueries({ queryKey: ["playlists"] })
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Playlist sync failed"
      )
    }
  }
  async function exportFile(format: "csv" | "m3u") {
    try {
      const content = await apiRequest<string>(
        `/api/playlists/${playlist.id}/export`,
        { method: "POST", body: JSON.stringify({ format }) }
      )
      const blob = new Blob([content], {
        type: format === "csv" ? "text/csv" : "audio/x-mpegurl",
      })
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement("a")
      anchor.href = url
      anchor.download = `${playlist.name.replace(/[^a-z0-9-_ ]/gi, "_")}.${format}`
      anchor.click()
      URL.revokeObjectURL(url)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Export failed")
    }
  }
  async function deletePlaylist() {
    if (
      !window.confirm(
        `Delete playlist “${playlist.name}”? Local audio files will be preserved.`
      )
    )
      return
    try {
      await apiMutation(`/api/playlists/${playlist.id}`, "DELETE")
      router.push("/playlists")
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not delete playlist"
      )
    }
  }
  async function saveName() {
    if (!name.trim()) return
    try {
      await apiMutation(`/api/playlists/${playlist.id}`, "PATCH", {
        name: name.trim(),
      })
      setEditing(false)
      await client.invalidateQueries({ queryKey: ["playlist", playlist.id] })
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not update playlist"
      )
    }
  }
  async function removeItem(itemId: string) {
    try {
      await apiMutation(
        `/api/playlists/${playlist.id}/tracks/${itemId}`,
        "DELETE"
      )
      await client.invalidateQueries({ queryKey: ["playlist", playlist.id] })
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not remove track"
      )
    }
  }
  const eligible = playlist.tracks.filter(
    (item) =>
      selected.includes(item.id) &&
      item.track?.source === "direct-audio" &&
      item.track.sourceUrl
  )
  async function queueSelected() {
    if (!rights || !eligible.length) return
    try {
      const payload = {
        items: eligible.map((item) => ({
          sourceUrl: item.track!.sourceUrl!,
          provider: "direct-audio",
          rightsConfirmed: true,
          trackId: item.track!.id,
          playlistId: playlist.id,
          title: item.track!.title,
          artist: item.track!.artist,
        })),
      }
      const result = await apiMutation<{
        accepted: unknown[]
        rejected: unknown[]
      }>("/api/downloads/batch", "POST", payload)
      toast.success(`Queued ${result.accepted.length} authorized tracks`)
      setSelected([])
      setRights(false)
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not queue tracks"
      )
    }
  }

  return (
    <div className="mx-auto max-w-[1500px] px-5 py-7 sm:px-8 sm:py-9">
      <Link
        href="/playlists"
        className="mb-6 inline-flex items-center gap-2 text-xs text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft size={14} />
        All playlists
      </Link>
      <section className="relative mb-6 overflow-hidden rounded-2xl border bg-card p-5 sm:p-7">
        <div className="absolute -top-12 -right-8 size-64 rounded-full border border-primary/10" />
        <div className="absolute top-4 -right-3 size-40 rounded-full border border-primary/10" />
        <div className="relative flex flex-col gap-5 sm:flex-row sm:items-end">
          <div className="grid size-28 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-[#29381b] to-[#151518] text-primary">
            <Music2 size={34} />
          </div>
          <div className="min-w-0 flex-1">
            {editing ? (
              <form
                className="flex gap-2"
                onSubmit={(event) => {
                  event.preventDefault()
                  void saveName()
                }}
              >
                <input
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  autoFocus
                  className="h-10 min-w-0 rounded-lg border bg-background px-3 text-xl font-semibold outline-none focus:border-primary"
                />
                <Button type="submit" size="sm">
                  Save
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setEditing(false)}
                >
                  Cancel
                </Button>
              </form>
            ) : (
              <>
                <p className="mb-2 text-[10px] font-semibold tracking-[0.16em] text-primary uppercase">
                  {playlist.sourceType} playlist
                </p>
                <h2 className="truncate text-3xl font-semibold tracking-tight">
                  {playlist.name}
                </h2>
              </>
            )}
            <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
              {playlist.description ||
                (playlist.sourceType === "youtube"
                  ? "Imported playlist metadata. Source media is not acquired."
                  : "A collection from your local library.")}
            </p>
            <p className="mt-3 text-xs text-muted-foreground">
              {playlist.tracks.length} tracks · {available.length} available
              locally
              {playlist.lastSyncedAt
                ? ` · synced ${new Date(playlist.lastSyncedAt).toLocaleString()}`
                : ""}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              disabled={!available.length}
              onClick={() =>
                available.length &&
                usePlayer.getState().playTrack(available[0], available)
              }
            >
              <Play size={15} fill="currentColor" />
              Play
            </Button>
            <Button
              variant="outline"
              disabled={!available.length}
              onClick={() => {
                const shuffled = [...available].sort(() => Math.random() - 0.5)
                if (shuffled[0])
                  usePlayer.getState().playTrack(shuffled[0], shuffled)
              }}
            >
              <Shuffle size={15} />
              Shuffle
            </Button>
            <Button variant="outline" onClick={() => setEditing(true)}>
              Edit
            </Button>
            <button
              aria-label="Delete playlist"
              onClick={() => void deletePlaylist()}
              className="grid size-9 place-items-center rounded-lg border text-muted-foreground hover:bg-muted hover:text-destructive"
            >
              <Trash2 size={15} />
            </button>
          </div>
        </div>
      </section>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        {playlist.sourceType === "youtube" && (
          <Button variant="outline" size="sm" onClick={() => void sync()}>
            <RefreshCw size={14} />
            Sync source
          </Button>
        )}
        <Button
          variant="outline"
          size="sm"
          onClick={() => void exportFile("csv")}
        >
          <FileDown size={14} />
          Export CSV
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={() => void exportFile("m3u")}
        >
          <FileDown size={14} />
          Export M3U
        </Button>
        <span className="ml-auto text-xs text-muted-foreground">
          {selected.length} selected
        </span>
      </div>
      {selected.length > 0 && (
        <div className="mb-3 flex flex-wrap items-center gap-3 rounded-xl border bg-accent/40 px-4 py-3">
          <label className="flex items-center gap-2 text-xs text-muted-foreground">
            <input
              type="checkbox"
              checked={rights}
              onChange={(event) => setRights(event.target.checked)}
              className="accent-[var(--primary)]"
            />
            I confirm permission for each selected direct audio job
          </label>
          <Button
            size="sm"
            disabled={!rights || !eligible.length}
            onClick={() => void queueSelected()}
          >
            <Download size={14} />
            Queue eligible ({eligible.length})
          </Button>
          <span className="text-[10px] text-muted-foreground">
            Metadata-only providers cannot be acquired here.
          </span>
        </div>
      )}
      <div className="overflow-hidden rounded-2xl border bg-card">
        <div className="hidden grid-cols-[36px_50px_minmax(220px,1.4fr)_minmax(120px,0.8fr)_100px_100px_84px] gap-3 border-b bg-muted/30 px-4 py-3 text-[10px] font-semibold tracking-[0.12em] text-muted-foreground uppercase md:grid">
          <span>
            <input
              aria-label="Select all tracks"
              type="checkbox"
              checked={
                selected.length === playlist.tracks.length &&
                playlist.tracks.length > 0
              }
              onChange={(event) =>
                setSelected(
                  event.target.checked
                    ? playlist.tracks.map((item) => item.id)
                    : []
                )
              }
              className="accent-[var(--primary)]"
            />
          </span>
          <span>#</span>
          <span>Track</span>
          <span>Artist</span>
          <span>Duration</span>
          <span>Availability</span>
          <span>Actions</span>
        </div>
        {playlist.tracks.length ? (
          <div className="divide-y">
            {playlist.tracks.map((item, index) => (
              <div
                key={item.id}
                className="grid gap-2 px-3 py-3 md:grid-cols-[36px_50px_minmax(220px,1.4fr)_minmax(120px,0.8fr)_100px_100px_84px] md:items-center md:gap-3 md:px-4"
              >
                <input
                  aria-label={`Select ${item.track?.title ?? "track"}`}
                  type="checkbox"
                  checked={selected.includes(item.id)}
                  onChange={(event) =>
                    setSelected((items) =>
                      event.target.checked
                        ? [...items, item.id]
                        : items.filter((id) => id !== item.id)
                    )
                  }
                  className="hidden accent-[var(--primary)] md:block"
                />
                <span className="hidden text-xs text-muted-foreground tabular-nums md:block">
                  {index + 1}
                </span>
                <div className="flex min-w-0 items-center gap-3">
                  <span className="grid size-9 shrink-0 place-items-center overflow-hidden rounded-md bg-muted">
                    {item.track?.artworkId ? (
                      <Image
                        src={`/api/media/${item.track.artworkId}/artwork`}
                        alt=""
                        width={36}
                        height={36}
                        unoptimized
                        className="size-full object-cover"
                      />
                    ) : (
                      <Music2 size={14} className="text-muted-foreground" />
                    )}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-medium">
                      {item.track?.title ?? "Unavailable source track"}
                    </p>
                    <p className="truncate text-[10px] text-muted-foreground md:hidden">
                      {item.track?.artist ?? "Unknown artist"}
                    </p>
                  </div>
                </div>
                <span className="hidden truncate text-xs text-muted-foreground md:block">
                  {item.track?.artist ?? "Unknown artist"}
                </span>
                <span className="hidden text-xs text-muted-foreground md:block">
                  {time(item.track?.duration)}
                </span>
                <span className="w-fit rounded-full bg-muted px-2 py-1 text-[10px] text-muted-foreground">
                  {item.track?.hasLocalFile ? (
                    <span className="inline-flex items-center gap-1 text-emerald-500">
                      <CheckCircle2 size={11} />
                      Local
                    </span>
                  ) : item.track?.source === "youtube" ? (
                    "Metadata"
                  ) : (
                    "Missing"
                  )}
                </span>
                <button
                  aria-label="Remove track from playlist"
                  onClick={() => void removeItem(item.id)}
                  className="w-fit rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-destructive"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
          </div>
        ) : (
          <div className="p-5">
            <EmptyState
              icon={Music2}
              title="This playlist is empty"
              description="Add tracks from your local library or import metadata from a supported source."
              action={
                <Link
                  href="/library"
                  className="text-xs font-medium text-primary"
                >
                  Browse library
                </Link>
              }
            />
          </div>
        )}
      </div>
    </div>
  )
}
