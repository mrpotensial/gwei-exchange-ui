/**
 * Same-origin HTTP helper for the live adapters of lend, portfolio, faucet and system.
 *
 * - Calls a path such as `/api/lending`. Never an absolute URL (the browser cannot call api.gwei.exchange: CORS).
 * - Returns the status, the headers and the parsed JSON body (`null` when the body is not JSON). It never throws on a 4xx or 5xx:
 *   the caller decides. It throws `ServiceError("network")` when the request cannot reach the server and `ServiceError("timeout")` on timeout.
 */
import { ServiceError } from "../types"

export interface HttpResult {
  ok: boolean
  status: number
  headers: Headers
  body: unknown
}

export interface HttpOptions {
  timeoutMs?: number
  signal?: AbortSignal
}

export async function httpGet(path: string, opts: HttpOptions = {}): Promise<HttpResult> {
  if (!path.startsWith("/")) throw new ServiceError("invalid_input", `httpGet needs a same-origin path, got ${path}`)
  const controller = new AbortController()
  const timeoutMs = opts.timeoutMs ?? 15_000
  const timer = setTimeout(() => controller.abort(new DOMException("Timeout", "TimeoutError")), timeoutMs)
  const onAbort = () => controller.abort(opts.signal?.reason)
  opts.signal?.addEventListener("abort", onAbort, { once: true })
  try {
    const res = await fetch(path, { method: "GET", cache: "no-store", headers: { Accept: "application/json" }, signal: controller.signal })
    let body: unknown = null
    try {
      body = await res.json()
    } catch {
      body = null
    }
    return { ok: res.ok, status: res.status, headers: res.headers, body }
  } catch (error) {
    if (opts.signal?.aborted) throw new DOMException("Aborted", "AbortError")
    if (controller.signal.aborted) throw new ServiceError("timeout", `GET ${path} timed out after ${timeoutMs} ms.`, { cause: error })
    throw new ServiceError("network", `GET ${path} could not reach the server.`, { cause: error })
  } finally {
    clearTimeout(timer)
    opts.signal?.removeEventListener("abort", onAbort)
  }
}

/** A failed response as a `ServiceError`. 404 is `not_found`, 429 `rate_limited`, the rest `unavailable`. */
export function httpError(source: string, result: HttpResult): ServiceError {
  const code = result.status === 404 ? "not_found" : result.status === 429 ? "rate_limited" : "unavailable"
  return new ServiceError(code, `${source} answered ${result.status}.`, { retryable: code !== "not_found" })
}
