/**
 * Mock `limit` adapter (the Gwei limit order service has no backend). Contract: ../contracts/limit.ts.
 * Scenarios: design-v2/build/ctx/SERVICE-CATALOGUE.md section "limit". Fixtures and the shared store: ../fixtures/limit.ts.
 *
 *   default      WMON / USDC available, min 30.00 and max 50,000 WMON. One open order: Buy 3,030.30 WMON at 0.033000, 0% filled, 100.00 USDC reserved.
 *                One history row (cancelled). No fill row: the market fill of the boards belongs to the portfolio mock.
 *   loading      reads never resolve
 *   error        reads reject with `unavailable`
 *   empty        no orders, no fills, no reserved funds
 *   partial      the open order is 40% filled: 1,212.12 WMON filled, 60.00 USDC reserved, wallet deltas USDC -40.00 and WMON +1212.12
 *   cancelled    the order is in the history as cancelled and the funds are back
 *   unavailable  `getMarket` returns `available: false`. `planPlace` rejects with `limit_unavailable`.
 *   maxsize      `planPlace` rejects with `above_max_size` ("Size is above the [max] WMON maximum")
 *   cancelledpartial  cancelled after the 40 percent fill: History row 40 percent, 60.00 USDC came back
 *   filled       the buy is filled (two fills), Open orders is empty
 *   sell, sellpartial, sellfilled, sellcancelled   the limit sell example: 1,000.00 WMON at 0.035700 (see fixtures/limit.ts)
 *   fill         `subscribeEvents` emits one `filled` event 4 s after the subscription
 *   partfill     `subscribeEvents` emits one `partial` event (40%) 4 s after the subscription
 * Transaction scenarios (place and cancel): success, `fail-at-<stepId>`, `error-at-<stepId>`, `rejected`, `rejected-at-<stepId>`, `slow`.
 * Step ids: approve, place, cancel. `fail-at-cancel` gives "Couldn't cancel order" and "It may have filled first".
 *
 * Writes change the shared store (`limitOrdersStore()`): a placed order is open, a cancel closes it and returns the funds.
 * Only a WMON or MON base has a limit market. Any other token is unavailable, like most of the 664 tokens.
 */
import { formatAmount } from "../../lib/format"
import type { AdapterContext, LimitEvent, LimitFill, LimitMarket, LimitOrder, LimitService } from "../contracts"
import { MOCK_USDC, mockPairAddress, mockTokenByAddress } from "../fixtures/market"
import {
  LIMIT_MAX_SIZE,
  LIMIT_MIN_SIZE,
  LIMIT_TICK_SIZE,
  addDelta,
  isOpenStatus,
  limitOrdersStore,
  quoteAmount,
  reservedFrom,
  sharePercent,
} from "../fixtures/limit"
import { cmpDecimal, subDecimal } from "../live/swap.math"
import { ServiceError, isAddress, type Address, type PairRef } from "../types"
import { buildMockPlan, hasScenario, mockLatency } from "./_infra"

const SVC = "limit" as const
const EVENT_DELAY_MS = 4_000

let orderCounter = 200

function hasLimitMarket(ref: PairRef): boolean {
  if (!isAddress(ref.base)) return false
  const t = mockTokenByAddress(ref.base)
  return !!t && (t.symbol === "WMON" || t.symbol === "MON")
}

function newestFirst<T extends { createdAt?: number; time?: number }>(rows: T[]): T[] {
  return [...rows].sort((a, b) => (b.createdAt ?? b.time ?? 0) - (a.createdAt ?? a.time ?? 0))
}

function page<T>(rows: T[], opts: { offset?: number; limit?: number } = {}): T[] {
  const offset = Math.max(0, opts.offset ?? 0)
  return opts.limit ? rows.slice(offset, offset + opts.limit) : rows.slice(offset)
}

export function createMockLimitService(_ctx: AdapterContext): LimitService {
  const has = (name: string) => hasScenario(SVC, name)
  let eventFired = false

  function market(ref: PairRef): LimitMarket {
    const available = !has("unavailable") && hasLimitMarket(ref)
    return { pair: ref, available, minSize: available ? LIMIT_MIN_SIZE : null, maxSize: available ? LIMIT_MAX_SIZE : null, tickSize: available ? LIMIT_TICK_SIZE : null }
  }

  /** Settle the first open order by a fill. `percent` 100 fills it, 40 part fills it. Returns the event. */
  function settleFirstOpen(percent: number): LimitEvent | null {
    const store = limitOrdersStore()
    const target = store.get().orders.find((o) => isOpenStatus(o.status) && o.filledPercent === 0)
    if (!target) return null
    const buy = target.side === "buy"
    const full = percent >= 100
    const filledSize = full ? target.size : sharePercent(target.size, percent)
    // The boards settle the reserve by share: 40 percent of 100.00 USDC is 40.00, and a full buy spends all 100.00.
    const quoteTotal = buy ? sharePercent(target.reserved.amount, full ? 100 : percent) : quoteAmount(filledSize, target.rate)
    const used = buy ? quoteTotal : filledSize
    const left = full ? "0.00" : subDecimal(target.reserved.amount, used)
    const updated: LimitOrder = {
      ...target,
      filledSize,
      filledPercent: full ? 100 : percent,
      status: full ? "filled" : "partial",
      reserved: { ...target.reserved, amount: left, usd: null },
    }
    const fill: LimitFill = {
      id: `fill-${++orderCounter}`,
      orderId: target.id,
      time: Date.now(),
      pairLabel: target.pairLabel,
      side: target.side,
      size: filledSize,
      price: target.rate,
      total: quoteTotal,
      fee: null,
      txHash: null,
    }
    const base = target.pair.base as Address
    const quote = target.pair.quote as Address
    store.update((s) => ({
      orders: s.orders.map((o) => (o.id === target.id ? updated : o)),
      fills: [fill, ...s.fills],
      deltas: buy ? addDelta(addDelta(s.deltas, base, filledSize), quote, `-${quoteTotal}`) : addDelta(addDelta(s.deltas, base, `-${filledSize}`), quote, quoteTotal),
    }))
    const baseSymbol = target.pairLabel.split(" / ")[0]
    const quoteSymbol = target.pairLabel.split(" / ")[1] ?? "USDC"
    // A buy brings the base token into the wallet. A sell brings the quote token.
    const received = buy ? { amount: filledSize, symbol: baseSymbol, usd: null } : { amount: quoteTotal, symbol: quoteSymbol, usd: null }
    return { kind: full ? "filled" : "partial", order: updated, received, returned: null }
  }

  return {
    getMarket: (ref) => mockLatency(SVC, () => market(ref)),

    async planPlace(params) {
      const m = market(params.pair)
      if (!m.available) throw new ServiceError("limit_unavailable", "Mock: no limit market for this pair.")
      if (cmpDecimal(params.rate, "0") <= 0 || cmpDecimal(params.size, "0") <= 0) throw new ServiceError("invalid_input", "Enter a rate and a size above zero.")
      if (has("maxsize") || cmpDecimal(params.size, m.maxSize ?? LIMIT_MAX_SIZE) > 0) throw new ServiceError("above_max_size", "Size is above the maximum.", { detail: { max: has("maxsize") ? null : m.maxSize } })
      if (cmpDecimal(params.size, m.minSize ?? LIMIT_MIN_SIZE) < 0) throw new ServiceError("below_min_size", "Size is below the minimum.", { detail: { min: m.minSize } })

      const base = mockTokenByAddress(params.pair.base)
      const quote = mockTokenByAddress(params.pair.quote) ?? MOCK_USDC
      const baseSymbol = base?.symbol === "MON" ? "WMON" : (base?.symbol ?? "WMON")
      orderCounter += 1
      const id = `ord-${orderCounter}`
      const buy = params.side === "buy"
      const reservedAmount = buy ? quoteAmount(params.size, params.rate) : params.size
      const order: LimitOrder = {
        id,
        pair: { base: params.pair.base, quote: params.pair.quote, pairAddress: params.pair.pairAddress ?? mockPairAddress(params.pair.base, params.pair.quote) },
        pairLabel: `${baseSymbol} / ${quote.symbol}`,
        side: params.side,
        rate: params.rate,
        size: params.size,
        filledSize: "0",
        filledPercent: 0,
        status: "open",
        createdAt: Date.now(),
        placeTx: null,
        cancelTx: null,
        reserved: { amount: reservedAmount, symbol: buy ? quote.symbol : baseSymbol, usd: null },
        reservedToken: (buy ? params.pair.quote : params.pair.base) as Address,
      }
      return buildMockPlan({
        service: SVC,
        kind: "limit-place",
        title: `${buy ? "Buy" : "Sell"} ${formatAmount(params.size)} ${baseSymbol} at ${params.rate}`,
        steps: [
          { id: "approve", kind: "approve", label: `Approving ${quote.symbol}`, doneLabel: `Approved ${quote.symbol}`, failedLabel: "Approval failed", skip: true },
          {
            id: "place",
            kind: "place",
            label: "Placing limit order",
            doneLabel: "Limit order placed",
            failedLabel: "Limit order failed",
            output: () => ({ orderId: id }),
            onConfirmed: () => limitOrdersStore().update((s) => ({ ...s, orders: [order, ...s.orders] })),
          },
        ],
        meta: { order },
      })
    },

    async planCancel(orderId) {
      const order = limitOrdersStore().get().orders.find((o) => o.id === orderId && isOpenStatus(o.status))
      if (!order) throw new ServiceError("not_found", "Mock: no open order with this id.")
      return buildMockPlan({
        service: SVC,
        kind: "limit-cancel",
        title: "Cancelling order",
        steps: [
          {
            id: "cancel",
            kind: "cancel",
            label: "Cancelling order",
            doneLabel: "Order cancelled",
            failedLabel: "Couldn't cancel order",
            onConfirmed: () =>
              limitOrdersStore().update((s) => ({
                ...s,
                // The funds that were still reserved go back to the wallet. A part filled order keeps its filled share.
                orders: s.orders.map((o) => (o.id === orderId ? { ...o, status: "cancelled" as const, reserved: { ...o.reserved, amount: "0.00", usd: null } } : o)),
              })),
          },
        ],
        meta: { order },
      })
    },

    listOpen: () =>
      mockLatency(SVC, () =>
        newestFirst(limitOrdersStore().get().orders.filter((o) => isOpenStatus(o.status))),
      ),

    listHistory: (_address, opts) =>
      // The History board lists a part filled order that stays open ("Partly filled"), so only a 0 percent open order is left out.
      mockLatency(SVC, () => page(newestFirst(limitOrdersStore().get().orders.filter((o) => o.status !== "open")), opts)),

    listFills: (_address, opts) => mockLatency(SVC, () => page(newestFirst(limitOrdersStore().get().fills), opts)),

    getReserved: () => mockLatency(SVC, () => reservedFrom(limitOrdersStore().get().orders) as Record<Address, string>),

    subscribeEvents(_address, listener) {
      const percent = has("fill") ? 100 : has("partfill") ? 40 : 0
      if (percent === 0 || eventFired) return () => undefined
      const timer = setTimeout(() => {
        if (eventFired) return
        const event = settleFirstOpen(percent)
        if (!event) return
        eventFired = true
        listener(event)
      }, EVENT_DELAY_MS)
      return () => clearTimeout(timer)
    },
  }
}
