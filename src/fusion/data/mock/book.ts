/**
 * Mock `book` adapter. Contract: ../contracts/book.ts. Scenarios: design-v2/build/ctx/SERVICE-CATALOGUE.md section "book".
 *
 *   default    MON / USDC book for WMON and MON pairs: mid 0.034336, best ask 0.034361, best bid 0.034311, 12 levels a side, tick 0.000001.
 *              14 recent trades. Any other base token has no book and no trades (most of the 664 tokens are like that).
 *   loading    reads never resolve
 *   error      reads reject with `unavailable`
 *   nobook     `hasBook` is `available: false`, the book is empty with source "none", the depth is empty. Trades still show.
 *   notrades   `getTrades` returns `[]`
 *   nosides    the trades have no side (`side: null`), as the live source: the Recent trades pressure bars hide
 *   youtrade   the newest trade belongs to the active wallet ("You" pill)
 *
 * Mock mode never ticks: `subscribe*` methods do nothing.
 */
import type { AdapterContext, BookLevel, BookService, DepthSeries, OrderBook } from "../contracts"
import { MOCK_BOOK_TICK, mockAddress, mockBookLevels, mockTokenByAddress, mockTrades } from "../fixtures/market"
import { addDecimal, decimalToNumber, divDecimal, mulDecimal, subDecimal } from "../live/swap.math"
import { isAddress, type Address, type PairRef } from "../types"
import { hasScenario, mockLatency } from "./_infra"

const SVC = "book" as const

/** Only WMON and MON have real depth in the fixtures. */
function isBookPair(ref: PairRef): boolean {
  if (!isAddress(ref.base)) return false
  const t = mockTokenByAddress(ref.base)
  return !!t && (t.symbol === "WMON" || t.symbol === "MON")
}

function emptyBook(ref: PairRef): OrderBook {
  return { pair: ref, bids: [], asks: [], bestBid: null, bestAsk: null, mid: null, spread: null, tickSize: null, source: "none", updatedAt: Date.now() }
}

function buildBook(ref: PairRef): OrderBook {
  if (hasScenario(SVC, "nobook") || !isBookPair(ref)) return emptyBook(ref)
  const { bids, asks } = mockBookLevels()
  const bestBid = bids[0].price
  const bestAsk = asks[0].price
  const mid = mulDecimal(addDecimal(bestBid, bestAsk), "0.5")
  const ratio = divDecimal(subDecimal(bestAsk, bestBid), mid, 10)
  return {
    pair: ref,
    bids,
    asks,
    bestBid,
    bestAsk,
    mid,
    spread: ratio === null ? null : (decimalToNumber(ratio) ?? 0) * 100,
    tickSize: MOCK_BOOK_TICK,
    source: "mock",
    updatedAt: Date.now(),
  }
}

function depthOf(book: OrderBook): DepthSeries {
  const points = (levels: BookLevel[]) => levels.map((l) => ({ price: decimalToNumber(l.price) ?? 0, cumulative: decimalToNumber(l.total) ?? 0 }))
  return { bids: points(book.bids), asks: points(book.asks), mid: decimalToNumber(book.mid), spread: book.spread }
}

export function createMockBookService(ctx: AdapterContext): BookService {
  return {
    hasBook: (ref) =>
      mockLatency(SVC, () => {
        const available = !hasScenario(SVC, "nobook") && isBookPair(ref)
        return { available, source: available ? ("mock" as const) : ("none" as const), marketLabel: available ? "MON / USDC" : null }
      }),

    getOrderBook: (ref) => mockLatency(SVC, () => buildBook(ref)),

    getDepth: (ref) => mockLatency(SVC, () => depthOf(buildBook(ref))),

    getTrades: (ref, opts = {}) =>
      mockLatency(SVC, () => {
        if (hasScenario(SVC, "notrades") || !isBookPair(ref)) return []
        const you: Address | null = hasScenario(SVC, "youtrade") ? (ctx.getActiveAddress() ?? mockAddress("you")) : null
        const trades = mockTrades(Date.now(), you).slice(0, opts.limit ?? 50)
        return hasScenario(SVC, "nosides") ? trades.map((t) => ({ ...t, side: null })) : trades
      }),

    subscribeBook: () => () => undefined,
    subscribeTrades: () => () => undefined,
  }
}
