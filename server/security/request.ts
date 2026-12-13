import { ApiError } from "../api"

export function assertLocalRequest(request: Request, mutation = false) {
  const hostHeader = request.headers.get("host")
  if (!hostHeader)
    throw new ApiError("INVALID_HOST", "The request host is missing.", 400)
  let host: string
  try {
    host = new URL(`http://${hostHeader}`).hostname.toLowerCase()
  } catch {
    throw new ApiError("INVALID_HOST", "The request host is invalid.", 400)
  }
  if (host !== "127.0.0.1" && host !== "localhost")
    throw new ApiError(
      "INVALID_HOST",
      "WaveVault accepts requests only from localhost.",
      403
    )
  const origin = request.headers.get("origin")
  if (origin) {
    let originUrl: URL
    try {
      originUrl = new URL(origin)
    } catch {
      throw new ApiError(
        "INVALID_ORIGIN",
        "The request origin is invalid.",
        403
      )
    }
    const originHost = originUrl.hostname.toLowerCase()
    if (
      (originHost !== "127.0.0.1" && originHost !== "localhost") ||
      originUrl.host !== hostHeader
    )
      throw new ApiError(
        "INVALID_ORIGIN",
        "Cross-origin requests are not allowed.",
        403
      )
  } else if (
    mutation &&
    request.headers.get("sec-fetch-site") === "cross-site"
  ) {
    throw new ApiError(
      "INVALID_ORIGIN",
      "Cross-site state changes are not allowed.",
      403
    )
  }
}
