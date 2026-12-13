import "server-only"

import PQueue from "p-queue"
import { randomUUID } from "node:crypto"
import { and, eq, inArray, isNull } from "drizzle-orm"
import { getDatabase } from "../database"
import { downloadJobs } from "../database/schema"
import { logger } from "../logger"
import {
  appendJobEvent,
  transitionJob,
} from "../services/jobs"
import { executeJob } from "./processor"

type QueueState = {
  workerId: string
  downloadQueue: PQueue
  convertQueue: PQueue
  controllers: Map<string, AbortController>
  timer: NodeJS.Timeout
  recoveryTimer: NodeJS.Timeout
  pumping: boolean
}

declare global {
  // eslint-disable-next-line no-var
  var __wavevaultQueue: QueueState | undefined
}

export function startQueueRunner() {
  if (globalThis.__wavevaultQueue) return globalThis.__wavevaultQueue
  const workerId = `${process.pid}:${randomUUID()}`
  const native = getDatabase().native
  const config = process.env as Record<string, string | undefined>
  const downloadConcurrency = readConcurrency(
    "maxConcurrentDownloads",
    Number(config.MAX_CONCURRENT_DOWNLOADS ?? 3)
  )
  const convertConcurrency = readConcurrency(
    "maxConcurrentConversions",
    Number(config.MAX_CONCURRENT_CONVERSIONS ?? 1)
  )
  const state: QueueState = {
    workerId,
    downloadQueue: new PQueue({ concurrency: downloadConcurrency }),
    convertQueue: new PQueue({ concurrency: convertConcurrency }),
    controllers: new Map(),
    timer: setInterval(() => {
      schedulePump(state)
    }, 800),
    recoveryTimer: setInterval(() => {
      scheduleRecovery()
    }, 10_000),
    pumping: false,
  }
  state.timer.unref()
  state.recoveryTimer.unref()
  globalThis.__wavevaultQueue = state
  scheduleRecovery()
  schedulePump(state)
  process.once("SIGINT", () => stopQueueRunner())
  process.once("SIGTERM", () => stopQueueRunner())
  return state
}

function readConcurrency(key: string, fallback: number) {
  const row = getDatabase()
    .native.prepare("SELECT value FROM settings WHERE key = ?")
    .get(key) as { value: string } | undefined
  const value = row ? Number(JSON.parse(row.value)) : fallback
  return Math.max(
    1,
    Math.min(
      key === "maxConcurrentDownloads" ? 8 : 4,
      Number.isFinite(value) ? value : fallback
    )
  )
}

export function refreshQueueConcurrency() {
  const state = globalThis.__wavevaultQueue
  if (!state) return
  state.downloadQueue.concurrency = readConcurrency("maxConcurrentDownloads", 3)
  state.convertQueue.concurrency = readConcurrency(
    "maxConcurrentConversions",
    1
  )
  schedulePump(state)
}

export function stopQueueRunner() {
  const state = globalThis.__wavevaultQueue
  if (!state) return
  clearInterval(state.timer)
  clearInterval(state.recoveryTimer)
  for (const controller of state.controllers.values())
    controller.abort(new DOMException("Server shutting down", "AbortError"))
  globalThis.__wavevaultQueue = undefined
}

async function pump(state: QueueState) {
  if (globalThis.__wavevaultQueue !== state) return
  if (state.pumping) return
  state.pumping = true
  try {
    while (
      globalThis.__wavevaultQueue === state &&
      state.downloadQueue.size + state.downloadQueue.pending <
      state.downloadQueue.concurrency
    ) {
      const id = claimJob("download", state.workerId)
      if (!id) break
      addToQueue(state, state.downloadQueue, id)
    }
    while (
      globalThis.__wavevaultQueue === state &&
      state.convertQueue.size + state.convertQueue.pending <
      state.convertQueue.concurrency
    ) {
      const id = claimJob("convert", state.workerId)
      if (!id) break
      addToQueue(state, state.convertQueue, id)
    }
  } finally {
    state.pumping = false
  }
}

function claimJob(operation: string, workerId: string) {
  const { native } = getDatabase()
  const now = Date.now()
  const claim = native.transaction(() => {
    const candidate = native
      .prepare(
        `SELECT id FROM download_jobs WHERE operation = ? AND status = 'queued' AND (next_retry_at IS NULL OR next_retry_at <= ?) ORDER BY priority DESC, created_at ASC LIMIT 1`
      )
      .get(operation, now) as { id: string } | undefined
    if (!candidate) return undefined
    const result = native
      .prepare(
        `UPDATE download_jobs SET status = 'active', stage = 'starting', worker_id = ?, lease_expires_at = ?, started_at = COALESCE(started_at, ?), next_retry_at = NULL, updated_at = ? WHERE id = ? AND status = 'queued'`
      )
      .run(workerId, now + 60_000, now, now, candidate.id)
    if (result.changes !== 1) return undefined
    native
      .prepare(
        `INSERT INTO job_events (id, job_id, event_type, message, created_at) VALUES (?, ?, 'active', 'Processing started.', ?)`
      )
      .run(randomUUID(), candidate.id, now)
    return candidate.id
  })
  return claim()
}

function addToQueue(state: QueueState, queue: PQueue, id: string) {
  const controller = new AbortController()
  state.controllers.set(id, controller)
  const heartbeat = setInterval(() => {
    const now = Date.now()
    getDatabase()
      .native.prepare(
        "UPDATE download_jobs SET lease_expires_at = ?, updated_at = ? WHERE id = ? AND worker_id = ? AND status = 'active'"
      )
      .run(now + 60_000, now, id, state.workerId)
  }, 15_000)
  heartbeat.unref()
  void queue.add(async () => {
    try {
      await executeJob(id, state.workerId, controller.signal)
    } catch (error) {
      logger.error({ jobId: id, error }, "queue worker failed")
    } finally {
      clearInterval(heartbeat)
      getDatabase()
        .native.prepare(
          "UPDATE download_jobs SET worker_id = NULL, lease_expires_at = NULL, updated_at = ? WHERE id = ? AND worker_id = ?"
        )
        .run(Date.now(), id, state.workerId)
      state.controllers.delete(id)
      schedulePump(state)
    }
  })
}

async function recoverExpiredJobs() {
  const { native } = getDatabase()
  const state = globalThis.__wavevaultQueue
  const now = Date.now()
  const rows = native
    .prepare(
      "SELECT id FROM download_jobs WHERE status = 'active' AND lease_expires_at IS NOT NULL AND lease_expires_at <= ?"
    )
    .all(now) as Array<{ id: string }>
  native
    .prepare(
      "UPDATE download_jobs SET status = 'queued', stage = 'recovered', worker_id = NULL, lease_expires_at = NULL, updated_at = ? WHERE status = 'active' AND lease_expires_at IS NOT NULL AND lease_expires_at <= ?"
    )
    .run(now, now)
  for (const row of rows) {
    state?.controllers
      .get(row.id)
      ?.abort(new DOMException("Worker lease expired", "AbortError"))
    await appendJobEvent(
      row.id,
      "recovered",
      "Recovered after the previous worker lease expired."
    )
  }
}

function schedulePump(state: QueueState) {
  if (globalThis.__wavevaultQueue !== state) return
  void pump(state).catch((error) => {
    logger.error({ error }, "queue scheduler failed")
  })
}

function scheduleRecovery() {
  void recoverExpiredJobs().catch((error) => {
    logger.error({ error }, "queue recovery check failed")
  })
}

export async function pauseJob(id: string) {
  const state = globalThis.__wavevaultQueue
  const changed = await transitionJob(
    id,
    ["queued", "active"],
    "paused",
    "paused",
    "Paused by user."
  )
  if (changed)
    state?.controllers.get(id)?.abort(new DOMException("Paused", "AbortError"))
  return changed
}

export async function resumeJob(id: string) {
  const { db } = getDatabase()
  const rows = await db
    .update(downloadJobs)
    .set({ status: "queued", stage: "queued", updatedAt: new Date() })
    .where(
      and(
        eq(downloadJobs.id, id),
        eq(downloadJobs.status, "paused"),
        isNull(downloadJobs.workerId)
      )
    )
    .returning({ id: downloadJobs.id })
  if (rows.length)
    await appendJobEvent(id, "queued", "Returned to the queue.")
  return rows.length > 0
}

export async function cancelJob(id: string) {
  const state = globalThis.__wavevaultQueue
  const changed = await transitionJob(
    id,
    ["queued", "active", "paused"],
    "cancelled",
    "cancelled",
    "Cancelled by user."
  )
  if (changed)
    state?.controllers
      .get(id)
      ?.abort(new DOMException("Cancelled", "AbortError"))
  return changed
}

export async function retryJob(id: string) {
  const { db } = getDatabase()
  const rows = await db
    .update(downloadJobs)
    .set({
      status: "queued",
      stage: "queued",
      progress: 0,
          downloadedBytes: 0,
          totalBytes: null,
          speed: null,
          eta: null,
      retryCount: 0,
      nextRetryAt: null,
      errorCode: null,
      errorMessage: null,
      completedAt: null,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(downloadJobs.id, id),
        inArray(downloadJobs.status, ["failed", "cancelled"]),
        isNull(downloadJobs.workerId)
      )
    )
    .returning({ id: downloadJobs.id })
  if (rows.length)
    await appendJobEvent(id, "queued", "Manual retry added to the queue.")
  return rows.length > 0
}

export async function pauseAllJobs() {
  const { db } = getDatabase()
  const state = globalThis.__wavevaultQueue
  const activeIds = [...(state?.controllers.keys() ?? [])]
  for (const id of activeIds) await pauseJob(id)
  await db
    .update(downloadJobs)
    .set({ status: "paused", stage: "paused", updatedAt: new Date() })
    .where(eq(downloadJobs.status, "queued"))
}

export async function resumeAllJobs() {
  const { db } = getDatabase()
  await db
    .update(downloadJobs)
    .set({ status: "queued", stage: "queued", updatedAt: new Date() })
    .where(and(eq(downloadJobs.status, "paused"), isNull(downloadJobs.workerId)))
}

export async function retryFailedJobs() {
  const { db } = getDatabase()
  await db
    .update(downloadJobs)
    .set({
      status: "queued",
      stage: "queued",
      progress: 0,
      downloadedBytes: 0,
      totalBytes: null,
      speed: null,
      eta: null,
      retryCount: 0,
      nextRetryAt: null,
      errorCode: null,
      errorMessage: null,
      completedAt: null,
      updatedAt: new Date(),
    })
    .where(and(eq(downloadJobs.status, "failed"), isNull(downloadJobs.workerId)))
}

export async function setJobPriority(id: string, priority: number) {
  const { db } = getDatabase()
  const rows = await db
    .update(downloadJobs)
    .set({
      priority: Math.max(-10, Math.min(10, priority)),
      updatedAt: new Date(),
    })
    .where(and(eq(downloadJobs.id, id), eq(downloadJobs.status, "queued")))
    .returning({ id: downloadJobs.id })
  return rows.length > 0
}
