/**
 * Same-origin HTTP helper for the live adapters of `market`, `book`, `swap`, `watchlist` and `alerts`.
 *
 * Rules:
 * - Paths start with `/api/`. The browser never calls api.gwei.exchange (CORS).
 * - It never throws for an HTTP status. It returns `{ status, ok, body, isJson }` and the caller decides. Network failures, timeouts
 *   and an offline browser throw a `ServiceError`.
 * - `isRouteMissing(res)` is true for a Next 404 page (HTML, no JSON). An adapter that calls a planned route uses it to fail soft.
 */
import { ServiceError, type ServiceErrorCode } from "../types"

export interface ApiRequestOptions {
  method?: "GET" | "POST" | "PUT" | "DELETE"
  body?: unknown
  /** Default 12 s. */
  timeoutMs?: number
  signal?: AbortSignal
  headers?: Record<string, string>
}

export interface ApiResponse {
  status: number
  ok: boolean
  /** Parsed JSON, or `null` when the body is empty or not JSON. */
  body: unknown
  isJson: boolean
  headers: Headers
}

const DEFAULT_TIMEOUT_MS = 12_000

export async function apiRequest(path: string, options: ApiRequestOptions = {}): Promise<ApiResponse> {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    throw new ServiceError("offline", "The browser is offline.", { retryable: true })
  }
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? DEFAULT_TIMEOUT_MS)
  const external = options.signal
  const onExternalAbort = () => controller.abort()
  if (external) {
    if (external.aborted) controller.abort()
    else external.addEventListener("abort", onExternalAbort, { once: true })
  }
  try {
    const res = await fetch(path, {
      method: options.method ?? "GET",
      credentials: "same-origin",
      headers: {
        Accept: "application/json",
        ...(options.body !== undefined ? { "Content-Type": "application/json" } : {}),
        ...options.headers,
      },
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: controller.signal,
    })
    const type = res.headers.get("content-type") ?? ""
    const isJson = type.includes("json")
    let body: unknown = null
    if (isJson) {
      try {
        body = await res.json()
      } catch {
        body = null
      }
    } else {
      // Drain the body so the connection can be reused.
      await res.text().catch(() => undefined)
    }
    return { status: res.status, ok: res.ok, body, isJson, headers: res.headers }
  } catch (e) {
    if (e instanceof ServiceError) throw e
    if (external?.aborted) throw new DOMException("Aborted", "AbortError")
    if (controller.signal.aborted) throw new ServiceError("timeout", `${path} timed out.`, { retryable: true, cause: e })
    throw new ServiceError("network", `Could not reach ${path}.`, { retryable: true, cause: e })
  } finally {
    clearTimeout(timer)
    external?.removeEventListener("abort", onExternalAbort)
  }
}

/** A Next 404 page: the route does not exist (yet). A JSON 404 is an answer from a real route. */
export function isRouteMissing(res: ApiResponse): boolean {
  return (res.status === 404 || res.status === 405 || res.status === 501) && !res.isJson
}

/** The message of an `{ error }` body. `error` can be a string or `{ code, message }`. */
export function errorMessage(body: unknown): string | null {
  if (!body || typeof body !== "object") return null
  const e = (body as { error?: unknown; message?: unknown }).error
  if (typeof e === "string") return e
  if (e && typeof e === "object") {
    const m = (e as { message?: unknown }).message
    if (typeof m === "string") return m
  }
  const m = (body as { message?: unknown }).message
  return typeof m === "string" ? m : null
}

/** The code of an `{ error }` body, lower case. Looks at `error.code`, `code` and a string `error`. */
export function errorCode(body: unknown): string | null {
  if (!body || typeof body !== "object") return null
  const b = body as { error?: unknown; code?: unknown }
  if (typeof b.code === "string") return b.code.toLowerCase()
  if (b.error && typeof b.error === "object") {
    const c = (b.error as { code?: unknown }).code
    if (typeof c === "string") return c.toLowerCase()
  }
  if (typeof b.error === "string") return b.error.toLowerCase()
  return null
}

/** Map an HTTP status to a service error code. */
export function codeForStatus(status: number): ServiceErrorCode {
  if (status === 400 || status === 422) return "invalid_input"
  if (status === 401 || status === 403) return "unauthenticated"
  if (status === 404) return "not_found"
  if (status === 408 || status === 504) return "timeout"
  if (status === 429) return "rate_limited"
  return "unavailable"
}

export function errorForResponse(res: ApiResponse, source: string): ServiceError {
  const code = codeForStatus(res.status)
  const message = errorMessage(res.body) ?? `${source} returned ${res.status}.`
  return new ServiceError(code, message, { detail: { status: res.status } })
}

/** GET a JSON route. Throws a `ServiceError` for any non-2xx status or a non-JSON body. */
export async function apiGetJson(path: string, source: string, options: Omit<ApiRequestOptions, "method" | "body"> = {}): Promise<unknown> {
  const res = await apiRequest(path, { ...options, method: "GET" })
  if (!res.ok) throw errorForResponse(res, source)
  if (!res.isJson) throw new ServiceError("parse", `${source} did not return JSON.`, { retryable: false })
  return res.body
}

/** Percent-encode one path segment. */
export function seg(value: string): string {
  return encodeURIComponent(value)
}
