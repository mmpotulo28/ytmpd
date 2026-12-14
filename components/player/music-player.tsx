"use client"

import Image from "next/image"
import { useEffect, useRef, useState } from "react"
import {
  Heart,
  ListMusic,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
} from "lucide-react"
import { toast } from "sonner"
import { apiMutation } from "@/lib/api-client"
import { usePlayer } from "@/components/player/store"

function time(value: number) {
  if (!Number.isFinite(value)) return "0:00"
  const seconds = Math.floor(value)
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`
}

function isTyping(target: EventTarget | null) {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable ||
      ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))
  )
}

export function MusicPlayer() {
  const audio = useRef<HTMLAudioElement>(null)
  const [queueOpen, setQueueOpen] = useState(false)
  const current = usePlayer((state) => state.current)
  const playing = usePlayer((state) => state.playing)
  const currentTime = usePlayer((state) => state.currentTime)
  const duration = usePlayer((state) => state.duration)
  const volume = usePlayer((state) => state.volume)
  const muted = usePlayer((state) => state.muted)
  const shuffle = usePlayer((state) => state.shuffle)
  const repeat = usePlayer((state) => state.repeat)
  const queue = usePlayer((state) => state.queue)
  const setPlaying = usePlayer((state) => state.setPlaying)

  useEffect(() => {
    const element = audio.current
    if (!element) return
    if (current) {
      element.src = `/api/media/${current.mediaFileId}/stream`
      element.load()
      if (playing)
        void element.play().catch(() => {
          setPlaying(false)
          toast.error("This track could not be played.")
        })
    } else element.removeAttribute("src")
  }, [current, current?.mediaFileId, playing, setPlaying])

  useEffect(() => {
    const element = audio.current
    if (!element) return
    if (playing && current)
      void element.play().catch(() => {
        setPlaying(false)
        toast.error("This track could not be played.")
      })
    else element.pause()
  }, [playing, current, setPlaying])

  useEffect(() => {
    if (audio.current) audio.current.volume = muted ? 0 : volume
  }, [volume, muted])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (isTyping(event.target) || event.altKey) return
      if ((event.ctrlKey || event.metaKey) && event.key === "ArrowRight") {
        event.preventDefault()
        usePlayer.getState().next()
        return
      }
      if ((event.ctrlKey || event.metaKey) && event.key === "ArrowLeft") {
        event.preventDefault()
        usePlayer.getState().previous()
        return
      }
      if (event.metaKey || event.ctrlKey) return
      if (event.code === "Space") {
        event.preventDefault()
        usePlayer.getState().toggle()
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [])

  async function favourite() {
    if (!current) return
    try {
      await apiMutation(`/api/library/${current.id}/favourite`, "POST")
      toast.success("Favourite updated")
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not update favourite"
      )
    }
  }

  const artwork = current?.artworkId
    ? `/api/media/${current.artworkId}/artwork`
    : undefined
  return (
    <>
      <audio
        ref={audio}
        preload="metadata"
        onTimeUpdate={(event) =>
          usePlayer.getState().setTime(event.currentTarget.currentTime)
        }
        onDurationChange={(event) =>
          usePlayer.getState().setDuration(event.currentTarget.duration)
        }
        onEnded={() => {
          if (current)
            void apiMutation(`/api/library/${current.id}/playback`, "POST", {
              playedDuration: duration,
            })
          usePlayer.getState().next(true)
        }}
        onError={() => current && setPlaying(false)}
      />
      {queueOpen && (
        <div className="fixed right-5 bottom-[82px] z-40 w-80 rounded-2xl border bg-card p-4 shadow-2xl">
          <div className="mb-3 flex items-center justify-between">
            <p className="text-sm font-semibold">Playback queue</p>
            <button
              className="text-xs text-muted-foreground hover:text-foreground"
              onClick={() => setQueueOpen(false)}
            >
              Close
            </button>
          </div>
          <div className="max-h-72 space-y-1 overflow-y-auto">
            {queue.map((track, index) => (
              <button
                key={`${track.mediaFileId}-${index}`}
                onClick={() => usePlayer.getState().playTrack(track, queue)}
                className="flex w-full gap-3 rounded-lg px-2 py-2 text-left hover:bg-muted"
              >
                <span className="w-5 text-xs text-muted-foreground">
                  {index + 1}
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-sm">{track.title}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {track.artist}
                  </span>
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
      <footer className="fixed inset-x-0 bottom-0 z-30 border-t bg-card/95 backdrop-blur-xl">
        <div className="grid h-[76px] grid-cols-[1fr_1.4fr_1fr] items-center gap-4 px-4 md:px-7">
          <div className="flex min-w-0 items-center gap-3">
            {current ? (
              <Image
                src={artwork ?? "/artwork-fallback.svg"}
                alt=""
                width={44}
                height={44}
                unoptimized
                className="size-11 rounded-md bg-muted object-cover"
              />
            ) : (
              <div className="grid size-11 place-items-center rounded-md bg-muted text-primary">
                <ListMusic size={19} />
              </div>
            )}
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">
                {current?.title ?? "Nothing playing"}
              </p>
              <p className="truncate text-xs text-muted-foreground">
                {current?.artist ?? "Choose a track from your library"}
              </p>
            </div>
            <button
              aria-label="Favourite track"
              disabled={!current}
              onClick={() => void favourite()}
              className="ml-1 hidden text-muted-foreground hover:text-primary sm:block"
            >
              <Heart size={16} />
            </button>
          </div>
          <div className="mx-auto flex w-full max-w-xl flex-col items-center gap-1">
            <div className="flex items-center gap-5 text-muted-foreground">
              <button
                title="Shuffle"
                aria-pressed={shuffle}
                onClick={() => usePlayer.getState().toggleShuffle()}
                className={shuffle ? "text-primary" : "hover:text-foreground"}
              >
                <Shuffle size={15} />
              </button>
              <button
                title="Previous"
                onClick={() => usePlayer.getState().previous()}
                disabled={!current}
                className="hover:text-foreground disabled:opacity-30"
              >
                <SkipBack size={18} />
              </button>
              <button
                aria-label={playing ? "Pause" : "Play"}
                onClick={() => current && usePlayer.getState().toggle()}
                disabled={!current}
                className="grid size-8 place-items-center rounded-full bg-primary text-primary-foreground disabled:opacity-30"
              >
                {playing ? (
                  <Pause size={15} fill="currentColor" />
                ) : (
                  <Play size={15} fill="currentColor" />
                )}
              </button>
              <button
                title="Next"
                onClick={() => usePlayer.getState().next()}
                disabled={!current}
                className="hover:text-foreground disabled:opacity-30"
              >
                <SkipForward size={18} />
              </button>
              <button
                title={`Repeat ${repeat}`}
                aria-label={`Repeat ${repeat}`}
                onClick={() => usePlayer.getState().cycleRepeat()}
                className={
                  repeat !== "off" ? "text-primary" : "hover:text-foreground"
                }
              >
                {repeat === "one" ? (
                  <Repeat1 size={15} />
                ) : (
                  <Repeat size={15} />
                )}
              </button>
            </div>
            <div className="flex w-full items-center gap-2 text-[10px] text-muted-foreground tabular-nums">
              <span>{time(currentTime)}</span>
              <input
                aria-label="Seek"
                type="range"
                min={0}
                max={duration || 1}
                value={Math.min(currentTime, duration || 1)}
                onChange={(event) => {
                  const value = Number(event.target.value)
                  if (audio.current) audio.current.currentTime = value
                  usePlayer.getState().setTime(value)
                }}
                className="h-1 w-full cursor-pointer accent-[var(--primary)]"
              />
              <span>{time(duration)}</span>
            </div>
          </div>
          <div className="flex items-center justify-end gap-3 text-muted-foreground">
            <button
              title="Queue"
              aria-pressed={queueOpen}
              onClick={() => setQueueOpen((open) => !open)}
              className="hover:text-foreground"
            >
              <ListMusic size={17} />
            </button>
            <button
              aria-label={muted ? "Unmute" : "Mute"}
              onClick={() => usePlayer.getState().toggleMute()}
              className="hover:text-foreground"
            >
              {muted ? <VolumeX size={17} /> : <Volume2 size={17} />}
            </button>
            <input
              aria-label="Volume"
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={muted ? 0 : volume}
              onChange={(event) =>
                usePlayer.getState().setVolume(Number(event.target.value))
              }
              className="hidden w-24 accent-[var(--primary)] md:block"
            />
          </div>
        </div>
      </footer>
    </>
  )
}
