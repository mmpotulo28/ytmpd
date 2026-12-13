"use client"

import { useState } from "react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { CheckCircle2, Clock3, RotateCcw, Trash2, XCircle } from "lucide-react"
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
  outputFormat: string
  retryCount: number
  errorMessage?: string | null
  completedAt?: string | null
  updatedAt: string
  payload: Record<string, unknown>
}
export default function HistoryPage() {
  const [status, setStatus] = useState("completed")
  const client = useQueryClient()
  const jobs = useQuery({
    queryKey: ["history", status],
    queryFn: () =>
      apiRequest<Job[]>(`/api/downloads?status=${status}&limit=250`),
  })
  async function action(id: string, op: string) {
    try {
      await apiMutation(
        `/api/downloads/${id}${op === "retry" ? "/retry" : ""}`,
        op === "remove" ? "DELETE" : "POST"
      )
      toast.success(op === "remove" ? "Removed from history" : "Retry queued")
      await client.invalidateQueries({ queryKey: ["history"] })
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Action failed")
    }
  }
  return (
    <div className="mx-auto max-w-[1300px] px-5 py-7 sm:px-8 sm:py-9">
      <PageHeader
        eyebrow="Activity archive"
        title="History"
        description="Review completed work and recover from past failures."
      />
      <div className="mb-4 flex gap-2">
        {["completed", "failed", "cancelled"].map((item) => (
          <Button
            key={item}
            size="sm"
            variant={status === item ? "secondary" : "outline"}
            onClick={() => setStatus(item)}
            className="capitalize"
          >
            {item}
          </Button>
        ))}
      </div>
      <div className="overflow-hidden rounded-2xl border bg-card">
        {jobs.isLoading ? (
          <div className="p-5 text-xs text-muted-foreground">
            Loading activity…
          </div>
        ) : jobs.data?.length ? (
          <div className="divide-y">
            {jobs.data.map((job) => (
              <div
                key={job.id}
                className="flex flex-wrap items-center gap-3 px-4 py-4 sm:px-5"
              >
                <span
                  className={`grid size-9 shrink-0 place-items-center rounded-lg ${job.status === "completed" ? "bg-emerald-500/10 text-emerald-500" : "bg-red-500/10 text-red-400"}`}
                >
                  {job.status === "completed" ? (
                    <CheckCircle2 size={17} />
                  ) : (
                    <XCircle size={17} />
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">
                    {String(
                      job.payload.title ??
                        (job.operation === "convert"
                          ? "Audio conversion"
                          : "Audio acquisition")
                    )}
                  </p>
                  <p className="mt-1 truncate text-[11px] text-muted-foreground">
                    {job.errorMessage ??
                      `${job.status} · ${job.outputFormat.toUpperCase()} · ${new Date(job.completedAt ?? job.updatedAt).toLocaleString()}`}
                  </p>
                </div>
                {job.status !== "completed" && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => void action(job.id, "retry")}
                  >
                    <RotateCcw size={14} />
                    Retry
                  </Button>
                )}
                <button
                  aria-label="Remove from history"
                  onClick={() => void action(job.id, "remove")}
                  className="rounded-md p-2 text-muted-foreground hover:bg-muted hover:text-destructive"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
          </div>
        ) : (
          <div className="p-5">
            <EmptyState
              icon={Clock3}
              title="No activity yet"
              description="Completed and failed jobs will be listed here."
            />
          </div>
        )}
      </div>
    </div>
  )
}
