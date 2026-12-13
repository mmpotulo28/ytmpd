"use client"

import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { useEffect, useMemo, useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { useTheme } from "next-themes"
import {
  Activity,
  AudioLines,
  ChevronLeft,
  Command,
  Disc3,
  Download,
  FolderMusic,
  HardDrive,
  History,
  Home,
  ListMusic,
  Menu,
  Moon,
  Music2,
  Search,
  Settings,
  Sun,
  X,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { MusicPlayer } from "@/components/player/music-player"
import { apiRequest } from "@/lib/api-client"

type Stats = {
  tracks: number
  playlists: number
  activeDownloads: number
  storageBytes: number
}
type Playlist = { id: string; name: string }

const navigation = [
  { href: "/", label: "Overview", icon: Home },
  { href: "/downloads", label: "Downloads", icon: Download },
  { href: "/library", label: "Music Library", icon: FolderMusic },
  { href: "/playlists", label: "Playlists", icon: ListMusic },
  { href: "/converter", label: "Audio Converter", icon: AudioLines },
  { href: "/history", label: "History", icon: History },
]

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`
  const units = ["KB", "MB", "GB", "TB"]
  let value = bytes / 1024
  let index = 0
  while (value >= 1024 && index < units.length - 1) {
    value /= 1024
    index++
  }
  return `${value.toFixed(1)} ${units[index]}`
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const router = useRouter()
  const { resolvedTheme, setTheme } = useTheme()
  const [collapsed, setCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [search, setSearch] = useState("")
  const stats = useQuery({
    queryKey: ["system-stats"],
    queryFn: () => apiRequest<Stats>("/api/system/stats"),
    refetchInterval: 20_000,
  })
  const playlists = useQuery({
    queryKey: ["playlists-mini"],
    queryFn: () => apiRequest<Playlist[]>("/api/playlists"),
    refetchInterval: 60_000,
  })

  const pageTitle = useMemo(
    () =>
      navigation.find((item) => item.href === pathname)?.label ??
      (pathname.startsWith("/playlists/")
        ? "Playlist"
        : pathname.startsWith("/library/")
          ? "Music Library"
          : pathname === "/settings"
            ? "Settings"
            : "WaveVault"),
    [pathname]
  )

  useEffect(() => {
    const keydown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault()
        setPaletteOpen((open) => !open)
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "f") {
        event.preventDefault()
        document.getElementById("global-search")?.focus()
      }
      if (event.key === "Escape") {
        setPaletteOpen(false)
        setMobileOpen(false)
      }
    }
    window.addEventListener("keydown", keydown)
    return () => window.removeEventListener("keydown", keydown)
  }, [])

  function submitSearch(event: React.FormEvent) {
    event.preventDefault()
    const value = search.trim()
    if (!value) return
    router.push(`/library?q=${encodeURIComponent(value)}`)
    setMobileOpen(false)
  }

  const sidebar = (
    <aside
      className={`flex h-full shrink-0 flex-col border-r bg-[var(--sidebar)] transition-[width] duration-200 ${collapsed ? "w-[76px]" : "w-[248px]"}`}
    >
      <div
        className={`flex h-[68px] items-center border-b px-4 ${collapsed ? "justify-center" : "justify-between"}`}
      >
        <Link
          href="/"
          aria-label="WaveVault home"
          className="flex items-center gap-3 overflow-hidden"
        >
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground">
            <AudioLines size={20} strokeWidth={2.4} />
          </span>
          {!collapsed && (
            <span>
              <span className="block text-[15px] font-semibold tracking-tight">
                WaveVault
              </span>
              <span className="block text-[10px] tracking-[0.19em] text-muted-foreground uppercase">
                Local music
              </span>
            </span>
          )}
        </Link>
        {!collapsed && (
          <button
            aria-label="Collapse sidebar"
            onClick={() => setCollapsed(true)}
            className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <ChevronLeft size={16} />
          </button>
        )}
      </div>
      {collapsed && (
        <button
          aria-label="Expand sidebar"
          onClick={() => setCollapsed(false)}
          className="mx-auto mt-3 rounded-md p-2 text-muted-foreground hover:bg-muted"
        >
          <Menu size={16} />
        </button>
      )}
      <nav aria-label="Main navigation" className="space-y-1 px-3 py-5">
        {!collapsed && (
          <p className="mb-2 px-3 text-[10px] font-semibold tracking-[0.17em] text-muted-foreground uppercase">
            Workspace
          </p>
        )}
        {navigation.map(({ href, label, icon: Icon }) => {
          const active =
            pathname === href ||
            (href !== "/" && pathname.startsWith(`${href}/`))
          return (
            <Link
              key={href}
              href={href}
              title={collapsed ? label : undefined}
              onClick={() => setMobileOpen(false)}
              className={`flex h-10 items-center gap-3 rounded-lg px-3 text-[13px] transition-colors ${active ? "bg-accent font-medium text-accent-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground"} ${collapsed ? "justify-center px-0" : ""}`}
            >
              <Icon size={17} strokeWidth={1.8} />
              {!collapsed && <span className="flex-1">{label}</span>}
              {!collapsed &&
                label === "Downloads" &&
                (stats.data?.activeDownloads ?? 0) > 0 && (
                  <span className="rounded-full bg-primary px-1.5 py-0.5 text-[10px] font-semibold text-primary-foreground">
                    {stats.data?.activeDownloads}
                  </span>
                )}
            </Link>
          )
        })}
      </nav>
      {!collapsed && (
        <div className="px-3">
          <div className="mb-2 flex items-center justify-between px-3">
            <p className="text-[10px] font-semibold tracking-[0.17em] text-muted-foreground uppercase">
              Recent playlists
            </p>
            <Link
              href="/playlists"
              aria-label="All playlists"
              className="text-xs text-muted-foreground hover:text-foreground"
            >
              All
            </Link>
          </div>
          <div className="space-y-1">
            {playlists.data?.slice(0, 4).map((playlist) => (
              <Link
                key={playlist.id}
                href={`/playlists/${playlist.id}`}
                onClick={() => setMobileOpen(false)}
                className="flex h-9 items-center gap-3 rounded-lg px-3 text-xs text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <Disc3 size={15} />
                <span className="truncate">{playlist.name}</span>
              </Link>
            ))}
            {!playlists.data?.length && (
              <p className="px-3 py-2 text-xs text-muted-foreground">
                No playlists yet
              </p>
            )}
          </div>
        </div>
      )}
      <div className="mt-auto p-3">
        {!collapsed && (
          <div className="mb-3 rounded-xl border bg-card/70 p-3">
            <div className="mb-2 flex items-center gap-2">
              <HardDrive size={14} className="text-primary" />
              <span className="text-xs font-medium">Library storage</span>
              <span className="ml-auto text-[10px] text-muted-foreground">
                Local
              </span>
            </div>
            <div className="mb-1.5 h-1 overflow-hidden rounded-full bg-muted">
              <div className="h-full w-[4%] rounded-full bg-primary" />
            </div>
            <p className="text-[10px] text-muted-foreground">
              {formatBytes(stats.data?.storageBytes ?? 0)} used ·{" "}
              {stats.data?.tracks ?? 0} tracks
            </p>
          </div>
        )}
        <Link
          href="/settings"
          title={collapsed ? "Settings" : undefined}
          className={`flex h-10 items-center gap-3 rounded-lg px-3 text-[13px] text-muted-foreground hover:bg-muted hover:text-foreground ${pathname === "/settings" ? "bg-accent text-accent-foreground" : ""} ${collapsed ? "justify-center px-0" : ""}`}
        >
          <Settings size={17} />
          {!collapsed && <span>Settings</span>}
        </Link>
        {!collapsed && (
          <div className="mt-3 flex items-center gap-2 px-3 text-[10px] text-muted-foreground">
            <span className="size-1.5 rounded-full bg-emerald-500" />
            WaveVault is running locally
            <Link
              href="/settings"
              aria-label="System diagnostics"
              className="ml-auto"
            >
              <Activity size={13} />
            </Link>
          </div>
        )}
      </div>
    </aside>
  )

  return (
    <div className="flex h-screen min-h-[620px] overflow-hidden bg-background">
      <div className="hidden md:block">{sidebar}</div>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden">
          <button
            aria-label="Close menu"
            onClick={() => setMobileOpen(false)}
            className="absolute inset-0 bg-black/60"
          />{" "}
          <div className="relative h-full w-[280px]">
            {sidebar}
            <button
              aria-label="Close navigation"
              onClick={() => setMobileOpen(false)}
              className="absolute top-5 right-3 rounded-md p-1 text-muted-foreground"
            >
              <X size={17} />
            </button>
          </div>
        </div>
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="z-20 flex h-[68px] shrink-0 items-center gap-4 border-b bg-background/90 px-4 backdrop-blur-xl md:px-7">
          <button
            aria-label="Open navigation"
            onClick={() => setMobileOpen(true)}
            className="rounded-md p-2 text-muted-foreground hover:bg-muted md:hidden"
          >
            <Menu size={18} />
          </button>
          <div className="hidden min-w-[120px] sm:block">
            <h1 className="text-sm font-semibold">{pageTitle}</h1>
            <p className="mt-0.5 text-[10px] text-muted-foreground">
              Your collection, on your device
            </p>
          </div>
          <form
            onSubmit={submitSearch}
            className="relative mx-auto w-full max-w-[460px]"
          >
            <Search
              size={15}
              className="absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground"
            />
            <input
              id="global-search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search tracks, artists, playlists…"
              className="h-9 w-full rounded-lg border bg-card pr-16 pl-9 text-xs outline-none placeholder:text-muted-foreground/80 focus:border-primary/70"
            />
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              className="absolute top-1/2 right-2 -translate-y-1/2 rounded border px-1.5 py-0.5 text-[9px] text-muted-foreground"
            >
              <Command size={10} className="mr-1 inline" />K
            </button>
          </form>
          <div className="flex items-center gap-1">
            <Link
              href="/downloads"
              aria-label="Download activity"
              className="relative rounded-lg p-2 text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <Activity size={17} />
              {(stats.data?.activeDownloads ?? 0) > 0 && (
                <span className="absolute top-1.5 right-1.5 size-1.5 rounded-full bg-primary" />
              )}
            </Link>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Toggle light or dark theme"
              onClick={() =>
                setTheme(resolvedTheme === "dark" ? "light" : "dark")
              }
            >
              {resolvedTheme === "dark" ? (
                <Sun size={16} />
              ) : (
                <Moon size={16} />
              )}
            </Button>
          </div>
        </header>
        <main className="min-h-0 flex-1 overflow-y-auto pb-24">{children}</main>
        <MusicPlayer />
      </div>
      {paletteOpen && (
        <div
          role="presentation"
          className="fixed inset-0 z-[60] grid place-items-start bg-black/55 px-4 pt-[18vh] backdrop-blur-sm"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setPaletteOpen(false)
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Command palette"
            className="w-full max-w-lg overflow-hidden rounded-2xl border bg-card shadow-2xl"
          >
            <div className="flex items-center gap-3 border-b px-4">
              <Search size={17} className="text-muted-foreground" />
              <input
                autoFocus
                placeholder="Go to a page…"
                className="h-12 flex-1 bg-transparent text-sm outline-none"
                onChange={(event) => setSearch(event.target.value)}
                value={search}
              />
              <button
                onClick={() => setPaletteOpen(false)}
                className="rounded border px-1.5 py-0.5 text-[10px] text-muted-foreground"
              >
                Esc
              </button>
            </div>
            <div className="p-2">
              {navigation
                .concat([
                  { href: "/settings", label: "Settings", icon: Settings },
                ])
                .filter((item) =>
                  item.label.toLowerCase().includes(search.toLowerCase())
                )
                .map(({ href, label, icon: Icon }) => (
                  <button
                    key={href}
                    onClick={() => {
                      setPaletteOpen(false)
                      setSearch("")
                      router.push(href)
                    }}
                    className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm hover:bg-muted"
                  >
                    <Icon size={16} className="text-muted-foreground" />
                    {label}
                    <span className="ml-auto text-[10px] text-muted-foreground">
                      Open page
                    </span>
                  </button>
                ))}
            </div>
            <div className="border-t px-4 py-2 text-[10px] text-muted-foreground">
              WaveVault command palette · Ctrl K
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
