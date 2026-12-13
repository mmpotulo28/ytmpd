import "server-only"

import { initializeDatabase } from "./database"
import { logger } from "./logger"
import { startQueueRunner } from "./queue/runner"

declare global {
  // eslint-disable-next-line no-var
  var __wavevaultBootstrap: Promise<void> | undefined
}

export function bootstrapWaveVault() {
  if (!globalThis.__wavevaultBootstrap) {
    globalThis.__wavevaultBootstrap = (async () => {
      await initializeDatabase()
      startQueueRunner()
      logger.info("WaveVault local services started")
    })()
  }
  return globalThis.__wavevaultBootstrap
}
