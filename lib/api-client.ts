export type ApiEnvelope<T> =
  | { success: true; data: T; meta: Record<string, unknown> }
  | {
      success: false
      error: { code: string; message: string; recovery?: string }
    }

export async function apiRequest<T>(
  url: string,
  init?: RequestInit
): Promise<T> {
  const isJsonBody = typeof init?.body === "string"
  const response = await fetch(url, {
    ...init,
    headers: {
      ...(isJsonBody ? { "content-type": "application/json" } : {}),
      ...init?.headers,
    },
    cache: "no-store",
  })
  const contentType = response.headers.get("content-type") ?? ""
  if (contentType.includes("application/json")) {
    const envelope = (await response.json()) as ApiEnvelope<T>
    if (!response.ok || !envelope.success)
      throw new Error(
        envelope.success ? "The request failed." : envelope.error.message
      )
    return envelope.data
  }
  if (!response.ok) throw new Error(`Request failed (${response.status}).`)
  return (await response.text()) as T
}

export function apiMutation<T>(url: string, method: string, data?: unknown) {
  return apiRequest<T>(url, {
    method,
    ...(data === undefined ? {} : { body: JSON.stringify(data) }),
  })
}
