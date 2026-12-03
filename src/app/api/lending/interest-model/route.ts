/**
 * GET /api/lending/interest-model?symbol=tWMON2
 * Alias of `/api/lending/model`, named like the backend path. See `_lib/lending.ts`.
 */
import type { NextRequest } from "next/server"
import { lendingModel } from "../../_lib/lending"

export const dynamic = "force-dynamic"

export async function GET(req: NextRequest) {
  return lendingModel(req.nextUrl.searchParams.get("symbol"))
}
