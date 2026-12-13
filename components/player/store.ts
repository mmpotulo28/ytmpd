"use client"

import { create } from "zustand"

export type PlayerTrack = {
  id: string
  mediaFileId: string
  title: string
  artist: string
  album?: string | null
  artworkId?: string | null
  duration?: number | null
}
type RepeatMode = "off" | "one" | "all"
type PlayerState = {
  queue: PlayerTrack[]
  currentIndex: number
  playing: boolean
  currentTime: number
  duration: number
  volume: number
  muted: boolean
  shuffle: boolean
  repeat: RepeatMode
  current: PlayerTrack | null
  playTrack: (track: PlayerTrack, queue?: PlayerTrack[]) => void
  toggle: () => void
  setPlaying: (playing: boolean) => void
  setTime: (currentTime: number) => void
  setDuration: (duration: number) => void
  setVolume: (volume: number) => void
  toggleMute: () => void
  toggleShuffle: () => void
  cycleRepeat: () => void
  next: (ended?: boolean) => void
  previous: () => void
  clear: () => void
}

export const usePlayer = create<PlayerState>((set, get) => ({
  queue: [],
  currentIndex: -1,
  playing: false,
  currentTime: 0,
  duration: 0,
  volume: 0.78,
  muted: false,
  shuffle: false,
  repeat: "off",
  current: null,
  playTrack(track, queue) {
    const tracks = queue?.length ? queue : [track]
    const index = Math.max(
      0,
      tracks.findIndex((item) => item.mediaFileId === track.mediaFileId)
    )
    set({
      queue: tracks,
      currentIndex: index,
      current: tracks[index] ?? track,
      currentTime: 0,
      duration: 0,
      playing: true,
    })
  },
  toggle: () => set((state) => ({ playing: !state.playing })),
  setPlaying: (playing) => set({ playing }),
  setTime: (currentTime) => set({ currentTime }),
  setDuration: (duration) => set({ duration }),
  setVolume: (volume) =>
    set({ volume: Math.max(0, Math.min(1, volume)), muted: false }),
  toggleMute: () => set((state) => ({ muted: !state.muted })),
  toggleShuffle: () => set((state) => ({ shuffle: !state.shuffle })),
  cycleRepeat: () =>
    set((state) => ({
      repeat:
        state.repeat === "off" ? "all" : state.repeat === "all" ? "one" : "off",
    })),
  next(ended = false) {
    const { queue, currentIndex, shuffle, repeat } = get()
    if (!queue.length) return
    if (ended && repeat === "one") {
      set({ currentTime: 0, playing: true })
      return
    }
    let index =
      shuffle && queue.length > 1
        ? Math.floor(Math.random() * queue.length)
        : currentIndex + 1
    if (index >= queue.length) {
      if (repeat === "all") index = 0
      else {
        set({ playing: false, currentTime: 0 })
        return
      }
    }
    set({
      currentIndex: index,
      current: queue[index],
      currentTime: 0,
      duration: 0,
      playing: true,
    })
  },
  previous() {
    const { queue, currentIndex, currentTime } = get()
    if (!queue.length) return
    if (currentTime > 3) {
      set({ currentTime: 0 })
      return
    }
    const index = currentIndex <= 0 ? queue.length - 1 : currentIndex - 1
    set({
      currentIndex: index,
      current: queue[index],
      currentTime: 0,
      duration: 0,
      playing: true,
    })
  },
  clear: () =>
    set({
      queue: [],
      currentIndex: -1,
      current: null,
      playing: false,
      currentTime: 0,
      duration: 0,
    }),
}))
