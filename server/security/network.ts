import "server-only"

import { lookup } from "node:dns/promises"
import { isIP } from "node:net"
import { ApiError } from "../api"

function isPrivateAddress(address: string) {
  const value = address.toLowerCase().split("%")[0]
  if (
    value === "::1" ||
    value === "::" ||
    value.startsWith("fc") ||
    value.startsWith("fd") ||
    value.startsWith("fe80:")
  )
    return true
  if (value.startsWith("::ffff:")) return isPrivateAddress(value.slice(7))
  if (value.includes(":")) return false
  const parts = value.split(".").map(Number)
  if (
    parts.length !== 4 ||
    parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)
  )
    return true
  const [a, b] = parts
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    a >= 224 ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 192 && b === 0) ||
    (a === 198 && (b === 18 || b === 19))
  )
}

export async function validatePublicUrl(raw: string) {
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    throw new ApiError("INVALID_URL", "Enter a valid public URL.", 400)
  }
  if (url.protocol !== "https:" && url.protocol !== "http:")
    throw new ApiError(
      "INVALID_URL",
      "Only HTTP and HTTPS URLs are supported.",
      400
    )
  if (url.username || url.password)
    throw new ApiError(
      "INVALID_URL",
      "URLs containing embedded credentials are not supported.",
      400
    )
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, "")
  if (
    !host ||
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local")
  )
    throw new ApiError(
      "UNSAFE_URL",
      "Local network destinations are not allowed.",
      400
    )
  const addresses = isIP(host)
    ? [{ address: host }]
    : await lookup(host, { all: true, verbatim: true }).catch(() => [])
  if (
    !addresses.length ||
    addresses.some(({ address }) => isPrivateAddress(address))
  )
    throw new ApiError(
      "UNSAFE_URL",
      "The URL must resolve only to a public internet address.",
      400
    )
  return url
}

export async function fetchPublic(
  url: URL,
  init: RequestInit = {},
  maxRedirects = 4
): Promise<Response> {
  let current = url
  for (let attempt = 0; attempt <= maxRedirects; attempt++) {
    await validatePublicUrl(current.toString())
    const response = await fetch(current, {
      ...init,
      redirect: "manual",
      signal: init.signal ?? AbortSignal.timeout(30_000),
    })
    if (![301, 302, 303, 307, 308].includes(response.status)) return response
    const location = response.headers.get("location")
    if (!location) return response
    await response.body?.cancel()
    current = new URL(location, current)
  }
  throw new ApiError(
    "TOO_MANY_REDIRECTS",
    "The source redirected too many times.",
    400
  )
}
