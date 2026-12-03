/**
 * Order book views: group levels by a tick size and trim the depth. Pure: no browser, no network.
 * The `useOrderBook` hook runs it inside `select`. Adapters return raw levels and never group them.
 *
 * Bids round down to the tick and asks round up, so a grouped price never crosses the other side. Sizes add up and the totals are
 * recomputed from the best price outward. `mid` and `spread` stay the raw values of the source. `bestBid` and `bestAsk` come from the
 * grouped levels.
 */
import type { BookLevel, OrderBook } from "../contracts/book"
import { addDecimal, ceilToTick, cmpDecimal, floorToTick, isDecimal } from "./swap.math"

export interface OrderBookViewOptions {
  /** Tick size, for example "0.0001". `null` or omitted shows the raw levels. */
  tick?: string | null
  /** Levels to keep on each side, best first. Omitted keeps all. */
  levels?: number
}

function groupSide(levels: readonly BookLevel[], tick: string, side: "bids" | "asks"): BookLevel[] {
  const sums = new Map<string, string>()
  for (const l of levels) {
    const price = side === "bids" ? floorToTick(l.price, tick) : ceilToTick(l.price, tick)
    sums.set(price, addDecimal(sums.get(price) ?? "0", l.size))
  }
  const rows = [...sums.entries()].sort((a, b) => (side === "bids" ? cmpDecimal(b[0], a[0]) : cmpDecimal(a[0], b[0])))
  let total = "0"
  return rows.map(([price, size]) => {
    total = addDecimal(total, size)
    return { price, size, total }
  })
}

/** Group and trim an order book. */
export function viewOrderBook(book: OrderBook, opts: OrderBookViewOptions = {}): OrderBook {
  const tick = opts.tick && isDecimal(opts.tick) && cmpDecimal(opts.tick, "0") > 0 ? opts.tick : null
  if (!tick && opts.levels === undefined) return book
  let bids = tick ? groupSide(book.bids, tick, "bids") : book.bids
  let asks = tick ? groupSide(book.asks, tick, "asks") : book.asks
  if (opts.levels !== undefined) {
    // Totals of a trimmed side stay valid: they run from the best price outward.
    bids = bids.slice(0, opts.levels)
    asks = asks.slice(0, opts.levels)
  }
  return { ...book, bids, asks, bestBid: bids[0]?.price ?? null, bestAsk: asks[0]?.price ?? null }
}
