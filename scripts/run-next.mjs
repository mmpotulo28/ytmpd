import { spawn } from "node:child_process"
import { createRequire } from "node:module"
import path from "node:path"

const require = createRequire(import.meta.url)
const { loadEnvConfig } = require("@next/env")
loadEnvConfig(process.cwd())

const mode = process.argv[2]
if (!new Set(["dev", "start"]).has(mode)) {
  console.error("Usage: node scripts/run-next.mjs <dev|start>")
  process.exit(2)
}

const host = process.env.APP_HOST || "127.0.0.1"
const port = Number(process.env.APP_PORT || 3000)
if (host !== "127.0.0.1" || !Number.isInteger(port) || port < 1 || port > 65535) {
  console.error("WaveVault must bind to 127.0.0.1 and use a valid APP_PORT.")
  process.exit(2)
}

const nextCli = path.resolve("node_modules/next/dist/bin/next")
const child = spawn(process.execPath, [nextCli, mode, "--hostname", host, "--port", String(port)], { shell: false, stdio: "inherit", env: { ...process.env, NEXT_TELEMETRY_DISABLED: process.env.NEXT_TELEMETRY_DISABLED || "1" } })
child.once("error", (error) => { console.error(`Could not start the Next.js server: ${error.message}`); process.exitCode = 1 })
child.once("exit", (code, signal) => { if (signal) process.kill(process.pid, signal); else process.exitCode = code ?? 1 })
