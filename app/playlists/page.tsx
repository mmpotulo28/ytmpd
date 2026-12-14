"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useState, type FormEvent } from "react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import {
  Disc3,
  Grid2X2,
  List,
  ListMusic,
  LoaderCircle,
  Plus,
  Search,
  Upload,
  ArrowUpRight,
  Music2,
  Clock3,
} from "lucide-react"
import { toast } from "sonner"
import { PageHeader } from "@/components/shared/page-header"
import { EmptyState } from "@/components/shared/empty-state"
import { Button } from "@/components/ui/button"
import { apiMutation, apiRequest } from "@/lib/api-client"

type Playlist = {
  id: string
  name: string
  description?: string | null
  sourceType: string
  trackCount: number
  availableCount: number
  duration: number
  lastSyncedAt?: Date | string | null
}
function duration(seconds: number) {
  const value = Math.floor(seconds || 0)
  return `${Math.floor(value / 3600)} hr ${Math.floor((value % 3600) / 60)} min`
}

export default function PlaylistsPage() {
  const router = useRouter()
  const [query, setQuery] = useState("")
  const [view, setView] = useState<"grid" | "list">("grid")
  const [dialog, setDialog] = useState<"create" | "import" | null>(null)
  const [name, setName] = useState("")
  const [description, setDescription] = useState("")
  const [url, setUrl] = useState("")
  const [busy, setBusy] = useState(false)
  const client = useQueryClient()
  const playlists = useQuery({
    queryKey: ["playlists", query],
    queryFn: () =>
      apiRequest<Playlist[]>(
        `/api/playlists${query ? `?q=${encodeURIComponent(query)}` : ""}`
      ),
  })

  async function create(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    try {
      await apiMutation("/api/playlists", "POST", { name, description })
      setDialog(null)
      setName("")
      setDescription("")
      toast.success("Playlist created")
      await client.invalidateQueries({ queryKey: ["playlists"] })
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not create playlist"
      )
    } finally {
      setBusy(false)
    }
  }
  async function importPlaylist(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    try {
      const result = await apiMutation<Playlist>(
        "/api/playlists/import",
        "POST",
        { url }
      )
      setDialog(null)
      setUrl("")
      toast.success("Playlist imported")
      await client.invalidateQueries({ queryKey: ["playlists"] })
      router.push(`/playlists/${result.id}`)
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not import playlist"
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mx-auto max-w-[1500px] px-5 py-7 sm:px-8 sm:py-9">
      <PageHeader
        eyebrow="Your collections"
        title="Playlists"
        description="Organize local tracks and keep track of metadata from supported sources."
        actions={
          <>
            <Button variant="outline" onClick={() => setDialog("import")}>
              <Upload size={15} />
              Import playlist
            </Button>
            <Button onClick={() => setDialog("create")}>
              <Plus size={15} />
              New playlist
            </Button>
          </>
        }
      />
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <div className="relative min-w-[220px] flex-1 sm:max-w-sm">
          <Search
            size={15}
            className="absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground"
          />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search playlists"
            className="h-9 w-full rounded-lg border bg-card pr-3 pl-9 text-xs outline-none focus:border-primary/70"
          />
        </div>
        <div className="flex rounded-lg border p-0.5">
          <button
            aria-label="Grid view"
            onClick={() => setView("grid")}
            className={`rounded-md p-1.5 ${view === "grid" ? "bg-muted text-foreground" : "text-muted-foreground"}`}
          >
            <Grid2X2 size={15} />
          </button>
          <button
            aria-label="List view"
            onClick={() => setView("list")}
            className={`rounded-md p-1.5 ${view === "list" ? "bg-muted text-foreground" : "text-muted-foreground"}`}
          >
            <List size={15} />
          </button>
        </div>
        <span className="text-xs text-muted-foreground">
          {playlists.data?.length ?? 0} playlists
        </span>
      </div>
      {playlists.isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((x) => (
            <div key={x} className="h-48 animate-pulse rounded-2xl bg-muted" />
          ))}
        </div>
      ) : playlists.data?.length ? (
        <div
          className={
            view === "grid"
              ? "grid gap-4 sm:grid-cols-2 xl:grid-cols-3"
              : "space-y-2"
          }
        >
          {playlists.data.map((playlist, index) => (
            <Link
              key={playlist.id}
              href={`/playlists/${playlist.id}`}
              className={`group border bg-card transition-colors hover:border-primary/40 ${view === "grid" ? "overflow-hidden rounded-2xl" : "flex items-center gap-4 rounded-xl p-3"}`}
            >
              {view === "grid" && (
                <div
                  className={`relative flex h-36 items-end overflow-hidden bg-gradient-to-br ${index % 3 === 0 ? "from-[#273716] to-[#131515]" : index % 3 === 1 ? "from-[#202339] to-[#151518]" : "from-[#382a1c] to-[#151518]"} p-4`}
                >
                  <div className="absolute -top-7 -right-5 size-36 rounded-full border border-white/10" />
                  <div className="absolute top-5 -right-1 size-24 rounded-full border border-white/10" />
                  <Disc3 size={27} className="relative text-primary/80" />
                  <span className="relative ml-3 text-[10px] tracking-[0.15em] text-white/50 uppercase">
                    {playlist.sourceType === "local"
                      ? "Personal collection"
                      : playlist.sourceType}
                  </span>
                  <span className="absolute right-4 bottom-4 text-white/50 opacity-0 transition-opacity group-hover:opacity-100">
                    <ArrowUpRight size={16} />
                  </span>
                </div>
              )}
              <div className={`min-w-0 ${view === "grid" ? "p-4" : "flex-1"}`}>
                <div className="flex items-center justify-between gap-3">
                  <p className="truncate text-sm font-semibold">
                    {playlist.name}
                  </p>
                  {view === "list" && (
                    <span className="text-muted-foreground">
                      <ArrowUpRight size={15} />
                    </span>
                  )}
                </div>
                <p className="mt-1 line-clamp-1 text-xs text-muted-foreground">
                  {playlist.description ||
                    (playlist.sourceType === "youtube"
                      ? "Imported source metadata"
                      : "Your local collection")}
                </p>
                <div className="mt-4 flex items-center gap-4 text-[10px] text-muted-foreground">
                  <span className="inline-flex items-center gap-1">
                    <Music2 size={12} />
                    {playlist.trackCount} tracks
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Clock3 size={12} />
                    {duration(playlist.duration)}
                  </span>
                  <span className="ml-auto">
                    {playlist.availableCount} local
                  </span>
                </div>
              </div>
            </Link>
          ))}
        </div>
      ) : (
        <EmptyState
          icon={ListMusic}
          title="No playlists yet"
          description="Create a collection from your local library or import playlist metadata from a supported source."
          action={
            <Button size="sm" onClick={() => setDialog("create")}>
              <Plus size={14} />
              Create playlist
            </Button>
          }
        />
      )}
      {dialog && (
        <div
          role="presentation"
          className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4 backdrop-blur-sm"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setDialog(null)
          }}
        >
          <form
            role="dialog"
            aria-modal="true"
            onSubmit={dialog === "create" ? create : importPlaylist}
            className="w-full max-w-md rounded-2xl border bg-card p-5 shadow-2xl"
          >
            <div className="mb-5 flex items-start justify-between">
              <div>
                <h3 className="font-semibold">
                  {dialog === "create" ? "Create playlist" : "Import playlist"}
                </h3>
                <p className="mt-1 text-xs text-muted-foreground">
                  {dialog === "create"
                    ? "Start a collection for tracks in your library."
                    : "Import metadata from a supported public playlist."}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDialog(null)}
                className="rounded-md p-1 text-muted-foreground"
              >
                ×
              </button>
            </div>
            {dialog === "create" ? (
              <div className="space-y-3">
                <label className="block text-xs font-medium">
                  Name
                  <input
                    required
                    autoFocus
                    maxLength={200}
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    className="mt-1.5 h-10 w-full rounded-lg border bg-background px-3 text-sm outline-none focus:border-primary"
                  />
                </label>
                <label className="block text-xs font-medium">
                  Description{" "}
                  <span className="font-normal text-muted-foreground">
                    optional
                  </span>
                  <textarea
                    maxLength={2000}
                    value={description}
                    onChange={(event) => setDescription(event.target.value)}
                    className="mt-1.5 min-h-20 w-full rounded-lg border bg-background px-3 py-2 text-sm outline-none focus:border-primary"
                  />
                </label>
              </div>
            ) : (
              <label className="block text-xs font-medium">
                Playlist URL
                <input
                  required
                  autoFocus
                  type="url"
                  value={url}
                  onChange={(event) => setUrl(event.target.value)}
                  placeholder="https://www.youtube.com/playlist?list=…"
                  className="mt-1.5 h-10 w-full rounded-lg border bg-background px-3 text-sm outline-none focus:border-primary"
                />
                <span className="mt-2 block leading-5 text-muted-foreground">
                  A YouTube Data API key is required for remote playlist
                  metadata. Import does not acquire audio.
                </span>
              </label>
            )}
            <div className="mt-6 flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setDialog(null)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={busy}>
                {busy && <LoaderCircle className="animate-spin" />}
                {dialog === "create" ? "Create playlist" : "Import metadata"}
              </Button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
