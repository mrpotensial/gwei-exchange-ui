/**
 * GET /api/pairs/{pairAddress}/trades?limit=50
 *
 * Recent swaps of one pair, newest first. Real data: the backend `GET /api/pools/{pairAddress}` lists up to 20
 * recent swaps. This route reshapes them. It replaces `/api/spot`, which invents its trades.
 *
 * Response: `{ success: true, data: { pair: { token0Symbol, token1Symbol, dex } | null, trades: Trade[] } }`
 *   Trade = { id, txHash, timestamp (s), price (decimal string, quote per base),
 *             amount0, amount1 (RAW integer strings, not scaled by token decimals), volumeUsd (decimal string),
 *             side: null, trader: null }
 * The backend gives no side and no trader, so both are `null`. The route never derives a side from the price.
 * The client scales `amount0` by the decimals of token0 to get a size.
 * Backend work: add `side` and `trader`, and a `limit` and `offset`. See docs/frontend/04-endpoints.md.
 * Errors: 400 INVALID_INPUT, 404 NOT_FOUND, 502 BACKEND_ERROR, 504 TIMEOUT. Cache: 3 s.
 */
import type { NextRequest } from "next/server"
import { NextResponse } from "next/server"
import { getCached, setCached } from "@/lib/cache"
import { ADDRESS_RE, backendGet, badRequest, proxyError } from "../../../_lib/backend"

export const dynamic = "force-dynamic"

type PoolBody = {
  success?: boolean
  data?: {
    pool?: { token0Symbol?: string; token1Symbol?: string; dex?: string }
    recentSwaps?: {
      txHash: string
      timestamp: number
      price: string
      amount0: string
      amount1: string
      volumeUSD?: string
    }[]
  }
}

export async function GET(req: NextRequest, { params }: { params: Promise<{ pairAddress: string }> }) {
  const { pairAddress } = await params
  if (!ADDRESS_RE.test(pairAddress)) return badRequest("Invalid pair address")

  const rawLimit = Number.parseInt(req.nextUrl.searchParams.get("limit") ?? "50", 10)
  if (!Number.isFinite(rawLimit) || rawLimit < 1) return badRequest("Query limit must be a positive integer")
  const limit = Math.min(rawLimit, 50)

  const pair = pairAddress.toLowerCase()
  const cacheKey = `pair:trades:${pair}`
  const headers = { "Cache-Control": "public, s-maxage=3, stale-while-revalidate=6" }

  let body = getCached<PoolBody>(cacheKey)
  let cacheStatus = "HIT"
  if (!body) {
    cacheStatus = "MISS"
    try {
      body = await backendGet<PoolBody>(`/api/pools/${pair}`, { timeoutMs: 10000 })
      setCached(cacheKey, body, 3_000, { fixedExpiry: true })
    } catch (error) {
      return proxyError(error, "api/pairs/trades", { data: { pair: null, trades: [] } })
    }
  }

  if (body.success === false || !body.data) {
    return NextResponse.json(
      { success: false, error: "Pair not found", code: "NOT_FOUND", data: { pair: null, trades: [] } },
      { status: 404 }
    )
  }

  const swaps = (body.data.recentSwaps ?? []).slice().sort((a, b) => b.timestamp - a.timestamp)
  const trades = swaps.slice(0, limit).map((swap, index) => ({
    // A transaction can hold more than one swap, so the id adds the position.
    id: `${swap.txHash}:${index}`,
    txHash: swap.txHash,
    timestamp: swap.timestamp,
    price: swap.price,
    amount0: swap.amount0,
    amount1: swap.amount1,
    volumeUsd: swap.volumeUSD ?? null,
    side: null,
    trader: null,
  }))

  const pool = body.data.pool
  return NextResponse.json(
    {
      success: true,
      data: {
        pair: pool
          ? { token0Symbol: pool.token0Symbol ?? null, token1Symbol: pool.token1Symbol ?? null, dex: pool.dex ?? null }
          : null,
        trades,
      },
    },
    { headers: { ...headers, "X-Cache-Status": cacheStatus, "X-Data-Source": "BACKEND" } }
  )
}
