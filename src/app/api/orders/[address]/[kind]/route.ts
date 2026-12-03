/**
 * GET /api/orders/{address}/{kind}   kind = open | history | fills | stats
 *
 * Same-origin proxy for the legacy backend order service (the backend sends CORS headers for three production
 * origins only). The legacy service is NOT the Gwei limit order service: it returns empty lists today.
 * The routes stay so the portfolio history tables have a source the day the backend fills them.
 *
 * Query (forwarded when present): offset, limit (max 100), pair, side, status, startDate, endDate.
 * Response is the backend body:
 *   open, history: `{ success, data: { orders: [], total, hasMore }, metadata }`
 *   fills:         `{ success, data: { fills: [], total, hasMore }, metadata }`
 *   stats:         `{ success, data: { totalOrders, totalVolume, ... }, metadata }`
 */
import type { NextRequest } from "next/server"
import { NextResponse } from "next/server"
import { getCached, setCached } from "@/lib/cache"
import { ADDRESS_RE, backendGet, badRequest, proxyError } from "../../../_lib/backend"

export const dynamic = "force-dynamic"

const KINDS = new Set(["open", "history", "fills", "stats"])
const FORWARDED = ["offset", "limit", "pair", "side", "status", "startDate", "endDate"] as const
const NUMERIC = new Set(["offset", "limit"])

export async function GET(req: NextRequest, { params }: { params: Promise<{ address: string; kind: string }> }) {
  const { address, kind } = await params

  if (!ADDRESS_RE.test(address)) return badRequest("Invalid address")
  if (!KINDS.has(kind)) return badRequest("Kind must be open, history, fills or stats")

  const query: Record<string, string> = {}
  for (const name of FORWARDED) {
    const value = req.nextUrl.searchParams.get(name)
    if (value === null || value === "") continue
    if (NUMERIC.has(name)) {
      const n = Number.parseInt(value, 10)
      if (!Number.isFinite(n) || n < 0) return badRequest(`Query ${name} must be a whole number`)
      query[name] = String(name === "limit" ? Math.min(Math.max(n, 1), 100) : n)
    } else {
      query[name] = value.slice(0, 80)
    }
  }

  const lower = address.toLowerCase()
  const cacheKey = `orders:${lower}:${kind}:${JSON.stringify(query)}`
  const hit = getCached<unknown>(cacheKey)
  const headers = { "Cache-Control": "public, s-maxage=5, stale-while-revalidate=10" }
  if (hit) return NextResponse.json(hit, { headers: { ...headers, "X-Cache-Status": "HIT" } })

  try {
    const body = await backendGet(`/api/orders/${lower}/${kind}`, { query, timeoutMs: 10000 })
    setCached(cacheKey, body, 5_000, { fixedExpiry: true })
    return NextResponse.json(body, { headers: { ...headers, "X-Cache-Status": "MISS", "X-Data-Source": "BACKEND" } })
  } catch (error) {
    return proxyError(error, "api/orders", { data: null })
  }
}
