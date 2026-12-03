/**
 * GET /api/lending/markets
 * Same-origin proxy for the backend reserve list. It adds `liquidationBonus` and `reserveFactor` to the data of
 * `/api/lending`. See `_lib/lending.ts`.
 */
import { lendingMarkets } from "../../_lib/lending"

export const dynamic = "force-dynamic"

export async function GET() {
  return lendingMarkets()
}
