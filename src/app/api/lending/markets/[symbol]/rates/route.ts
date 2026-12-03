/**
 * GET /api/lending/markets/{symbol}/rates?period=1d|1w|all&limit=500
 * Alias of `/api/lending/rates`, named like the backend path. See `_lib/lending.ts`.
 */
import type { NextRequest } from "next/server"
import { lendingRates } from "../../../../_lib/lending"

export const dynamic = "force-dynamic"

export async function GET(req: NextRequest, { params }: { params: Promise<{ symbol: string }> }) {
  const { symbol } = await params
  const q = req.nextUrl.searchParams
  return lendingRates(symbol, q.get("period") ?? q.get("range"), q.get("limit"))
}
