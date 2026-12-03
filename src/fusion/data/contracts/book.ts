/**
 * `book` service: order book, depth and recent trades. Read-only market data.
 *
 * Gwei will use its own order book (decision 8c). Until then, live mode serves recent trades only.
 */
import { z } from "zod"

import type { PairRef, Unsubscribe } from "../types"
import { addressSchema, decimalSchema, hexSchema, pairRefSchema } from "../types"
import type { ServiceFactory } from "./context"

export const bookSourceSchema = z.enum(["kuru", "gwei", "mock", "none"])
export type BookSource = z.infer<typeof bookSourceSchema>

export const bookAvailabilitySchema = z.object({
  /** `false` hides Orderbook and Depth and makes the limit ticket unavailable. */
  available: z.boolean(),
  source: bookSourceSchema,
  /** The market label reported by the book source. */
  marketLabel: z.string().nullable(),
})
export type BookAvailability = z.infer<typeof bookAvailabilitySchema>

export const bookLevelSchema = z.object({
  price: decimalSchema,
  /** Size in base token. */
  size: decimalSchema,
  /** Running total of size from the best price outward. */
  total: decimalSchema,
})
export type BookLevel = z.infer<typeof bookLevelSchema>

export const orderBookSchema = z.object({
  pair: pairRefSchema,
  /** Best (highest) price first. */
  bids: z.array(bookLevelSchema),
  /** Best (lowest) price first. */
  asks: z.array(bookLevelSchema),
  bestBid: decimalSchema.nullable(),
  bestAsk: decimalSchema.nullable(),
  /** (best ask + best bid) / 2. `null` when a side is empty. */
  mid: decimalSchema.nullable(),
  /** Spread in percent. */
  spread: z.number().nullable(),
  /** Grid of the source, for the tick size menu. `null` when unknown. */
  tickSize: decimalSchema.nullable(),
  source: bookSourceSchema,
  updatedAt: z.number().nullable(),
})
export type OrderBook = z.infer<typeof orderBookSchema>

export const depthPointSchema = z.object({
  price: z.number(),
  /** Cumulative size at this price. */
  cumulative: z.number(),
})
export type DepthPoint = z.infer<typeof depthPointSchema>

export const depthSeriesSchema = z.object({
  /** Highest price first. */
  bids: z.array(depthPointSchema),
  /** Lowest price first. */
  asks: z.array(depthPointSchema),
  mid: z.number().nullable(),
  spread: z.number().nullable(),
})
export type DepthSeries = z.infer<typeof depthSeriesSchema>

export const bookTradeSchema = z.object({
  id: z.string(),
  /** ms. */
  time: z.number(),
  /** `null` when the source has no side (`/api/pools/{pair}` recentSwaps has none). */
  side: z.enum(["buy", "sell"]).nullable(),
  price: decimalSchema,
  size: decimalSchema,
  /** The trader. The "You" pill shows when it equals the active wallet. `null` when unknown. */
  trader: addressSchema.nullable(),
  txHash: hexSchema.nullable(),
})
export type BookTrade = z.infer<typeof bookTradeSchema>

export interface BookService {
  /**
   * Does a book exist for the pair? Limit orders and the depth chart depend on it.
   * Live mode reports `source: "none"` until the Gwei book is available.
   */
  hasBook(ref: PairRef): Promise<BookAvailability>

  /**
   * Levels, best prices, mid and spread. Replaces `book.levels(pair)` and `book.mid(pair)`.
   * The hook groups levels by the tick size the user picks. The adapter returns raw levels.
   * Live mode returns `source: "none"` with empty arrays.
   */
  getOrderBook(ref: PairRef): Promise<OrderBook>

  /** Depth chart series, built from the same levels. Live source: `getOrderBook`. Empty arrays when no book exists. */
  getDepth(ref: PairRef): Promise<DepthSeries>

  /**
   * Recent trades for the Trades tab, newest first.
   * Live source: `GET /api/pairs/{pairAddress}/trades?limit=50`.
   */
  getTrades(ref: PairRef, opts?: { limit?: number }): Promise<BookTrade[]>

  /** Book updates. The live adapter does not subscribe. */
  subscribeBook(ref: PairRef, listener: (book: OrderBook) => void): Unsubscribe

  /** New trades. The live adapter polls instead. */
  subscribeTrades(ref: PairRef, listener: (trades: BookTrade[]) => void): Unsubscribe
}

export type BookServiceFactory = ServiceFactory<BookService>
