/**
 * Live `book` adapter. Contract: ../contracts/book.ts.
 *
 * Levels and depth are unavailable until Gwei has its own order book (decision 8c).
 *
 * Recent trades: `GET /api/pairs/{pairAddress}/trades` (backend `/api/pools/{pair}`, 20 swaps at most). The route gives raw token0 and token1
 * amounts and no side or trader, so `side` and `trader` are `null`. The adapter finds the base side by the pair symbols, scales by the token
 * decimals and computes the price from the two amounts. A Next 404 gives an empty list. `/api/spot` trades are random (D4) and are never
 * used. Live mode never generates levels or trades.
 *
 * Recent trades are polled every 5 s.
 */
import { z } from "zod"

import { bookTradeSchema, type AdapterContext, type BookService, type BookTrade } from "../contracts"
import { isAddress, parseResponse, type Address } from "../types"
import { apiRequest, errorForResponse, isRouteMissing, seg } from "./market.http"
import { getTokenInfo, resolvePair, tradable } from "./market.dir"
import { fromUnits, rateFromRaw } from "./swap.math"

const tradeRowSchema = z
  .object({
    id: z.union([z.string(), z.number()]).nullish(),
    txHash: z.string().nullish(),
    timestamp: z.union([z.string(), z.number()]).nullish(),
    /** Raw integer units of token0 and token1. */
    amount0: z.union([z.string(), z.number()]).nullish(),
    amount1: z.union([z.string(), z.number()]).nullish(),
    side: z.string().nullish(),
    trader: z.string().nullish(),
  })
  .passthrough()
const tradesResponseSchema = z
  .object({
    data: z
      .object({
        pair: z.object({ token0Symbol: z.string().nullish(), token1Symbol: z.string().nullish() }).passthrough().nullish(),
        trades: z.array(tradeRowSchema),
      })
      .passthrough(),
  })
  .passthrough()

const DEFAULT_TRADES = 50

/** Match MON and WMON when the trades source and token metadata use different symbols. */
function tradeSymbol(symbol: string): string {
  const s = symbol.toUpperCase()
  return s === "WMON" ? "MON" : s
}

export function createLiveBookService(ctx: AdapterContext): BookService {
  return {
    async hasBook() {
      return { available: false, source: "none", marketLabel: null }
    },

    async getOrderBook(ref) {
      return { pair: ref, bids: [], asks: [], bestBid: null, bestAsk: null, mid: null, spread: null, tickSize: null, source: "none", updatedAt: null }
    },

    async getDepth() {
      return { bids: [], asks: [], mid: null, spread: null }
    },

    async getTrades(ref, opts = {}): Promise<BookTrade[]> {
      if (!isAddress(ref.base) || !isAddress(ref.quote)) return []
      const resolved = await resolvePair({ ...ref, base: tradable(ref.base), quote: tradable(ref.quote) })
      if (!resolved || resolved.inverted) return []
      const limit = Math.min(100, Math.max(1, opts.limit ?? DEFAULT_TRADES))
      const source = "GET /api/pairs/{pairAddress}/trades"
      const res = await apiRequest(`/api/pairs/${seg(resolved.pairAddress)}/trades?limit=${limit}`)
      // No real trade source without the route. Never fall back to the random trades of /api/spot.
      if (isRouteMissing(res)) return []
      if (!res.ok) throw errorForResponse(res, source)
      const body = parseResponse(tradesResponseSchema, res.body, source)
      const [baseInfo, quoteInfo] = await Promise.all([getTokenInfo(resolved.base, { rpc: ctx.rpc }), getTokenInfo(resolved.quote, { rpc: ctx.rpc })])
      if (!baseInfo || !quoteInfo) return []

      // The route gives the raw amounts of token0 and token1 and no side. Find which one is the base by the pair symbols.
      const sym = (s: string | null | undefined) => (s ? tradeSymbol(s) : "")
      const t0 = sym(body.data.pair?.token0Symbol)
      const t1 = sym(body.data.pair?.token1Symbol)
      const base = tradeSymbol(baseInfo.symbol)
      const quote = tradeSymbol(quoteInfo.symbol)
      let baseIsToken0: boolean
      if (t0 === base && (t1 === "" || t1 === quote)) baseIsToken0 = true
      else if (t1 === base && (t0 === "" || t0 === quote)) baseIsToken0 = false
      else return []

      const raw = (v: string | number | null | undefined): bigint | null => {
        const text = v === null || v === undefined ? "" : String(v).trim().replace(/^-/, "")
        return /^\d+$/.test(text) ? BigInt(text) : null
      }
      const trades: BookTrade[] = []
      body.data.trades.forEach((row, index) => {
        const baseRaw = raw(baseIsToken0 ? row.amount0 : row.amount1)
        const quoteRaw = raw(baseIsToken0 ? row.amount1 : row.amount0)
        const t = typeof row.timestamp === "string" ? Number(row.timestamp) : (row.timestamp ?? null)
        if (baseRaw === null || quoteRaw === null || baseRaw === BigInt(0) || t === null || !Number.isFinite(t)) return
        // Quote per base from the two amounts, so the result does not depend on how the route orders the pair.
        const price = rateFromRaw(baseRaw, baseInfo.decimals, quoteRaw, quoteInfo.decimals)
        if (price === null || price === "0") return
        trades.push({
          id: String(row.id ?? row.txHash ?? `${t}-${index}`),
          time: t < 1e12 ? t * 1000 : t,
          side: row.side === "buy" || row.side === "sell" ? row.side : null,
          price,
          size: fromUnits(baseRaw, baseInfo.decimals),
          trader: row.trader && isAddress(row.trader) ? (row.trader.toLowerCase() as Address) : null,
          txHash: row.txHash && /^0x[a-fA-F0-9]{64}$/.test(row.txHash) ? (row.txHash as `0x${string}`) : null,
        })
      })
      trades.sort((a, b) => b.time - a.time)
      return parseResponse(z.array(bookTradeSchema), trades.slice(0, limit), `${source} (normalised)`)
    },

    subscribeBook() {
      return () => undefined
    },

    subscribeTrades() {
      return () => undefined
    },
  }
}
