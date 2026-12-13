import "server-only"

import { realpath, mkdir } from "node:fs/promises"
import path from "node:path"
import { ApiError } from "../api"

export async function ensureInsideRoot(
  rootPath: string,
  requestedPath: string,
  createParent = false
) {
  const root = await realpath(rootPath)
  const resolved = path.resolve(root, requestedPath)
  const relative = path.relative(root, resolved)
  if (
    !relative ||
    relative === ".." ||
    relative.startsWith(`..${path.sep}`) ||
    path.isAbsolute(relative)
  ) {
    throw new ApiError(
      "UNSAFE_PATH",
      "The requested file path is outside the selected storage root.",
      400
    )
  }
  let parent = path.dirname(resolved)
  if (createParent) await mkdir(parent, { recursive: true })
  parent = await realpath(parent)
  const parentRelative = path.relative(root, parent)
  if (
    parentRelative === ".." ||
    parentRelative.startsWith(`..${path.sep}`) ||
    path.isAbsolute(parentRelative)
  ) {
    throw new ApiError(
      "UNSAFE_PATH",
      "The requested file path resolves outside the selected storage root.",
      400
    )
  }
  try {
    const canonicalTarget = await realpath(resolved)
    const targetRelative = path.relative(root, canonicalTarget)
    if (
      targetRelative === ".." ||
      targetRelative.startsWith(`..${path.sep}`) ||
      path.isAbsolute(targetRelative)
    ) {
      throw new ApiError(
        "UNSAFE_PATH",
        "The requested file resolves through a link outside the selected storage root.",
        400
      )
    }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error
  }
  return resolved
}

export function sanitizeFilename(input: string) {
  const clean = input
    .normalize("NFKC")
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, "_")
    .replace(/[. ]+$/g, "")
    .replace(/\s+/g, " ")
    .trim()
  const withoutDots = clean.replace(/^\.+$/, "_") || "Untitled"
  const reserved = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\..*)?$/i.test(
    withoutDots
  )
    ? `_${withoutDots}`
    : withoutDots
  return reserved.slice(0, 180)
}

export function renderFileTemplate(
  template: string,
  values: Record<string, string | number | undefined>
) {
  const rendered = template.replace(/\{([a-zA-Z]+)\}/g, (_, key: string) =>
    String(values[key] ?? "Unknown")
  )
  return sanitizeFilename(rendered)
}
