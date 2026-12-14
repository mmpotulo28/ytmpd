import "server-only"

import { and, desc, eq, inArray } from "drizzle-orm"
import { getDatabase, createId } from "../database"
import { downloadJobs, jobEvents } from "../database/schema"

export type JobStatus =
  "queued" | "active" | "paused" | "completed" | "failed" | "cancelled"
export type JobOperation = "download" | "convert"

export type NewJob = {
  operation?: JobOperation
  trackId?: string
  playlistId?: string
  sourceId?: string
  batchId?: string
  payload: Record<string, unknown>
  outputFormat: string
  outputQuality: number
  destinationRootId?: string
  outputTemplate?: string
  maximumRetries?: number
  priority?: number
}

export async function enqueueJob(input: NewJob) {
  const { db } = getDatabase()
  const id = createId()
  const now = new Date()
  await db.insert(downloadJobs).values({
    id,
    operation: input.operation ?? "download",
    trackId: input.trackId ?? null,
    playlistId: input.playlistId ?? null,
    sourceId: input.sourceId ?? null,
    batchId: input.batchId ?? null,
    status: "queued",
    stage: "queued",
    progress: 0,
    priority: input.priority ?? 0,
    payload: JSON.stringify(input.payload),
    outputFormat: input.outputFormat,
    outputQuality: input.outputQuality,
    destinationRootId: input.destinationRootId ?? null,
    outputTemplate: input.outputTemplate ?? "{artist} - {title}",
    maximumRetries: input.maximumRetries ?? 3,
    createdAt: now,
    updatedAt: now,
  })
  await appendJobEvent(id, "queued", "Added to the processing queue.")
  return id
}

export async function appendJobEvent(
  jobId: string,
  eventType: string,
  message: string,
  details?: Record<string, unknown>
) {
  const { db } = getDatabase()
  await db
    .insert(jobEvents)
    .values({
      id: createId(),
      jobId,
      eventType,
      message,
      details: details ? JSON.stringify(details) : null,
      createdAt: new Date(),
    })
}

export async function listJobs(status?: string, limit = 100, offset = 0) {
  const { db } = getDatabase()
  const safeLimit = Math.max(1, Math.min(limit, 500))
  const rows =
    status && status !== "all"
      ? await db
          .select()
          .from(downloadJobs)
          .where(eq(downloadJobs.status, status))
          .orderBy(desc(downloadJobs.priority), desc(downloadJobs.createdAt))
          .limit(safeLimit)
          .offset(offset)
      : await db
          .select()
          .from(downloadJobs)
          .orderBy(desc(downloadJobs.priority), desc(downloadJobs.createdAt))
          .limit(safeLimit)
          .offset(offset)
  return rows.map((row) => ({ ...row, payload: safeJson(row.payload) }))
}

export async function getJob(id: string) {
  const { db } = getDatabase()
  const [job] = await db
    .select()
    .from(downloadJobs)
    .where(eq(downloadJobs.id, id))
    .limit(1)
  return job ? { ...job, payload: safeJson(job.payload) } : undefined
}

export async function updateJobStatus(
  id: string,
  status: JobStatus,
  stage: string = status,
  workerId?: string
) {
  const { db } = getDatabase()
  const now = new Date()
  const rows = await db
    .update(downloadJobs)
    .set({
      status,
      stage,
      updatedAt: now,
      ...(status === "completed" ||
      status === "failed" ||
      status === "cancelled"
        ? { completedAt: now }
        : {}),
    })
    .where(
      workerId
        ? and(
            eq(downloadJobs.id, id),
            eq(downloadJobs.workerId, workerId),
            eq(downloadJobs.status, "active")
          )
        : eq(downloadJobs.id, id)
    )
    .returning({ id: downloadJobs.id })
  if (!rows.length) return false
  await appendJobEvent(id, status, stage)
  return true
}

export async function transitionJob(
  id: string,
  from: JobStatus[],
  to: JobStatus,
  stage: string,
  message: string
) {
  const { db } = getDatabase()
  const rows = await db
    .update(downloadJobs)
    .set({
      status: to,
      stage,
      updatedAt: new Date(),
      ...(to === "cancelled" ? { completedAt: new Date() } : {}),
    })
    .where(and(eq(downloadJobs.id, id), inArray(downloadJobs.status, from)))
    .returning({ id: downloadJobs.id })
  if (rows.length) await appendJobEvent(id, to, message)
  return rows.length > 0
}

export async function updateJobProgress(
  id: string,
  values: {
    stage: string
    progress?: number
    downloadedBytes?: number
    totalBytes?: number
    speed?: number
    eta?: number
  },
  workerId?: string
) {
  const { db } = getDatabase()
  const [current] = await db
    .select({
      status: downloadJobs.status,
      workerId: downloadJobs.workerId,
      stage: downloadJobs.stage,
      progress: downloadJobs.progress,
    })
    .from(downloadJobs)
    .where(eq(downloadJobs.id, id))
    .limit(1)
  if (
    !current ||
    (workerId &&
      (current.workerId !== workerId || current.status !== "active"))
  )
    return false
  const rows = await db
    .update(downloadJobs)
    .set({ ...values, updatedAt: new Date() })
    .where(
      workerId
        ? and(
            eq(downloadJobs.id, id),
            eq(downloadJobs.workerId, workerId),
            eq(downloadJobs.status, "active")
          )
        : eq(downloadJobs.id, id)
    )
    .returning({ id: downloadJobs.id })
  if (!rows.length) return false
  if (
    values.stage !== current.stage ||
    (values.progress !== undefined && values.progress >= current.progress + 5)
  )
    await appendJobEvent(id, "progress", values.stage, {
      stage: values.stage,
      progress: values.progress,
      downloadedBytes: values.downloadedBytes,
      totalBytes: values.totalBytes,
    })
  return true
}

export function safeJson(value: string) {
  try {
    return JSON.parse(value) as Record<string, unknown>
  } catch {
    return {}
  }
}
