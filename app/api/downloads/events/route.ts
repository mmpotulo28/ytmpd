import { getDatabase } from "@/server/database"
import { apiError, apiRoute } from "@/server/api"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function GET(request: Request) {
  return apiRoute(request, false, () => {
    const after =
      request.headers.get("last-event-id") ??
      new URL(request.url).searchParams.get("after") ??
      "0"
    const parsedCursor = Number(after)
    let cursor =
      Number.isSafeInteger(parsedCursor) && parsedCursor >= 0 ? parsedCursor : 0
    let timer: NodeJS.Timeout | undefined
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        const encoder = new TextEncoder()
        const send = () => {
          if (request.signal.aborted) {
            controller.close()
            if (timer) clearInterval(timer)
            return
          }
          const rows = getDatabase()
            .native.prepare(
              "SELECT rowid AS seq, id, job_id, event_type, message, details, created_at FROM job_events WHERE rowid > ? ORDER BY rowid LIMIT 250"
            )
            .all(cursor) as Array<{
            seq: number
            id: string
            job_id: string
            event_type: string
            message: string
            details: string | null
            created_at: number
          }>
          for (const row of rows) {
            cursor = row.seq
            controller.enqueue(
              encoder.encode(
                `id: ${cursor}\nevent: job\ndata: ${JSON.stringify({ ...row, details: row.details ? JSON.parse(row.details) : null })}\n\n`
              )
            )
          }
          if (!rows.length)
            controller.enqueue(encoder.encode(": heartbeat\n\n"))
        }
        send()
        timer = setInterval(send, 1000)
      },
      cancel() {
        if (timer) clearInterval(timer)
      },
    })
    request.signal.addEventListener(
      "abort",
      () => {
        if (timer) clearInterval(timer)
      },
      { once: true }
    )
    return new Response(body, {
      headers: {
        "content-type": "text/event-stream; charset=utf-8",
        "cache-control": "no-cache, no-transform",
        connection: "keep-alive",
        "x-accel-buffering": "no",
      },
    })
  })
}
