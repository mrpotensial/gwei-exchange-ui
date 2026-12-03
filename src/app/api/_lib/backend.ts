/**
 * Shared helpers for the same-origin proxy routes.
 * The folder name starts with an underscore, so Next does not treat it as a route.
 *
 * Every proxy calls the Gwei backend from the server. The browser cannot call it: the backend sends CORS headers
 * for three production origins only. The optional `BACKEND_API_KEY` stays on the server.
 */
import { NextResponse } from "next/server"

export const BACKEND_API_URL = process.env.BACKEND_API_URL || "https://api.gwei.exchange"
const BACKEND_API_KEY = process.env.BACKEND_API_KEY || ""

/** A backend call that failed. `status` is the backend HTTP status, or 0 when the call timed out or did not connect. */
export class BackendError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly timedOut = false
  ) {
    super(message)
    this.name = "BackendError"
  }
}

/** GET a backend path and parse the JSON body. Throws `BackendError` for a non-2xx status, a timeout or a bad body. */
export async function backendGet<T = unknown>(
  path: string,
  opts: { query?: Record<string, string | number | undefined | null>; timeoutMs?: number } = {}
): Promise<T> {
  const url = new URL(path, BACKEND_API_URL)
  for (const [key, value] of Object.entries(opts.query ?? {})) {
    if (value !== undefined && value !== null && value !== "") url.searchParams.set(key, String(value))
  }

  let response: Response
  try {
    response = await fetch(url.toString(), {
      method: "GET",
      headers: {
        "Content-Type": "application/json",
        ...(BACKEND_API_KEY && { "X-API-Key": BACKEND_API_KEY }),
        "User-Agent": "gwei-exchange-frontend",
      },
      signal: AbortSignal.timeout(opts.timeoutMs ?? 10000),
      cache: "no-store",
    })
  } catch (error) {
    const timedOut = error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError")
    throw new BackendError(timedOut ? "Backend timed out" : "Backend is not reachable", 0, timedOut)
  }

  if (!response.ok) {
    throw new BackendError(`Backend returned ${response.status}`, response.status)
  }

  try {
    return (await response.json()) as T
  } catch {
    throw new BackendError("Backend returned a body that is not JSON", 502)
  }
}

/**
 * Turn a thrown error into the error response of the proxies:
 * `{ success: false, error, code, ...extra }` with a status the client can act on.
 *   backend 404 -> 404 NOT_FOUND, backend 4xx -> 422 BACKEND_REJECTED, backend 5xx or bad body -> 502 BACKEND_ERROR,
 *   timeout -> 504 TIMEOUT, no connection -> 502 BACKEND_ERROR, anything else -> 500 INTERNAL.
 */
export function proxyError(error: unknown, label: string, extra: Record<string, unknown> = {}): NextResponse {
  let status = 500
  let code = "INTERNAL"
  let message = "Request failed"

  if (error instanceof BackendError) {
    message = error.message
    if (error.timedOut) {
      status = 504
      code = "TIMEOUT"
    } else if (error.status === 404) {
      status = 404
      code = "NOT_FOUND"
      message = "Not found"
    } else if (error.status >= 400 && error.status < 500) {
      status = 422
      code = "BACKEND_REJECTED"
    } else {
      status = 502
      code = "BACKEND_ERROR"
    }
  }

  console.error(`[${label}]`, error instanceof Error ? error.message : error)
  return NextResponse.json(
    { success: false, error: message, code, ...extra },
    { status, headers: { "X-Data-Source": "ERROR" } }
  )
}

/** A 400 response for a bad query or path value. */
export function badRequest(message: string, extra: Record<string, unknown> = {}): NextResponse {
  return NextResponse.json({ success: false, error: message, code: "INVALID_INPUT", ...extra }, { status: 400 })
}

export const ADDRESS_RE = /^0x[a-fA-F0-9]{40}$/
