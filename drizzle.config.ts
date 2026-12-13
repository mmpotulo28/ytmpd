import { defineConfig } from "drizzle-kit"
import { createRequire } from "node:module"

const require = createRequire(import.meta.url)
const { loadEnvConfig } = require("@next/env") as typeof import("@next/env")
loadEnvConfig(process.cwd())

export default defineConfig({
  schema: "./server/database/schema.ts",
  out: "./server/database/migrations",
  dialect: "sqlite",
  driver: "better-sqlite",
  dbCredentials: {
    url: process.env.DATABASE_PATH ?? "./data/wavevault.sqlite",
  },
})
