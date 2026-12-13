import "server-only"

import pino from "pino"
import { readConfig } from "./config"

export const logger = pino({
  name: "wavevault",
  level: readConfig().LOG_LEVEL,
  redact: {
    paths: ["*.token", "*.apiKey", "*.sourceUrl", "*.url"],
    censor: "[redacted]",
  },
})
