"use client"

import Link from "next/link"
import { useQuery } from "@tanstack/react-query"
import { ArrowRight, Disc3 } from "lucide-react"
import { apiRequest } from "@/lib/api-client"
import { EmptyState } from "@/components/shared/empty-state"
import { PageHeader } from "@/components/shared/page-header"
type Album = {
  name: string
  artist?: string | null
  trackArtist: string
  trackCount: number
}
export default function AlbumsPage() {
  const albums = useQuery({
    queryKey: ["library-albums"],
    queryFn: () => apiRequest<Album[]>("/api/library/albums"),
  })
  return (
    <div className="mx-auto max-w-5xl px-5 py-7 sm:px-8 sm:py-9">
      <PageHeader
        eyebrow="Library index"
        title="Albums"
        description="Browse albums recognized from your local metadata."
        actions={
          <Link
            href="/library"
            className="text-xs text-muted-foreground hover:text-foreground"
          >
            All tracks
          </Link>
        }
      />
      {albums.data?.length ? (
        <div className="grid gap-2 sm:grid-cols-2">
          {albums.data.map((album, index) => (
            <Link
              key={`${album.name}-${album.artist ?? album.trackArtist}-${index}`}
              href={`/library?q=${encodeURIComponent(album.name)}`}
              className="flex items-center gap-3 rounded-xl border bg-card p-4 hover:border-primary/40"
            >
              <span className="grid size-10 place-items-center rounded-lg bg-muted text-primary">
                <Disc3 size={18} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{album.name}</p>
                <p className="mt-1 truncate text-[11px] text-muted-foreground">
                  {album.artist || album.trackArtist} · {album.trackCount}{" "}
                  tracks
                </p>
              </div>
              <ArrowRight size={15} className="text-muted-foreground" />
            </Link>
          ))}
        </div>
      ) : (
        <EmptyState
          icon={Disc3}
          title="No albums to show"
          description="Add or import tagged audio to build your album index."
        />
      )}
    </div>
  )
}
