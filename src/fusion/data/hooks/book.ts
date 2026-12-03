/**
 * Book hooks. Contract: ../contracts/book.ts.
 *
 * `useOrderBook` groups levels by the tick size the user picks (adapters return raw levels). See ../live/book.view.ts for the rules.
 */
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query"
import { useCallback, useEffect } from "react"

import type { BookTrade, OrderBook } from "../contracts"
import { viewOrderBook, type OrderBookViewOptions } from "../live/book.view"
import { keys } from "../keys"
import { getMode } from "../registry"
import { useService } from "../ServicesProvider"
import type { PairRef } from "../types"

const NONE: PairRef = { base: "0x", quote: "0x" }
const MAX_TRADES = 50

export type { OrderBookViewOptions }
export { viewOrderBook }

export function useHasOrderBook(ref: PairRef) {
  const availability = useBookAvailability(ref)
  if (availability.data) return availability.data.available && availability.data.source !== "kuru"
  return getMode("book") === "mock"
}

export function useBookAvailability(ref: PairRef | null | undefined) {
  const svc = useService("book")
  return useQuery({ queryKey: keys.book.availability(ref ?? NONE), queryFn: () => svc.hasBook(ref as PairRef), enabled: !!ref, staleTime: 60_000 })
}

/**
 * Levels, best prices, mid and spread, refreshed every 2 s. Pass `{ tick }` to group by the tick size.
 * `data.source` is `"none"` with empty sides when no book exists: show "No order book".
 */
export function useOrderBook(ref: PairRef | null | undefined, view: OrderBookViewOptions = {}) {
  const svc = useService("book")
  const { tick, levels } = view
  const select = useCallback((book: OrderBook) => viewOrderBook(book, { tick, levels }), [tick, levels])
  return useQuery({
    queryKey: keys.book.orderBook(ref ?? NONE),
    queryFn: () => svc.getOrderBook(ref as PairRef),
    enabled: !!ref,
    refetchInterval: 2_000,
    placeholderData: keepPreviousData,
    select,
  })
}

export function useDepth(ref: PairRef | null | undefined) {
  const svc = useService("book")
  return useQuery({ queryKey: keys.book.depth(ref ?? NONE), queryFn: () => svc.getDepth(ref as PairRef), enabled: !!ref, refetchInterval: 2_000, placeholderData: keepPreviousData })
}

/** Recent trades, newest first, refreshed every 5 s. `data` is `[]` when the source has none. The "You" pill matches `trader` to the active wallet. */
export function useTrades(ref: PairRef | null | undefined) {
  const svc = useService("book")
  return useQuery({ queryKey: keys.book.trades(ref ?? NONE), queryFn: () => svc.getTrades(ref as PairRef, { limit: MAX_TRADES }), enabled: !!ref, refetchInterval: 5_000, placeholderData: keepPreviousData })
}

/** Mount where the book shows. Writes pushed books into the `useOrderBook` cache. */
export function useBookStream(ref: PairRef | null | undefined, enabled = true) {
  const svc = useService("book")
  const queryClient = useQueryClient()
  const base = ref?.base
  const quote = ref?.quote
  const pairAddress = ref?.pairAddress
  useEffect(() => {
    if (!enabled || !base || !quote) return
    const target: PairRef = { base, quote, pairAddress }
    return svc.subscribeBook(target, (book) => queryClient.setQueryData(keys.book.orderBook(target), book))
  }, [svc, queryClient, base, quote, pairAddress, enabled])
}

/** Mount where the Trades tab shows. Prepends pushed trades to the `useTrades` cache, newest first, max 50. */
export function useTradesStream(ref: PairRef | null | undefined, enabled = true) {
  const svc = useService("book")
  const queryClient = useQueryClient()
  const base = ref?.base
  const quote = ref?.quote
  const pairAddress = ref?.pairAddress
  useEffect(() => {
    if (!enabled || !base || !quote) return
    const target: PairRef = { base, quote, pairAddress }
    return svc.subscribeTrades(target, (incoming) =>
      queryClient.setQueryData<BookTrade[]>(keys.book.trades(target), (current) => {
        const seen = new Set((current ?? []).map((t) => t.id))
        return [...incoming.filter((t) => !seen.has(t.id)), ...(current ?? [])].slice(0, MAX_TRADES)
      }),
    )
  }, [svc, queryClient, base, quote, pairAddress, enabled])
}
