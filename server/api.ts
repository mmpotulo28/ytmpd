export type ApiSuccess<T> = {
  success: true
  data: T
  meta: Record<string, unknown>
}
export type ApiFailure = {
  success: false
  error: { code: string; message: string; recovery?: string }
}

export function apiSuccess<T>(
  data: T,
  status = 200,
  meta: Record<string, unknown> = {}
) {
  return Response.json({ success: true, data, meta } satisfies ApiSuccess<T>, {
    status,
  })
}

export function apiError(
  code: string,
  message: string,
  status = 400,
  recovery?: string
) {
  return Response.json(
    {
      success: false,
      error: { code, message, ...(recovery ? { recovery } : {}) },
    } satisfies ApiFailure,
    { status }
  )
}

export function handleApiError(error: unknown) {
  if (error instanceof ApiError)
    return apiError(error.code, error.message, error.status, error.recovery)
  return apiError(
    "INTERNAL_ERROR",
    "The request could not be completed.",
    500,
    "Check the application log and try again."
  )
}

export class ApiError extends Error {
  constructor(
    public code: string,
    message: string,
    public status = 400,
    public recovery?: string
  ) {
    super(message)
    this.name = "ApiError"
  }
}

export async function readJson<T>(
  request: Request,
  schema: { parse: (value: unknown) => T }
): Promise<T> {
  try {
    return schema.parse(await request.json())
  } catch {
    throw new ApiError(
      "INVALID_INPUT",
      "The request body is invalid.",
      400,
      "Check the required fields and try again."
    )
  }
}

export async function apiRoute(
  request: Request,
  mutation: boolean,
  action: () => Promise<Response> | Response
) {
  try {
    const { assertLocalRequest } = await import("./security/request")
    assertLocalRequest(request, mutation)
    return await action()
  } catch (error) {
    return handleApiError(error)
  }
}
