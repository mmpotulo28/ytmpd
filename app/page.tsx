import Link from "next/link"
import Image from "next/image"
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  Disc3,
  FileAudio,
  HardDrive,
  Library,
  Music2,
  XCircle,
} from "lucide-react"
import { ImportPanel } from "@/components/dashboard/import-panel"
import { PageHeader } from "@/components/shared/page-header"
import { EmptyState } from "@/components/shared/empty-state"
import { getLibraryStats, getLibrary } from "@/server/services/library"
import { listJobs } from "@/server/services/jobs"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

function bytes(value: number) {
  if (value < 1024) return `${value} B`
  const names = ["KB", "MB", "GB", "TB"]
  let size = value / 1024,
    index = 0
  while (size >= 1024 && index < names.length - 1) {
    size /= 1024
    index++
  }
  return `${size.toFixed(1)} ${names[index]}`
}

export default async function DashboardPage() {
  const [stats, activeJobs, recentJobs, library] = await Promise.all([
    getLibraryStats(),
    listJobs("active", 4),
    listJobs("completed", 4),
    getLibrary({ limit: 4, sort: "added", direction: "desc" }),
  ])
  const cards = [
    {
      label: "Tracks in library",
      value: stats.tracks.toLocaleString(),
      hint: "Organized on this device",
      icon: Music2,
    },
    {
      label: "Playlists",
      value: stats.playlists.toLocaleString(),
      hint: "Local and imported",
      icon: Disc3,
    },
    {
      label: "Active jobs",
      value: stats.activeDownloads.toLocaleString(),
      hint: "Processing in background",
      icon: Activity,
    },
    {
      label: "Storage used",
      value: bytes(stats.storageBytes),
      hint: "Across your music files",
      icon: HardDrive,
    },
  ]
  return (
    <div className="mx-auto max-w-[1500px] px-5 py-7 sm:px-8 sm:py-9">
      <PageHeader
        eyebrow="Your music workspace"
        title="Good to have you back."
        description="A private library for music you own and audio you are permitted to keep."
        actions={
          <Link
            href="/library"
            className="inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-medium hover:bg-muted"
          >
            Open library
            <ArrowUpRight size={14} />
          </Link>
        }
      />
      <div className="mb-6 grid grid-cols-2 gap-3 xl:grid-cols-4">
        {cards.map(({ label, value, hint, icon: Icon }) => (
          <div
            key={label}
            className="rounded-xl border bg-card px-4 py-4 sm:px-5"
          >
            <div className="mb-4 flex items-center justify-between">
              <span className="text-[11px] font-medium text-muted-foreground">
                {label}
              </span>
              <Icon size={15} className="text-primary" />
            </div>
            <p className="text-2xl font-semibold tracking-tight tabular-nums">
              {value}
            </p>
            <p className="mt-1 text-[10px] text-muted-foreground">{hint}</p>
          </div>
        ))}
      </div>
      <div className="grid gap-5 2xl:grid-cols-[minmax(0,1.6fr)_minmax(320px,0.8fr)]">
        <div className="space-y-5">
          <ImportPanel />
          <section className="rounded-2xl border bg-card">
            <div className="flex items-center justify-between border-b px-5 py-4 sm:px-6">
              <div>
                <h3 className="text-sm font-semibold">Recently added</h3>
                <p className="mt-1 text-xs text-muted-foreground">
                  Files in your local collection
                </p>
              </div>
              <Link
                href="/library"
                className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
              >
                View library
                <ArrowRight size={13} />
              </Link>
            </div>
            {library.items.length ? (
              <div className="divide-y">
                {library.items.map(
                  ({ id, title, artist, album, mediaFiles, artworkId }) => (
                    <div
                      key={id}
                      className="flex items-center gap-3 px-5 py-3 sm:px-6"
                    >
                      <div className="grid size-10 shrink-0 place-items-center overflow-hidden rounded-lg bg-muted">
                        {artworkId ? (
                          <Image
                            src={`/api/media/${artworkId}/artwork`}
                            alt=""
                            width={40}
                            height={40}
                            unoptimized
                            className="size-full object-cover"
                          />
                        ) : (
                          <Music2 size={16} className="text-muted-foreground" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">{title}</p>
                        <p className="truncate text-xs text-muted-foreground">
                          {artist}
                          {album ? ` · ${album}` : ""}
                        </p>
                      </div>
                      <span className="hidden text-[10px] text-muted-foreground sm:block">
                        {mediaFiles[0]?.format?.toUpperCase() ?? "—"}
                      </span>
                      <Link
                        href="/library"
                        aria-label={`Open ${title} in library`}
                        className="rounded-md p-2 text-muted-foreground hover:bg-muted hover:text-foreground"
                      >
                        <ArrowUpRight size={14} />
                      </Link>
                    </div>
                  )
                )}
              </div>
            ) : (
              <div className="p-5">
                <EmptyState
                  icon={Library}
                  title="Your library is ready"
                  description="Import a local audio file above to start building your collection."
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
          </section>
        </div>
        <div className="space-y-5">
          <section className="rounded-2xl border bg-card">
            <div className="flex items-center justify-between border-b px-5 py-4">
              <div>
                <h3 className="text-sm font-semibold">Active processing</h3>
                <p className="mt-1 text-xs text-muted-foreground">
                  Jobs continue while WaveVault is running
                </p>
              </div>
              <Link
                href="/downloads"
                className="rounded-md p-2 text-muted-foreground hover:bg-muted"
              >
                <ArrowUpRight size={14} />
              </Link>
            </div>
            {activeJobs.length ? (
              <div className="divide-y">
                {activeJobs.map((job) => (
                  <div key={job.id} className="px-5 py-3">
                    <div className="mb-2 flex items-center justify-between gap-3">
                      <p className="truncate text-xs font-medium">
                        {String(job.payload.title ?? job.operation)}
                      </p>
                      <span className="text-[10px] text-muted-foreground tabular-nums">
                        {Math.round(job.progress)}%
                      </span>
                    </div>
                    <div className="h-1 overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full bg-primary transition-all"
                        style={{ width: `${Math.max(3, job.progress)}%` }}
                      />
                    </div>
                    <p className="mt-1.5 text-[10px] text-muted-foreground capitalize">
                      {job.stage}
                    </p>
                  </div>
                ))}
              </div>
            ) : (
              <div className="px-5 py-8 text-center">
                <div className="mx-auto mb-3 grid size-9 place-items-center rounded-full bg-muted text-muted-foreground">
                  <CheckCircle2 size={17} />
                </div>
                <p className="text-xs font-medium">Nothing in progress</p>
                <p className="mt-1 text-[11px] text-muted-foreground">
                  New jobs will appear here.
                </p>
              </div>
            )}
          </section>
          <section className="rounded-2xl border bg-card">
            <div className="flex items-center justify-between border-b px-5 py-4">
              <div>
                <h3 className="text-sm font-semibold">Recent activity</h3>
                <p className="mt-1 text-xs text-muted-foreground">
                  Latest completed jobs
                </p>
              </div>
              <Link
                href="/history"
                className="text-xs text-muted-foreground hover:text-foreground"
              >
                History
              </Link>
            </div>
            {recentJobs.length ? (
              <div className="divide-y">
                {recentJobs.map((job) => (
                  <div
                    key={job.id}
                    className="flex items-center gap-3 px-5 py-3"
                  >
                    <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-accent text-accent-foreground">
                      {job.status === "completed" ? (
                        <CheckCircle2 size={15} />
                      ) : (
                        <XCircle size={15} />
                      )}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-medium">
                        {String(job.payload.title ?? "Completed job")}
                      </p>
                      <p className="mt-0.5 text-[10px] text-muted-foreground">
                        {job.operation === "convert"
                          ? "Converted"
                          : "Processed"}{" "}
                        ·{" "}
                        {new Date(
                          job.completedAt ?? job.updatedAt
                        ).toLocaleDateString()}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="p-5 text-center text-xs text-muted-foreground">
                Completed jobs will show up here.
              </div>
            )}
          </section>
          <div className="rounded-xl border border-primary/20 bg-primary/5 p-4">
            <div className="flex items-start gap-3">
              <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary/15 text-primary">
                <FileAudio size={16} />
              </span>
              <div>
                <p className="text-xs font-semibold">Local first, by design</p>
                <p className="mt-1 text-[11px] leading-5 text-muted-foreground">
                  Your database and music stay on this computer. YouTube links
                  provide metadata only unless a permitted acquisition provider
                  is explicitly configured.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
