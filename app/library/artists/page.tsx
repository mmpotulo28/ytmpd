"use client"

import Link from "next/link"
import { useQuery } from "@tanstack/react-query"
import { ArrowRight, Mic2 } from "lucide-react"
import { apiRequest } from "@/lib/api-client"
import { EmptyState } from "@/components/shared/empty-state"
import { PageHeader } from "@/components/shared/page-header"
type Artist = { name: string; trackCount: number; duration: number }
export default function ArtistsPage() {
  const artists = useQuery({
    queryKey: ["library-artists"],
    queryFn: () => apiRequest<Artist[]>("/api/library/artists"),
  })
  return (
    <div className="mx-auto max-w-5xl px-5 py-7 sm:px-8 sm:py-9">
      <PageHeader
        eyebrow="Library index"
        title="Artists"
        description="Browse artists found in your local music library."
        actions={
          <Link
            href="/library"
            className="text-xs text-muted-foreground hover:text-foreground"
          >
            All tracks
          </Link>
        }
      />
      {artists.data?.length ? (
        <div className="grid gap-2 sm:grid-cols-2">
          {artists.data.map((artist) => (
            <Link
              key={artist.name}
              href={`/library?q=${encodeURIComponent(artist.name)}`}
              className="flex items-center gap-3 rounded-xl border bg-card p-4 hover:border-primary/40"
            >
              <span className="grid size-10 place-items-center rounded-full bg-muted text-primary">
                <Mic2 size={17} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{artist.name}</p>
                <p className="mt-1 text-[11px] text-muted-foreground">
                  {artist.trackCount} tracks
                </p>
              </div>
              <ArrowRight size={15} className="text-muted-foreground" />
            </Link>
          ))}
        </div>
      ) : (
        <EmptyState
          icon={Mic2}
          title="No artists to show"
          description="Import local audio to build your artist index."
        />
      )}
    </div>
  )
}
