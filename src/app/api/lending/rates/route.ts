/**
 * GET /api/lending/rates?symbol=tWMON2&period=1d|1w|all&limit=500
 * Same-origin proxy for the backend rate history (CORS). See `_lib/lending.ts`.
 */
import type { NextRequest } from "next/server"
import { lendingRates } from "../../_lib/lending"

export const dynamic = "force-dynamic"

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams
  return lendingRates(q.get("symbol"), q.get("period") ?? q.get("range"), q.get("limit"))
}
