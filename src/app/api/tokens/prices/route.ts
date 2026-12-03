/**
 * GET /api/tokens/prices?addresses=0xabc...,0xdef...
 *
 * USD price of each token address, for balances, net worth and USD lines. The backend has no such endpoint.
 * Source: the backend market list (`/api/price-feed/tokens/market`), 30 s cache. See `_lib/prices.ts` for the rules.
 *
 * Query: `addresses` (comma list, max 200, each `0x` plus 40 hex). Native MON is the zero address.
 *        Without `addresses` the route returns the 100 tokens with the most volume.
 * Response: `{ success: true, data: { prices: { "<lower-case address>": number | null }, updatedAt: <ms> } }`.
 *           `null` means no truthful price. The client must show "-" and must not count the value.
 * Errors: 400 INVALID_INPUT, 502 BACKEND_ERROR, 504 TIMEOUT.
 */
import type { NextRequest } from "next/server"
import { NextResponse } from "next/server"
import { ADDRESS_RE, badRequest, proxyError } from "../../_lib/backend"
import { getUsdPrices } from "../../_lib/prices"

export const dynamic = "force-dynamic"

const MAX_ADDRESSES = 200

export async function GET(req: NextRequest) {
  const raw = req.nextUrl.searchParams.get("addresses")
  const addresses = raw
    ? raw
        .split(",")
        .map((a) => a.trim())
        .filter(Boolean)
    : []

  if (addresses.length > MAX_ADDRESSES) return badRequest(`At most ${MAX_ADDRESSES} addresses`)
  const bad = addresses.find((a) => !ADDRESS_RE.test(a))
  if (bad) return badRequest("Invalid token address", { value: bad.slice(0, 66) })

  try {
    const prices = await getUsdPrices(addresses)
    return NextResponse.json(
      { success: true, data: { prices, updatedAt: Date.now() } },
      {
        headers: {
          "Cache-Control": "public, s-maxage=15, stale-while-revalidate=30",
          "X-Data-Source": "BACKEND",
        },
      }
    )
  } catch (error) {
    return proxyError(error, "api/tokens/prices", { data: { prices: {}, updatedAt: null } })
  }
}
