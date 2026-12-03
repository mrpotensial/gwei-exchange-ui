/**
 * GET /api/pairs/{pairAddress}/stats
 *
 * Header numbers of one pair. `price`, `high24h`, `low24h` and the volumes are in USD (`priceFormat: "usd"`);
 * `quoteTokenUsdPrice` is the USD price of the pair's quote token, so the client divides to get quote units. Same-origin proxy for the backend
 * `GET /api/price-feed/realtime/{pairAddress}?priceFormat=usd` (the backend has no CORS for localhost).
 *
 * Response is the backend body:
 *   `{ success: true, data: { pair: "WMON/USDC", pairAddress, price, priceFormat: "usd", quoteToken, quoteTokenUsdPrice,
 *      timestamp (s), dex, token0, token1, volume24h, volumeUSD24h, swapCount24h, priceChange24h, high24h, low24h } }`.
 * Numbers are decimal strings. Known backend defects the client must repair:
 *   `low24h` is "0" when the backend has no low. The client must read it as unknown.
 *   `priceChange24h` is a percent (-9.52 means -9.52%).
 * No price data (valid pair, no recent swaps): 200 `{ success: false, code: "NO_PRICE_DATA", data: null }`.
 * Errors: 400 INVALID_INPUT, 404 NOT_FOUND (the backend does not know the pair), 502 BACKEND_ERROR, 504 TIMEOUT.
 * Cache: 5 s in process, `s-maxage=5`.
 */
import type { NextRequest } from "next/server"
import { NextResponse } from "next/server"
import { getCached, setCached } from "@/lib/cache"
import { ADDRESS_RE, backendGet, badRequest, proxyError } from "../../../_lib/backend"

export const dynamic = "force-dynamic"

export async function GET(_req: NextRequest, { params }: { params: Promise<{ pairAddress: string }> }) {
  const { pairAddress } = await params
  if (!ADDRESS_RE.test(pairAddress)) return badRequest("Invalid pair address")

  const pair = pairAddress.toLowerCase()
  const cacheKey = `pair:stats:${pair}`
  const headers = { "Cache-Control": "public, s-maxage=5, stale-while-revalidate=10" }
  const hit = getCached<unknown>(cacheKey)
  if (hit) return NextResponse.json(hit, { headers: { ...headers, "X-Cache-Status": "HIT" } })

  try {
    const body = await backendGet<{ success?: boolean }>(`/api/price-feed/realtime/${pair}`, {
      query: { priceFormat: "usd" },
      timeoutMs: 10000,
    })
    if (body.success === false) {
      // A valid pair with no recent swaps. 200 with `data: null` (not 404), so the client keeps the pair and shows dashes.
      return NextResponse.json(
        { success: false, error: "No price data for this pair", code: "NO_PRICE_DATA", data: null },
        { headers: { "X-Data-Source": "BACKEND", "Cache-Control": "no-store" } }
      )
    }
    setCached(cacheKey, body, 5_000, { fixedExpiry: true })
    return NextResponse.json(body, { headers: { ...headers, "X-Cache-Status": "MISS", "X-Data-Source": "BACKEND" } })
  } catch (error) {
    return proxyError(error, "api/pairs/stats")
  }
}
