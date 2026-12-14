"use client"

import { useState } from "react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import {
  CheckCircle2,
  CircleAlert,
  FolderCog,
  HardDrive,
  Info,
  KeyRound,
  LoaderCircle,
  Save,
  Settings2,
  ShieldCheck,
  Wrench,
} from "lucide-react"
import { useTheme } from "next-themes"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { PageHeader } from "@/components/shared/page-header"
import { apiMutation, apiRequest } from "@/lib/api-client"

type Settings = {
  theme?: "dark" | "light" | "system"
  defaultAudioFormat?: string
  defaultAudioBitrate?: number
  maxConcurrentDownloads?: number
  maxConcurrentConversions?: number
  maxRetries?: number
  musicDirectory?: string
  outputTemplate?: string
  duplicatePolicy?: string
  acquisitionDomains?: string[]
}
type Dependencies = {
  node: string
  sqlite: string
  youtubeMetadata: boolean
  ffmpeg: { available: boolean; version?: string }
  ffprobe: { available: boolean; version?: string }
  ytDlp: { available: boolean; optional?: boolean; version?: string }
}
type Storage = {
  usedBytes: number
  freeBytes: number
  totalBytes: number
  rootName: string
}
const inputClass =
  "mt-1.5 h-10 w-full rounded-lg border bg-background px-3 text-sm outline-none focus:border-primary"

export default function SettingsPage() {
  const [draft, setDraft] = useState<Settings | null>(null)
  const [domainList, setDomainList] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const { setTheme } = useTheme()
  const client = useQueryClient()
  const settings = useQuery({
    queryKey: ["settings"],
    queryFn: () => apiRequest<Settings>("/api/settings"),
  })
  const dependencies = useQuery({
    queryKey: ["system-dependencies"],
    queryFn: () => apiRequest<Dependencies>("/api/system/dependencies"),
  })
  const storage = useQuery({
    queryKey: ["system-storage"],
    queryFn: () => apiRequest<Storage>("/api/system/storage"),
  })
  const currentDraft: Settings = { ...settings.data, ...draft }
  const currentDomainList =
    domainList ?? currentDraft.acquisitionDomains?.join(", ") ?? ""

  function update<K extends keyof Settings>(key: K, value: Settings[K]) {
    setDraft((current) => ({ ...settings.data, ...current, [key]: value }))
  }
  async function save(event: React.FormEvent) {
    event.preventDefault()
    setSaving(true)
    const value = {
      ...currentDraft,
      acquisitionDomains: currentDomainList
        .split(",")
        .map((item) => item.trim().toLowerCase())
        .filter(Boolean),
    }
    try {
      await apiMutation("/api/settings", "PATCH", value)
      if (value.theme) setTheme(value.theme)
      toast.success("Settings saved")
      await client.invalidateQueries({ queryKey: ["settings"] })
      await client.invalidateQueries({ queryKey: ["system-storage"] })
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not save settings"
      )
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="mx-auto max-w-5xl px-5 py-7 sm:px-8 sm:py-9">
      <PageHeader
        eyebrow="Preferences and diagnostics"
        title="Settings"
        description="Configure local storage, audio output, and permitted source integrations."
      />
      <form onSubmit={(event) => void save(event)} className="space-y-5">
        <section className="rounded-2xl border bg-card">
          <div className="flex items-center gap-3 border-b px-5 py-4">
            <Settings2 size={17} className="text-primary" />
            <div>
              <h3 className="text-sm font-semibold">General</h3>
              <p className="mt-1 text-xs text-muted-foreground">
                Theme and local defaults
              </p>
            </div>
          </div>
          <div className="grid gap-4 p-5 sm:grid-cols-2">
            <label className="text-xs font-medium">
              Theme
              <select
                className={inputClass}
                value={currentDraft.theme ?? "dark"}
                onChange={(event) =>
                  update("theme", event.target.value as Settings["theme"])
                }
              >
                <option value="dark">Dark</option>
                <option value="light">Light</option>
                <option value="system">System</option>
              </select>
            </label>
            <label className="text-xs font-medium">
              Default audio format
              <select
                className={inputClass}
                value={currentDraft.defaultAudioFormat ?? "mp3"}
                onChange={(event) =>
                  update("defaultAudioFormat", event.target.value)
                }
              >
                {["mp3", "m4a", "aac", "wav", "flac", "opus"].map((format) => (
                  <option key={format}>{format}</option>
                ))}
              </select>
            </label>
            <label className="text-xs font-medium">
              Default bitrate
              <select
                className={inputClass}
                value={currentDraft.defaultAudioBitrate ?? 320}
                onChange={(event) =>
                  update("defaultAudioBitrate", Number(event.target.value))
                }
              >
                {[128, 192, 256, 320].map((rate) => (
                  <option key={rate} value={rate}>
                    {rate} kbps
                  </option>
                ))}
              </select>
            </label>
            <label className="text-xs font-medium">
              Duplicate handling
              <select
                className={inputClass}
                value={currentDraft.duplicatePolicy ?? "preserve"}
                onChange={(event) =>
                  update("duplicatePolicy", event.target.value)
                }
              >
                <option value="preserve">Preserve existing files</option>
                <option value="skip">Skip exact duplicates</option>
                <option value="keep-both">Keep both</option>
              </select>
            </label>
          </div>
        </section>
        <section className="rounded-2xl border bg-card">
          <div className="flex items-center gap-3 border-b px-5 py-4">
            <Wrench size={17} className="text-primary" />
            <div>
              <h3 className="text-sm font-semibold">Processing</h3>
              <p className="mt-1 text-xs text-muted-foreground">
                Resource limits for local jobs
              </p>
            </div>
          </div>
          <div className="grid gap-4 p-5 sm:grid-cols-3">
            <label className="text-xs font-medium">
              Concurrent downloads
              <input
                type="number"
                min={1}
                max={8}
                className={inputClass}
                value={currentDraft.maxConcurrentDownloads ?? 3}
                onChange={(event) =>
                  update("maxConcurrentDownloads", Number(event.target.value))
                }
              />
            </label>
            <label className="text-xs font-medium">
              Concurrent conversions
              <input
                type="number"
                min={1}
                max={4}
                className={inputClass}
                value={currentDraft.maxConcurrentConversions ?? 1}
                onChange={(event) =>
                  update("maxConcurrentConversions", Number(event.target.value))
                }
              />
            </label>
            <label className="text-xs font-medium">
              Maximum retries
              <input
                type="number"
                min={0}
                max={10}
                className={inputClass}
                value={currentDraft.maxRetries ?? 3}
                onChange={(event) =>
                  update("maxRetries", Number(event.target.value))
                }
              />
            </label>
          </div>
        </section>
        <section className="rounded-2xl border bg-card">
          <div className="flex items-center gap-3 border-b px-5 py-4">
            <FolderCog size={17} className="text-primary" />
            <div>
              <h3 className="text-sm font-semibold">Storage and naming</h3>
              <p className="mt-1 text-xs text-muted-foreground">
                WaveVault stores paths locally and restricts file operations to
                configured roots.
              </p>
            </div>
          </div>
          <div className="grid gap-4 p-5 sm:grid-cols-2">
            <label className="text-xs font-medium sm:col-span-2">
              Music directory
              <input
                className={inputClass}
                value={currentDraft.musicDirectory ?? ""}
                onChange={(event) =>
                  update("musicDirectory", event.target.value)
                }
                placeholder="C:\\Music\\WaveVault"
              />
              <span className="mt-1 block font-normal text-muted-foreground">
                Changes the default destination. Existing library roots remain
                registered.
              </span>
            </label>
            <label className="text-xs font-medium sm:col-span-2">
              File name template
              <input
                className={inputClass}
                value={currentDraft.outputTemplate ?? "{artist} - {title}"}
                onChange={(event) =>
                  update("outputTemplate", event.target.value)
                }
              />
              <span className="mt-1 block font-normal text-muted-foreground">
                Available values: artist, title, album, year, trackNumber
              </span>
            </label>
            <div className="flex items-center gap-3 rounded-xl bg-muted/50 p-3 sm:col-span-2">
              <HardDrive size={17} className="text-primary" />
              <div className="text-xs">
                <p className="font-medium">
                  {storage.data?.rootName ?? "Music Library"}
                </p>
                <p className="mt-1 text-muted-foreground">
                  {formatBytes(storage.data?.usedBytes ?? 0)} used ·{" "}
                  {formatBytes(storage.data?.freeBytes ?? 0)} free on this
                  volume
                </p>
              </div>
            </div>
          </div>
        </section>
        <section className="rounded-2xl border bg-card">
          <div className="flex items-center gap-3 border-b px-5 py-4">
            <ShieldCheck size={17} className="text-primary" />
            <div>
              <h3 className="text-sm font-semibold">Acquisition permissions</h3>
              <p className="mt-1 text-xs text-muted-foreground">
                Metadata providers remain separate from media acquisition.
              </p>
            </div>
          </div>
          <div className="space-y-3 p-5">
            <label className="block text-xs font-medium">
              yt-dlp enabled domains
              <input
                className={inputClass}
                value={currentDomainList}
                onChange={(event) => setDomainList(event.target.value)}
                placeholder="permitted-source.example, another.example"
              />
              <span className="mt-1 block leading-5 font-normal text-muted-foreground">
                yt-dlp is disabled unless you list a domain here and confirm
                your rights for each job. No cookies, login, DRM bypass, or
                subscription access are used.
              </span>
            </label>
            <div className="flex items-start gap-2 rounded-xl border border-primary/20 bg-primary/5 p-3 text-[11px] leading-5 text-muted-foreground">
              <KeyRound size={14} className="mt-0.5 shrink-0 text-primary" />
              <span>
                YouTube Data API key status:{" "}
                <strong className="font-medium text-foreground">
                  {dependencies.data?.youtubeMetadata
                    ? "configured"
                    : "not configured"}
                </strong>
                . Store the key in `.env.local`; it is never returned by the
                API.
              </span>
            </div>
          </div>
        </section>
        <Button type="submit" disabled={saving || settings.isLoading}>
          {saving ? (
            <LoaderCircle className="animate-spin" />
          ) : (
            <Save size={15} />
          )}
          Save settings
        </Button>
      </form>
      <section className="mt-7 rounded-2xl border bg-card">
        <div className="flex items-center gap-3 border-b px-5 py-4">
          <Info size={17} className="text-primary" />
          <div>
            <h3 className="text-sm font-semibold">System diagnostics</h3>
            <p className="mt-1 text-xs text-muted-foreground">
              Runtime versions and media tools available to the local server
            </p>
          </div>
        </div>
        <div className="grid gap-2 p-4 sm:grid-cols-2">
          {[
            {
              name: "Node.js",
              available: true,
              version: dependencies.data?.node,
            },
            {
              name: "SQLite",
              available: true,
              version: dependencies.data?.sqlite,
            },
            { name: "FFmpeg", ...dependencies.data?.ffmpeg },
            { name: "FFprobe", ...dependencies.data?.ffprobe },
            { name: "yt-dlp", ...dependencies.data?.ytDlp },
          ].map((item) => (
            <div
              key={item.name}
              className="flex items-center gap-3 rounded-xl border p-3"
            >
              <span
                className={
                  item.available ? "text-emerald-500" : "text-amber-500"
                }
              >
                {item.available ? (
                  <CheckCircle2 size={16} />
                ) : (
                  <CircleAlert size={16} />
                )}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-medium">{item.name}</p>
                <p className="truncate text-[10px] text-muted-foreground">
                  {item.version ??
                    (item.available
                      ? "Available"
                      : item.optional
                        ? "Optional · not installed"
                        : "Not detected")}
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  )
}

function formatBytes(value: number) {
  if (value < 1024) return `${value} B`
  const units = ["KB", "MB", "GB", "TB"]
  let size = value / 1024,
    index = 0
  while (size >= 1024 && index < units.length - 1) {
    size /= 1024
    index++
  }
  return `${size.toFixed(1)} ${units[index]}`
}
