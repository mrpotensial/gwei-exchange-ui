/**
 * Live `limit` adapter. There is NO backend for the Gwei limit order service yet, so this adapter makes no request.
 * It returns the contract's "unavailable" result everywhere:
 * - `getMarket` resolves with `available: false` ("Limit unavailable"). Size limits stay `null`, so the `[min]` and `[max]` placeholders stay.
 * - The lists are empty, the reserved funds are empty and `subscribeEvents` never fires.
 * - `planPlace` and `planCancel` reject with `limit_unavailable`.
 *
 * Endpoints the service needs are listed in ../contracts/limit.ts and design-v2/build/ctx/SERVICE-CATALOGUE.md.
 * Gwei does not use Kuru limit orders: this adapter never calls `/api/orderbook`.
 */
import type { AdapterContext, LimitService } from "../contracts"
import { ServiceError } from "../types"

export function createLiveLimitService(_ctx: AdapterContext): LimitService {
  const unavailable = () => new ServiceError("limit_unavailable", "Limit orders are not available yet.", { retryable: false })
  return {
    async getMarket(ref) {
      return { pair: ref, available: false, minSize: null, maxSize: null, tickSize: null }
    },
    planPlace: () => Promise.reject(unavailable()),
    planCancel: () => Promise.reject(unavailable()),
    async listOpen() {
      return []
    },
    async listHistory() {
      return []
    },
    async listFills() {
      return []
    },
    async getReserved() {
      return {}
    },
    subscribeEvents() {
      return () => undefined
    },
  }
}
