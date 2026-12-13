"use client"

import { useEffect, useMemo, useState } from "react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import {
  Activity,
  ArrowDownToLine,
  CheckCircle2,
  CirclePause,
  CirclePlay,
  Clock3,
  Download,
  LoaderCircle,
  MoreHorizontal,
  RotateCcw,
  Trash2,
  XCircle,
  X,
} from "lucide-react"
import { toast } from "sonner"
import { PageHeader } from "@/components/shared/page-header"
import { EmptyState } from "@/components/shared/empty-state"
import { Button } from "@/components/ui/button"
import { apiMutation, apiRequest } from "@/lib/api-client"

type Job = {
  id: string
  operation: string
  status: string
  stage: string
  progress: number
  downloadedBytes: number
  totalBytes?: number | null
  speed?: number | null
  eta?: number | null
  retryCount: number
  errorMessage?: string | null
  outputFormat: string
  createdAt: string
  payload: Record<string, unknown>
}
const tabs = [
  "all",
  "queued",
  "active",
  "paused",
  "completed",
  "failed",
  "cancelled",
]
const labels: Record<string, string> = {
  all: "All jobs",
  queued: "Queued",
  active: "Active",
  paused: "Paused",
  completed: "Completed",
  failed: "Failed",
  cancelled: "Cancelled",
}
function bytes(value?: number | null) {
  if (!value) return "—"
  const units = ["B", "KB", "MB", "GB"]
  let size = value,
    index = 0
  while (size >= 1024 && index < units.length - 1) {
    size /= 1024
    index++
  }
  return `${size.toFixed(index ? 1 : 0)} ${units[index]}`
}

export default function DownloadsPage() {
  const [tab, setTab] = useState("all")
  const [selected, setSelected] = useState<string[]>([])
  const client = useQueryClient()
  const jobs = useQuery({
    queryKey: ["downloads", tab],
    queryFn: () => apiRequest<Job[]>(`/api/downloads?status=${tab}&limit=250`),
    refetchInterval: 5000,
  })
  useEffect(() => {
    const events = new EventSource("/api/downloads/events")
    events.addEventListener("job", () => {
      void client.invalidateQueries({ queryKey: ["downloads"] })
      void client.invalidateQueries({ queryKey: ["system-stats"] })
    })
    return () => events.close()
  }, [client])
  const counts = useMemo(
    () =>
      Object.fromEntries(
        tabs.map((key) => [
          key,
          (jobs.data ?? []).filter((job) => key === "all" || job.status === key)
            .length,
        ])
      ),
    [jobs.data]
  )

  async function action(id: string, actionName: string, method = "POST") {
    try {
      const endpoint =
        method === "DELETE"
          ? `/api/downloads/${id}`
          : `/api/downloads/${id}/${actionName}`
      await apiMutation(endpoint, method)
      const messages: Record<string, string> = {
        cancel: "Job cancelled",
        pause: "Job paused",
        resume: "Job resumed",
        retry: "Job queued for retry",
        "": "Job removed from history",
      }
      toast.success(messages[actionName] ?? "Job updated")
      void client.invalidateQueries({ queryKey: ["downloads"] })
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Action failed")
    }
  }
  async function bulk(path: string) {
    try {
      await apiMutation(`/api/downloads/${path}`, "POST")
      toast.success("Queue updated")
      void client.invalidateQueries({ queryKey: ["downloads"] })
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Queue update failed"
      )
    }
  }
  async function cancelSelected() {
    await Promise.allSettled(selected.map((id) => action(id, "cancel")))
    setSelected([])
  }

  return (
    <div className="mx-auto max-w-[1500px] px-5 py-7 sm:px-8 sm:py-9">
      <PageHeader
        eyebrow="Processing queue"
              title="Downloads"
        description="Manage authorized acquisition and audio processing jobs."
        actions={
          <>
            <Button variant="outline" onClick={() => void bulk("pause-all")}>
              <CirclePause size={15} />
              Pause queue
            </Button>
            <Button variant="outline" onClick={() => void bulk("resume-all")}>
              <CirclePlay size={15} />
              Resume queue
            </Button>
          </>
        }
      />
      <div className="mb-5 flex flex-wrap gap-1 border-b">
        {tabs.map((key) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className={`-mb-px border-b-2 px-3 py-2.5 text-xs ${tab === key ? "border-primary font-medium text-foreground" : "border-transparent text-muted-foreground hover:text-foreground"}`}
          >
            {labels[key]}{" "}
            <span className="ml-1 text-[10px] text-muted-foreground">
              {key === tab ? (counts[key] ?? 0) : ""}
            </span>
          </button>
        ))}
      </div>
      {selected.length > 0 && (
        <div className="mb-4 flex items-center gap-3 rounded-xl border bg-accent/50 px-4 py-3">
          <span className="text-xs font-medium">
            {selected.length} selected
          </span>
          <Button
            size="xs"
            variant="destructive"
            onClick={() => void cancelSelected()}
          >
            <X size={13} />
            Cancel selected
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
        <div className="hidden grid-cols-[32px_minmax(220px,1.5fr)_120px_150px_minmax(140px,1fr)_120px_96px] gap-4 border-b bg-muted/30 px-5 py-3 text-[10px] font-semibold tracking-[0.12em] text-muted-foreground uppercase lg:grid">
          <span></span>
          <span>Track / operation</span>
          <span>Status</span>
          <span>Format</span>
          <span>Progress</span>
          <span>Transfer</span>
          <span>Actions</span>
        </div>
        {jobs.isLoading ? (
          <div className="space-y-3 p-5">
            {[0, 1, 2].map((item) => (
              <div
                key={item}
                className="h-14 animate-pulse rounded-lg bg-muted"
              />
            ))}
          </div>
        ) : jobs.data?.length ? (
          <div className="divide-y">
            {jobs.data.map((job) => (
              <div
                key={job.id}
                className="grid gap-3 px-4 py-4 lg:grid-cols-[32px_minmax(220px,1.5fr)_120px_150px_minmax(140px,1fr)_120px_96px] lg:items-center lg:gap-4 lg:px-5"
              >
                <input
                  aria-label={`Select ${String(job.payload.title ?? "job")}`}
                  type="checkbox"
                  checked={selected.includes(job.id)}
                  onChange={(event) =>
                    setSelected((current) =>
                      event.target.checked
                        ? [...current, job.id]
                        : current.filter((id) => id !== job.id)
                    )
                  }
                  className="hidden accent-[var(--primary)] lg:block"
                />
                <div className="flex min-w-0 items-center gap-3">
                  <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-muted text-primary">
                    {job.status === "completed" ? (
                      <CheckCircle2 size={17} />
                    ) : job.status === "failed" ? (
                      <XCircle size={17} />
                    ) : job.status === "active" ? (
                      <LoaderCircle size={17} className="animate-spin" />
                    ) : (
                      <Download size={17} />
                    )}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">
                      {String(
                        job.payload.title ??
                          (job.operation === "convert"
                            ? "Audio conversion"
                            : "Audio acquisition")
                      )}
                    </p>
                    <p className="mt-1 truncate text-[11px] text-muted-foreground">
                      {String(job.payload.artist ?? job.stage)}
                      {job.errorMessage ? ` · ${job.errorMessage}` : ""}
                    </p>
                  </div>
                </div>
                <span
                  className={`w-fit rounded-full px-2 py-1 text-[10px] capitalize ${job.status === "completed" ? "bg-emerald-500/10 text-emerald-500" : job.status === "failed" ? "bg-red-500/10 text-red-400" : job.status === "active" ? "bg-primary/15 text-primary" : "bg-muted text-muted-foreground"}`}
                >
                  {job.status}
                </span>
                <span className="text-xs text-muted-foreground">
                  {job.operation === "convert" ? "Convert · " : "Audio · "}
                  {job.outputFormat.toUpperCase()}
                </span>
                <div>
                  <div className="mb-1 flex items-center justify-between text-[10px] text-muted-foreground">
                    <span className="capitalize">{job.stage}</span>
                    <span>{Math.round(job.progress)}%</span>
                  </div>
                  <div className="h-1 overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-primary transition-all"
                      style={{ width: `${job.progress}%` }}
                    />
                  </div>
                </div>
                <div className="text-[11px] text-muted-foreground">
                  {bytes(job.downloadedBytes)}
                  {job.totalBytes ? ` / ${bytes(job.totalBytes)}` : ""}
                  {job.speed ? (
                    <span className="block">{bytes(job.speed)}/s</span>
                  ) : null}
                </div>
                <div className="flex items-center gap-1">
                  {job.status === "active" && (
                    <button
                      aria-label="Pause job"
                      title="Pause"
                      onClick={() => void action(job.id, "pause")}
                      className="rounded-md p-2 text-muted-foreground hover:bg-muted"
                    >
                      <CirclePause size={15} />
                    </button>
                  )}
                  {(job.status === "queued" || job.status === "paused") && (
                    <button
                      aria-label="Cancel job"
                      title="Cancel"
                      onClick={() => void action(job.id, "cancel")}
                      className="rounded-md p-2 text-muted-foreground hover:bg-muted"
                    >
                      <X size={15} />
                    </button>
                  )}
                  {job.status === "paused" && (
                    <button
                      aria-label="Resume job"
                      title="Resume"
                      onClick={() => void action(job.id, "resume")}
                      className="rounded-md p-2 text-muted-foreground hover:bg-muted"
                    >
                      <CirclePlay size={15} />
                    </button>
                  )}
                  {["failed", "cancelled"].includes(job.status) && (
                    <button
                      aria-label="Retry job"
                      title="Retry"
                      onClick={() => void action(job.id, "retry")}
                      className="rounded-md p-2 text-muted-foreground hover:bg-muted"
                    >
                      <RotateCcw size={15} />
                    </button>
                  )}
                  {["completed", "failed", "cancelled"].includes(
                    job.status
                  ) && (
                    <button
                      aria-label="Remove job from history"
                      title="Remove from history"
                      onClick={() => void action(job.id, "", "DELETE")}
                      className="rounded-md p-2 text-muted-foreground hover:bg-muted"
                    >
                      <Trash2 size={15} />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="p-5">
            <EmptyState
              icon={tab === "completed" ? CheckCircle2 : Clock3}
              title={
                tab === "all" ? "No processing jobs yet" : `No ${tab} jobs`
              }
              description="Analyze a supported audio URL or convert a local file to see it here."
              action={
                <a href="/" className="text-xs font-medium text-primary">
                  Add audio
                </a>
              }
            />
          </div>
        )}
      </div>
      <div className="mt-4 flex items-center gap-2 text-[11px] text-muted-foreground">
        <Activity size={13} className="text-primary" />
        Queue state is stored in SQLite and survives application restarts.
      </div>
    </div>
  )
}
