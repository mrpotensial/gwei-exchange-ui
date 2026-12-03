/**
 * GET /api/market/summary
 *
 * The "24h volume" number of the Markets header. Same-origin proxy for the backend
 * `GET /api/analytics/market/volume` (`data.overall`), plus the token count of the market list.
 *
 * Response: `{ success: true, data: { volume24h: string (USD), totalSwaps: number, uniquePairs: number,
 *             tokenCount: number | null, period: "24h", updatedAt: <ms> } }`.
 * Errors: 502 BACKEND_ERROR, 504 TIMEOUT. Cache: 60 s.
 * Note: `/api/market` (the parent route) is a random-number generator and has no caller. Do not use it.
 */
import { NextResponse } from "next/server"
import { getCached, setCached } from "@/lib/cache"
import { backendGet, proxyError } from "../../_lib/backend"
import { getTokenCount } from "../../_lib/prices"

export const dynamic = "force-dynamic"

type VolumeBody = {
  data?: { period?: string; overall?: { totalVolume?: string; totalSwaps?: number; uniquePairs?: number } }
}

export async function GET() {
  const headers = { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=120" }
  const hit = getCached<unknown>("market:summary")
  if (hit) return NextResponse.json(hit, { headers: { ...headers, "X-Cache-Status": "HIT" } })

  try {
    const [volume, tokenCount] = await Promise.all([
      backendGet<VolumeBody>("/api/analytics/market/volume", { timeoutMs: 10000 }),
      getTokenCount(),
    ])
    const overall = volume.data?.overall
    if (!overall || overall.totalVolume === undefined) {
      return NextResponse.json(
        { success: false, error: "Backend returned no volume", code: "BACKEND_ERROR" },
        { status: 502, headers: { "X-Data-Source": "ERROR" } }
      )
    }
    const body = {
      success: true,
      data: {
        volume24h: overall.totalVolume,
        totalSwaps: overall.totalSwaps ?? 0,
        uniquePairs: overall.uniquePairs ?? 0,
        tokenCount,
        period: volume.data?.period ?? "24h",
        updatedAt: Date.now(),
      },
    }
    setCached("market:summary", body, 60_000, { fixedExpiry: true })
    return NextResponse.json(body, { headers: { ...headers, "X-Cache-Status": "MISS", "X-Data-Source": "BACKEND" } })
  } catch (error) {
    return proxyError(error, "api/market/summary")
  }
}
