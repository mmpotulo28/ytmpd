import { notFound } from "next/navigation"
import { getPlaylist } from "@/server/services/playlists"
import { PlaylistDetail } from "@/components/playlists/playlist-detail"
export const runtime = "nodejs"
export const dynamic = "force-dynamic"
export default async function PlaylistPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const playlist = await getPlaylist(id)
  if (!playlist) notFound()
  return <PlaylistDetail initial={playlist} />
}
