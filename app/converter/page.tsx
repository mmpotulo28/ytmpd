"use client"

import { useRef, useState, type DragEvent } from "react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import {
  AudioLines,
  CheckCircle2,
  FileAudio,
  FileVideo2,
  LoaderCircle,
  Music2,
  Settings2,
  Upload,
} from "lucide-react"
import { toast } from "sonner"
import { PageHeader } from "@/components/shared/page-header"
import { EmptyState } from "@/components/shared/empty-state"
import { Button } from "@/components/ui/button"
import { apiRequest } from "@/lib/api-client"

type Job = {
  id: string
  operation: string
  status: string
  stage: string
  progress: number
  outputFormat: string
  payload: Record<string, unknown>
}
type Track = {
  id: string
  title: string
  artist: string
  mediaFiles: Array<{ id: string; isMissing: boolean }>
}
const formats = ["mp3", "m4a", "aac", "wav", "flac", "opus"]
const qualities = [128, 192, 256, 320]

export default function ConverterPage() {
  const [format, setFormat] = useState("mp3")
  const [quality, setQuality] = useState(320)
  const [busy, setBusy] = useState(false)
  const [dragging, setDragging] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const client = useQueryClient()
  const library = useQuery({
    queryKey: ["converter-library"],
    queryFn: () => apiRequest<{ items: Track[] }>("/api/library?limit=100"),
  })
  const jobs = useQuery({
    queryKey: ["converter-jobs"],
    queryFn: () => apiRequest<Job[]>("/api/downloads?status=all&limit=250"),
    refetchInterval: 3000,
  })
  const conversions =
    jobs.data?.filter((job) => job.operation === "convert") ?? []

  async function convertFiles(files: FileList | File[]) {
    const selected = Array.from(files)
    if (!selected.length) return
    setBusy(true)
    let accepted = 0
    for (const file of selected) {
      try {
        await apiRequest("/api/converter", {
          method: "POST",
          body: file,
          headers: {
            "x-file-name": encodeURIComponent(file.name),
            "x-output-format": format,
            "x-output-quality": String(quality),
          },
        })
        accepted++
      } catch (error) {
        toast.error(
          `${file.name}: ${error instanceof Error ? error.message : "Could not queue file"}`
        )
      }
    }
    if (accepted) {
      toast.success(
        `${accepted} ${accepted === 1 ? "file" : "files"} added to the conversion queue`
      )
      void client.invalidateQueries({ queryKey: ["converter-jobs"] })
    }
    setBusy(false)
    if (input.current) input.current.value = ""
  }
  async function convertLibrary(mediaFileId: string) {
    try {
      await apiRequest("/api/converter", {
        method: "POST",
        body: JSON.stringify({
          mediaFileId,
          outputFormat: format,
          outputQuality: quality,
        }),
        headers: { "content-type": "application/json" },
      })
      toast.success("Conversion queued")
      void client.invalidateQueries({ queryKey: ["converter-jobs"] })
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not queue conversion"
      )
    }
  }
  function onDrop(event: DragEvent) {
    event.preventDefault()
    setDragging(false)
    void convertFiles(event.dataTransfer.files)
  }

  return (
    <div className="mx-auto max-w-[1400px] px-5 py-7 sm:px-8 sm:py-9">
      <PageHeader
        eyebrow="Local processing"
        title="Audio Converter"
        description="Convert audio or extract audio from video files you are authorized to process. Originals are preserved."
      />
      <div className="mb-5 grid gap-4 xl:grid-cols-[1fr_300px]">
        <button
          type="button"
          onClick={() => input.current?.click()}
          onDragOver={(event) => {
            event.preventDefault()
            setDragging(true)
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
          className={`flex min-h-60 flex-col items-center justify-center rounded-2xl border border-dashed px-6 text-center transition-colors ${dragging ? "border-primary bg-primary/5" : "bg-card hover:border-primary/50"}`}
        >
          <input
            ref={input}
            type="file"
            multiple
            accept="audio/*,video/mp4,video/webm,.mp4,.webm,.wav,.flac,.opus"
            className="sr-only"
            onChange={(event) => void convertFiles(event.target.files ?? [])}
          />
          <span className="mb-4 grid size-12 place-items-center rounded-2xl bg-accent text-accent-foreground">
            {busy ? (
              <LoaderCircle size={21} className="animate-spin" />
            ) : (
              <Upload size={21} />
            )}
          </span>
          <p className="text-sm font-semibold">
            Drop files here or browse your device
          </p>
          <p className="mt-1.5 text-xs text-muted-foreground">
            MP3, MP4, M4A, AAC, WAV, FLAC, OGG, Opus, WebM · max 1 GB
          </p>
          <span className="mt-4 rounded-lg border px-3 py-1.5 text-[11px] text-muted-foreground">
            Choose files
          </span>
        </button>
        <section className="rounded-2xl border bg-card p-5">
          <div className="mb-4 flex items-center gap-2">
            <Settings2 size={16} className="text-primary" />
            <h3 className="text-sm font-semibold">Output settings</h3>
          </div>
          <label className="block text-xs font-medium">
            Format
            <select
              value={format}
              onChange={(event) => setFormat(event.target.value)}
              className="mt-1.5 h-10 w-full rounded-lg border bg-background px-3 text-sm"
            >
              <option value="mp3">MP3</option>
              <option value="m4a">M4A</option>
              <option value="aac">AAC</option>
              <option value="wav">WAV</option>
              <option value="flac">FLAC</option>
              <option value="opus">Opus</option>
            </select>
          </label>
          <label className="mt-4 block text-xs font-medium">
            Bitrate
            <select
              value={quality}
              onChange={(event) => setQuality(Number(event.target.value))}
              disabled={["wav", "flac"].includes(format)}
              className="mt-1.5 h-10 w-full rounded-lg border bg-background px-3 text-sm disabled:opacity-50"
            >
              {qualities.map((item) => (
                <option value={item} key={item}>
                  {item} kbps
                </option>
              ))}
            </select>
          </label>
          <div className="mt-5 rounded-lg bg-muted/60 p-3 text-[11px] leading-5 text-muted-foreground">
            FFmpeg is used locally. WaveVault writes a new file and keeps the
            source intact.
          </div>
        </section>
      </div>
      <section className="mb-5 rounded-2xl border bg-card">
        <div className="flex items-center justify-between border-b px-5 py-4">
          <div>
            <h3 className="text-sm font-semibold">Conversion queue</h3>
            <p className="mt-1 text-xs text-muted-foreground">
              Jobs continue while the local server is running.
            </p>
          </div>
          <span className="text-xs text-muted-foreground">
            {conversions.length} jobs
          </span>
        </div>
        {conversions.length ? (
          <div className="divide-y">
            {conversions.map((job) => (
              <div key={job.id} className="flex items-center gap-3 px-5 py-3">
                <span className="grid size-8 place-items-center rounded-lg bg-muted text-primary">
                  {job.status === "completed" ? (
                    <CheckCircle2 size={15} />
                  ) : job.operation === "convert" ? (
                    <AudioLines size={15} />
                  ) : (
                    <FileAudio size={15} />
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-medium">
                    {String(job.payload.title ?? "Audio file")}
                  </p>
                  <p className="mt-0.5 text-[10px] text-muted-foreground capitalize">
                    {job.stage} · {job.outputFormat.toUpperCase()}
                  </p>
                </div>
                <div className="w-24">
                  <div className="h-1 overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full bg-primary"
                      style={{ width: `${job.progress}%` }}
                    />
                  </div>
                </div>
                <span className="w-9 text-right text-[10px] text-muted-foreground tabular-nums">
                  {Math.round(job.progress)}%
                </span>
              </div>
            ))}
          </div>
        ) : (
          <div className="p-5">
            <EmptyState
              icon={FileAudio}
              title="No conversion jobs"
              description="Choose a file above or convert a track already in your library."
            />
          </div>
        )}
      </section>
      <section className="rounded-2xl border bg-card">
        <div className="border-b px-5 py-4">
          <h3 className="text-sm font-semibold">Convert from your library</h3>
          <p className="mt-1 text-xs text-muted-foreground">
            Create a new format alongside the original file.
          </p>
        </div>
        {library.data?.items.length ? (
          <div className="divide-y">
            {library.data.items.map((track) => (
              <div key={track.id} className="flex items-center gap-3 px-5 py-3">
                <span className="grid size-8 place-items-center rounded-lg bg-muted">
                  <Music2 size={14} className="text-muted-foreground" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-medium">{track.title}</p>
                  <p className="truncate text-[10px] text-muted-foreground">
                    {track.artist}
                  </p>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={!track.mediaFiles.find((media) => !media.isMissing)}
                  onClick={() => {
                    const media = track.mediaFiles.find(
                      (item) => !item.isMissing
                    )
                    if (media) void convertLibrary(media.id)
                  }}
                >
                  <AudioLines size={14} />
                  Convert
                </Button>
              </div>
            ))}
          </div>
        ) : (
          <div className="p-5 text-xs text-muted-foreground">
            Your library is empty. Import a local audio file to begin.
          </div>
        )}
      </section>
    </div>
  )
}
