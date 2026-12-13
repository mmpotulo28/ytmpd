"use client"

import Link from "next/link"
import { useEffect, useMemo, useState } from "react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import {
  AudioLines,
  ArrowDownUp,
  Check,
  ChevronLeft,
  ChevronRight,
  Disc3,
  Heart,
  ListPlus,
  MoreHorizontal,
  Music2,
  Play,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Trash2,
} from "lucide-react"
import { toast } from "sonner"
import { PageHeader } from "@/components/shared/page-header"
import { EmptyState } from "@/components/shared/empty-state"
import { Button } from "@/components/ui/button"
import { apiMutation, apiRequest } from "@/lib/api-client"
import { usePlayer, type PlayerTrack } from "@/components/player/store"

type Track = {
  id: string
  title: string
  artist: string
  album?: string | null
  genre?: string | null
  duration?: number | null
  artworkId?: string | null
  isFavourite: boolean
  createdAt: string
  mediaFiles: Array<{
    id: string
    format: string
    fileSize: number
    isMissing: boolean
  }>
}
type LibraryResult = {
  items: Track[]
  total: number
  limit: number
  offset: number
}
type Playlist = { id: string; name: string }
const pageSize = 50
function duration(value?: number | null) {
  if (!value) return "—"
  return `${Math.floor(value / 60)}:${String(Math.floor(value % 60)).padStart(2, "0")}`
}
function bytes(value: number) {
  return `${(value / 1024 / 1024).toFixed(1)} MB`
}

export default function LibraryPage() {
  const [query, setQuery] = useState("")
  const [debounced, setDebounced] = useState("")
  const [favourites, setFavourites] = useState(false)
  const [offset, setOffset] = useState(0)
  const [selected, setSelected] = useState<string[]>([])
  const [addDialog, setAddDialog] = useState(false)
  const [playlistId, setPlaylistId] = useState("")
  const client = useQueryClient()
  const data = useQuery({
    queryKey: ["library", debounced, favourites, offset],
    queryFn: () =>
      apiRequest<LibraryResult>(
        `/api/library?q=${encodeURIComponent(debounced)}&filter=${favourites ? "favourites" : "all"}&limit=${pageSize}&offset=${offset}&sort=title`
      ),
  })
  const playlists = useQuery({
    queryKey: ["playlists-mini"],
    queryFn: () => apiRequest<Playlist[]>("/api/playlists"),
  })
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebounced(query)
      setOffset(0)
    }, 250)
    return () => clearTimeout(timer)
  }, [query])
  const playable = useMemo(
    () =>
      (data.data?.items ?? [])
        .filter((track) => track.mediaFiles.some((file) => !file.isMissing))
          .flatMap((track) => {
            const playable = toPlayerTrack(track)
            return playable ? [playable] : []
          }),
    [data.data]
  )

  async function toggleFavourite(track: Track) {
    try {
      await apiMutation(`/api/library/${track.id}/favourite`, "POST")
      await client.invalidateQueries({ queryKey: ["library"] })
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not update favourite"
      )
    }
  }
  async function remove(track: Track) {
    try {
      await apiMutation(`/api/library/${track.id}`, "DELETE")
      toast.success("Removed from library. Media file was preserved.")
      await client.invalidateQueries({ queryKey: ["library"] })
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not remove track"
      )
    }
  }
  async function addToPlaylist() {
    if (!playlistId || !selected.length) return
    try {
      await apiMutation(`/api/playlists/${playlistId}/tracks`, "POST", {
        trackIds: selected,
      })
      toast.success(`Added ${selected.length} tracks`)
      setAddDialog(false)
      setSelected([])
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not add tracks"
      )
    }
  }
  async function scan() {
    try {
      const result = await apiMutation<{ imported: number; scanned: number }>(
        "/api/library/scan",
        "POST"
      )
      toast.success(
        `Scanned ${result.scanned} files · imported ${result.imported}`
      )
      await client.invalidateQueries({ queryKey: ["library"] })
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Library scan failed"
      )
    }
  }

  return (
    <div className="mx-auto max-w-[1500px] px-5 py-7 sm:px-8 sm:py-9">
      <PageHeader
        eyebrow="Local collection"
        title="Music Library"
        description="Search, organize, edit, and play the audio stored in your music folders."
        actions={
          <>
            <Button variant="outline" onClick={() => void scan()}>
              <RefreshCw size={14} />
              Scan folders
            </Button>
            <Link
              href="/"
              className="inline-flex h-9 items-center gap-2 rounded-lg bg-primary px-3 text-xs font-semibold text-primary-foreground hover:bg-primary/85"
            >
              <AudioLines size={15} />
              Import audio
            </Link>
          </>
        }
      />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="relative min-w-[220px] flex-1 sm:max-w-md">
          <Search
            size={15}
            className="absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground"
          />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search title, artist or album"
            className="h-9 w-full rounded-lg border bg-card pr-3 pl-9 text-xs outline-none focus:border-primary/70"
          />
        </div>
        <Button
          variant={favourites ? "secondary" : "outline"}
          size="sm"
          onClick={() => {
            setFavourites((value) => !value)
            setOffset(0)
          }}
        >
          <Heart
            size={14}
            className={favourites ? "fill-current text-primary" : ""}
          />
          Favourites
        </Button>
        <Link
          href="/library/artists"
          className="inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 text-xs text-muted-foreground hover:bg-muted"
        >
          <Music2 size={14} />
          Artists
        </Link>
        <Link
          href="/library/albums"
          className="inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 text-xs text-muted-foreground hover:bg-muted"
        >
          <Disc3 size={14} />
          Albums
        </Link>
        <Button
          variant="outline"
          size="sm"
          disabled={!playable.length}
          onClick={() =>
            playable.length &&
            usePlayer.getState().playTrack(playable[0], playable)
          }
        >
          <Play size={14} />
          Play all
        </Button>
      </div>
      {selected.length > 0 && (
        <div className="mb-3 flex items-center gap-3 rounded-xl border bg-accent/50 px-4 py-2.5">
          <span className="text-xs font-medium">
            {selected.length} tracks selected
          </span>
          <Button
            size="xs"
            variant="outline"
            onClick={() => setAddDialog(true)}
          >
            <ListPlus size={14} />
            Add to playlist
          </Button>
          <button
            onClick={() => setSelected([])}
            className="ml-auto text-xs text-muted-foreground"
          >
            Clear selection
          </button>
        </div>
      )}
      <div className="overflow-hidden rounded-2xl border bg-card">
        <div className="hidden grid-cols-[36px_minmax(220px,1.5fr)_minmax(120px,0.8fr)_minmax(100px,0.8fr)_80px_90px_88px] gap-3 border-b bg-muted/30 px-4 py-3 text-[10px] font-semibold tracking-[0.12em] text-muted-foreground uppercase md:grid">
          <span></span>
          <span>Title</span>
          <span>Artist</span>
          <span>Album</span>
          <span>Format</span>
          <span>Duration</span>
          <span>Actions</span>
        </div>
        {data.isLoading ? (
          <div className="space-y-2 p-4">
            {[0, 1, 2, 3].map((row) => (
              <div
                key={row}
                className="h-12 animate-pulse rounded-lg bg-muted"
              />
            ))}
          </div>
        ) : data.data?.items.length ? (
          <div className="divide-y">
            {data.data.items.map((track, index) => {
              const file =
                track.mediaFiles.find((item) => !item.isMissing) ??
                track.mediaFiles[0]
              const checked = selected.includes(track.id)
              return (
                <div
                  key={track.id}
                  className="grid gap-2 px-3 py-3 md:grid-cols-[36px_minmax(220px,1.5fr)_minmax(120px,0.8fr)_minmax(100px,0.8fr)_80px_90px_88px] md:items-center md:gap-3 md:px-4"
                >
                  <input
                    aria-label={`Select ${track.title}`}
                    type="checkbox"
                    checked={checked}
                    onChange={(event) =>
                      setSelected((current) =>
                        event.target.checked
                          ? [...current, track.id]
                          : current.filter((id) => id !== track.id)
                      )
                    }
                    className="hidden accent-[var(--primary)] md:block"
                  />
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="hidden w-4 text-right text-[11px] text-muted-foreground tabular-nums md:block">
                      {offset + index + 1}
                    </span>
                    <button
                      aria-label={`Play ${track.title}`}
                      disabled={!file || file.isMissing}
                      onClick={() => {
                        const start = playable.findIndex(
                          (item) => item.id === track.id
                        )
                        if (start >= 0)
                          usePlayer
                            .getState()
                            .playTrack(playable[start], playable)
                      }}
                      className="group relative grid size-10 shrink-0 place-items-center overflow-hidden rounded-lg bg-muted text-muted-foreground disabled:opacity-40"
                    >
                      {track.artworkId ? (
                        <img
                          src={`/api/media/${track.artworkId}/artwork`}
                          alt=""
                          className="size-full object-cover"
                        />
                      ) : (
                        <Music2 size={15} />
                      )}
                      <span className="absolute inset-0 grid place-items-center bg-black/50 text-white opacity-0 transition-opacity group-hover:opacity-100">
                        <Play size={14} fill="currentColor" />
                      </span>
                    </button>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium">
                        {track.title}
                      </p>
                      <p className="truncate text-[10px] text-muted-foreground md:hidden">
                        {track.artist} · {track.album ?? "Single"}
                      </p>
                    </div>
                  </div>
                  <span className="hidden truncate text-xs text-muted-foreground md:block">
                    {track.artist}
                  </span>
                  <span className="hidden truncate text-xs text-muted-foreground md:block">
                    {track.album ?? "—"}
                  </span>
                  <span className="hidden text-[10px] text-muted-foreground md:block">
                    {file?.format.toUpperCase() ?? "—"}
                  </span>
                  <span className="hidden text-xs text-muted-foreground tabular-nums md:block">
                    {duration(track.duration)}
                  </span>
                  <div className="flex items-center justify-end gap-1">
                    <button
                      aria-label={
                        track.isFavourite ? "Remove favourite" : "Add favourite"
                      }
                      onClick={() => void toggleFavourite(track)}
                      className={`rounded-md p-1.5 hover:bg-muted ${track.isFavourite ? "text-primary" : "text-muted-foreground"}`}
                    >
                      <Heart
                        size={14}
                        className={track.isFavourite ? "fill-current" : ""}
                      />
                    </button>
                    <button
                      aria-label="Remove from library"
                      onClick={() => void remove(track)}
                      className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-destructive"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        ) : (
          <div className="p-5">
            <EmptyState
              icon={Music2}
              title={
                favourites ? "No favourites yet" : "No tracks in the library"
              }
              description="Import music you own or scan your configured local music folder to add audio."
              action={
                <Link href="/" className="text-xs font-medium text-primary">
                  Import audio
                </Link>
              }
            />
          </div>
        )}
      </div>
      {!!data.data?.total && (
        <div className="mt-4 flex items-center justify-between text-xs text-muted-foreground">
          <span>
            {offset + 1}–{Math.min(offset + pageSize, data.data.total)} of{" "}
            {data.data.total} tracks
          </span>
          <div className="flex gap-1">
            <Button
              variant="outline"
              size="icon-sm"
              disabled={!offset}
              aria-label="Previous page"
              onClick={() =>
                setOffset((value) => Math.max(0, value - pageSize))
              }
            >
              <ChevronLeft size={15} />
            </Button>
            <Button
              variant="outline"
              size="icon-sm"
              disabled={offset + pageSize >= data.data.total}
              aria-label="Next page"
              onClick={() => setOffset((value) => value + pageSize)}
            >
              <ChevronRight size={15} />
            </Button>
          </div>
        </div>
      )}
      {addDialog && (
        <div
          role="presentation"
          className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setAddDialog(false)
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-sm rounded-2xl border bg-card p-5"
          >
            <h3 className="font-semibold">Add to playlist</h3>
            <p className="mt-1 text-xs text-muted-foreground">
              {selected.length} selected tracks
            </p>
            <select
              value={playlistId}
              onChange={(event) => setPlaylistId(event.target.value)}
              className="mt-4 h-10 w-full rounded-lg border bg-background px-3 text-sm"
            >
              <option value="">Choose a playlist</option>
              {playlists.data?.map((playlist) => (
                <option value={playlist.id} key={playlist.id}>
                  {playlist.name}
                </option>
              ))}
            </select>
            <div className="mt-4 flex justify-end gap-2">
              <Button variant="outline" onClick={() => setAddDialog(false)}>
                Cancel
              </Button>
              <Button
                onClick={() => void addToPlaylist()}
                disabled={!playlistId}
              >
                Add tracks
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function toPlayerTrack(track: Track): PlayerTrack | null {
  const media = track.mediaFiles.find((file) => !file.isMissing)
  return media
    ? {
        id: track.id,
        mediaFileId: media.id,
        title: track.title,
        artist: track.artist,
        album: track.album,
        artworkId: track.artworkId,
        duration: track.duration,
      }
    : null
}
