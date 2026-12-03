/**
 * Market hooks. UI reads market data only through these hooks. Contract: ../contracts/market.ts.
 *
 * Caching: lists go stale after 5 s and refetch every 15 s (infinite lists every 30 s) while the tab is visible. The WebSocket
 * stream (`useMarketStream`) writes ticks into every cached list by `address`. It never replaces a list, because the first
 * message of the server is a partial snapshot.
 */
import { keepPreviousData, useInfiniteQuery, useQuery, useQueryClient, type InfiniteData, type QueryClient } from "@tanstack/react-query"
import { useEffect, useMemo } from "react"

import { MARKETS_PAGE_SIZE, NATIVE_ADDRESS, QUICK_BUY_MAX_PRICE_IMPACT_BPS, QUICK_BUY_SLIPPAGE_BPS } from "../../lib/constants"
import type { CandleQuery, MarketToken, StatusTickerOptions, TokenListQuery, TokenPatch } from "../contracts"
import { keys } from "../keys"
import { applyMarketQuery } from "../live/market.logic"
import { useService } from "../ServicesProvider"
import { ServiceError, type Address, type Candle, type Decimal, type Paged, type PairRef } from "../types"
import { usePlanRunner, type PlanRunnerOptions } from "./_plan"
import { useWatchlist } from "./watchlist"

const LIST_REFETCH_MS = 15_000
const INFINITE_REFETCH_MS = 30_000
/** Search a single character in the rows that are already loaded (the server needs 2 or more). */
const LOCAL_SEARCH_LIMIT = 20

function dedupePages(data: InfiniteData<Paged<MarketToken>>): InfiniteData<Paged<MarketToken>> {
  const seen = new Set<string>()
  return {
    ...data,
    pages: data.pages.map((page) => ({
      ...page,
      items: page.items.filter((t) => {
        if (seen.has(t.address)) return false
        seen.add(t.address)
        return true
      }),
    })),
  }
}

/** One page of tokens. For "Show N tokens" call it with `limit: 1` and read `total`. `opts.enabled: false` makes no request. */
export function useMarketTokens(query: TokenListQuery = {}, opts: { enabled?: boolean } = {}) {
  const svc = useService("market")
  return useQuery({
    queryKey: keys.market.tokens(query),
    queryFn: () => svc.listTokens(query),
    enabled: opts.enabled ?? true,
    placeholderData: keepPreviousData,
    staleTime: 5_000,
    refetchInterval: LIST_REFETCH_MS,
  })
}

/**
 * Pages of tokens for "Load more" and scroll. `pageSize` default 13.
 * `data.pages[n].updatedAt` feeds "Updated 4s ago". On an error with data in the cache the table keeps its rows:
 * show the "Prices from 2m ago" banner from `isError` and `dataUpdatedAt`.
 */
export function useMarketTokensInfinite(query: Omit<TokenListQuery, "offset" | "limit"> & { pageSize?: number; enabled?: boolean } = {}) {
  const svc = useService("market")
  const { pageSize = MARKETS_PAGE_SIZE, enabled = true, ...rest } = query
  return useInfiniteQuery({
    queryKey: keys.market.tokensInfinite({ ...rest, limit: pageSize }),
    queryFn: ({ pageParam }) => svc.listTokens({ ...rest, offset: pageParam, limit: pageSize }),
    initialPageParam: 0,
    getNextPageParam: (last: Paged<MarketToken>) => (last.hasMore ? last.offset + last.limit : undefined),
    // The backend pages can repeat a token. A repeat would break a list key, so keep the first copy only.
    select: dedupePages,
    enabled,
    staleTime: 5_000,
    refetchInterval: INFINITE_REFETCH_MS,
    // One quiet retry, then the error panel or the "Couldn't refresh" banner shows. The default of 3 retries would hide it for 7 seconds.
    retry: 1,
    retryDelay: 1_000,
  })
}

/** Tab counts. `watchlist` comes from the watchlist (spot items), the rest from the token list. */
export function useMarketTabCounts() {
  const svc = useService("market")
  const watch = useWatchlist()
  const query = useQuery({ queryKey: keys.market.tabCounts, queryFn: () => svc.getTabCounts(), staleTime: 15_000 })
  const watchCount = watch.data ? watch.data.filter((i) => i.kind === "spot").length : null
  const data = useMemo(() => (query.data ? { ...query.data, watchlist: watchCount } : query.data), [query.data, watchCount])
  return { ...query, data }
}

function filterLoaded(queryClient: QueryClient, q: string): MarketToken[] {
  const needle = q.toLowerCase()
  const seen = new Set<string>()
  const out: MarketToken[] = []
  const add = (rows: MarketToken[]) => {
    for (const t of rows) {
      if (seen.has(t.address)) continue
      if (t.symbol.toLowerCase().includes(needle) || t.name.toLowerCase().includes(needle)) {
        seen.add(t.address)
        out.push(t)
      }
    }
  }
  for (const [, data] of queryClient.getQueriesData<Paged<MarketToken> | InfiniteData<Paged<MarketToken>>>({ queryKey: keys.market.tokensAll })) {
    if (!data) continue
    if ("pages" in data) data.pages.forEach((p) => add(p.items))
    else add(data.items)
  }
  return out.slice(0, LOCAL_SEARCH_LIMIT)
}

/**
 * Search by name, symbol or address. The caller debounces 300 ms.
 * One character searches the rows that are already loaded. Two or more go to the server.
 */
export function useTokenSearch(query: string) {
  const svc = useService("market")
  const queryClient = useQueryClient()
  const q = query.trim()
  return useQuery({
    queryKey: keys.market.search(q),
    queryFn: async () => (q.length === 1 ? filterLoaded(queryClient, q) : svc.searchTokens(q)),
    enabled: q.length >= 1,
    staleTime: q.length === 1 ? 0 : 10_000,
    placeholderData: keepPreviousData,
  })
}

export interface MarketSearchRows {
  /** The rows to show: the search result (or the loaded matches) after the tab, the filters and the sort. */
  items: MarketToken[]
  /** True while the server search for 2 or more characters runs. `items` holds the loaded matches until it answers. */
  isSearching: boolean
  /** The server search failed. `items` holds the loaded matches. */
  isError: boolean
}

/**
 * The Filter tokens field of Markets. One character filters the rows that are loaded. Two or more characters search every token on the
 * server (`useTokenSearch`); the loaded matches show first while the server works. The result then goes through the same tab (`addresses`
 * for the Watchlist tab), filters and sort as the list. Pass `text: ""` to switch it off.
 */
export function useMarketSearchRows(text: string, list: Omit<TokenListQuery, "offset" | "limit"> = {}): MarketSearchRows {
  const queryClient = useQueryClient()
  const q = text.trim()
  const search = useTokenSearch(q)
  const serverReady = q.length >= 2 && search.isSuccess && !search.isPlaceholderData
  const isError = q.length >= 2 && search.isError && !search.isPlaceholderData
  const isSearching = q.length >= 2 && !serverReady && !isError
  const dataAt = search.dataUpdatedAt
  const { tab, sort, dir, filters, addresses } = list
  const items = useMemo(() => {
    if (!q) return []
    // `dataAt` is only a trigger: the loaded rows change when a page arrives.
    void dataAt
    const source = q.length === 1 ? (search.data ?? []) : serverReady ? (search.data ?? []) : filterLoaded(queryClient, q)
    return applyMarketQuery(source, { tab, sort, dir, filters, addresses })
  }, [q, serverReady, search.data, dataAt, queryClient, tab, sort, dir, filters, addresses])
  return { items, isSearching, isError }
}

/** One token by address. `data` is `null` when no source knows it. */
export function useToken(address: Address | null | undefined) {
  const svc = useService("market")
  return useQuery({ queryKey: keys.market.token(address ?? ("0x" as Address)), queryFn: () => svc.getToken(address as Address), enabled: !!address, staleTime: 30_000 })
}

export function useMarketSummary() {
  const svc = useService("market")
  return useQuery({ queryKey: keys.market.summary, queryFn: () => svc.getSummary(), staleTime: 30_000 })
}

export function useTicker(options?: StatusTickerOptions) {
  const svc = useService("market")
  const queryKey = options ? [...keys.market.ticker, "status", options.limit] : keys.market.ticker
  return useQuery({ queryKey, queryFn: () => svc.getTicker(options), staleTime: 30_000, refetchInterval: 60_000 })
}

/**
 * 7 day sparklines for one page of rows, in one call. `data` is `{}` when no source exists: hide the Sparkline column then.
 * Pass the addresses of the visible rows. The key sorts them, so a different order does not refetch.
 */
export function useSparklines(addresses: Address[]) {
  const svc = useService("market")
  return useQuery({
    queryKey: keys.market.sparklines(addresses),
    queryFn: () => svc.getSparklines(addresses, "7d"),
    enabled: addresses.length > 0,
    staleTime: 5 * 60_000,
    placeholderData: keepPreviousData,
  })
}

function mergePatches(items: MarketToken[], patches: TokenPatch[]): MarketToken[] {
  const byAddress = new Map(patches.map((p) => [p.address.toLowerCase(), p]))
  return items.map((item) => {
    const patch = byAddress.get(item.address.toLowerCase())
    return patch ? ({ ...item, ...patch } as MarketToken) : item
  })
}

/**
 * Mount once on Markets (and anywhere a live list shows). Merges live ticks into every cached token list by `address`.
 * It never replaces a list and never shrinks it. `updatedAt` moves to the time of the tick.
 */
export function useMarketStream(enabled = true) {
  const svc = useService("market")
  const queryClient = useQueryClient()
  useEffect(() => {
    if (!enabled) return
    return svc.subscribeTokens((patches) => {
      const at = Date.now()
      queryClient.setQueriesData<Paged<MarketToken> | InfiniteData<Paged<MarketToken>>>({ queryKey: keys.market.tokensAll }, (data) => {
        if (!data) return data
        if ("pages" in data) return { ...data, pages: data.pages.map((p) => ({ ...p, items: mergePatches(p.items, patches), updatedAt: at })) }
        return { ...data, items: mergePatches(data.items, patches), updatedAt: at }
      })
    })
  }, [svc, queryClient, enabled])
}

const NONE: PairRef = { base: "0x", quote: "0x" }

/** Header numbers and the pair identity. A pair that does not exist rejects with `not_found`. An unknown token resolves with dash values. */
export function usePairStats(ref: PairRef | null | undefined) {
  const svc = useService("market")
  return useQuery({
    queryKey: keys.market.pair(ref ?? NONE),
    queryFn: () => svc.getPair(ref as PairRef),
    enabled: !!ref,
    staleTime: 5_000,
    placeholderData: keepPreviousData,
    retry: (count, error) => (error as { code?: string }).code === "not_found" ? false : count < 2,
  })
}

/** Mount on Trade and the alert panel. Writes live pair stats into the `usePairStats` cache. */
export function usePairStream(ref: PairRef | null | undefined) {
  const svc = useService("market")
  const queryClient = useQueryClient()
  const base = ref?.base
  const quote = ref?.quote
  const pairAddress = ref?.pairAddress
  useEffect(() => {
    if (!base || !quote) return
    const target: PairRef = { base, quote, pairAddress }
    return svc.subscribePair(target, (stats) => queryClient.setQueryData(keys.market.pair(target), stats))
  }, [svc, queryClient, base, quote, pairAddress])
}

/** Candles for the chart or the alert default price. The default interval is 4H (`"240"`). */
export function useCandles(ref: PairRef | null | undefined, query: CandleQuery) {
  const svc = useService("market")
  return useQuery<Candle[]>({
    queryKey: keys.market.candles(ref ?? NONE, query),
    queryFn: () => svc.getCandles(ref as PairRef, query),
    enabled: !!ref,
    staleTime: 15_000,
  })
}

/** MON in USD. `data` is `null` when no source. */
export function useMonUsd() {
  const svc = useService("market")
  return useQuery({ queryKey: keys.market.monUsd, queryFn: () => svc.getMonUsd(), staleTime: 15_000, refetchInterval: 30_000 })
}

export function useTokenMetadata(address: Address | null | undefined) {
  const svc = useService("market")
  return useQuery({ queryKey: keys.market.metadata(address ?? ("0x" as Address)), queryFn: () => svc.getTokenMetadata(address as Address), enabled: !!address, staleTime: 5 * 60_000 })
}

/** Safety rows. The UI hides the row of a `null` field. */
export function useTokenSafety(address: Address | null | undefined) {
  const svc = useService("market")
  return useQuery({ queryKey: keys.market.safety(address ?? ("0x" as Address)), queryFn: () => svc.getTokenSafety(address as Address), enabled: !!address, staleTime: 5 * 60_000 })
}

export interface QuickBuyParams {
  /** The token to buy. */
  token: Address
  /** MON to spend, a decimal string. */
  amount: Decimal
}

/**
 * Markets quick buy: one buy of `token` for `amount` MON, with no confirm step (BRIEF-NOCONFIRM). The run asks for a quote with the fixed quick buy
 * slippage (`QUICK_BUY_SLIPPAGE_BPS`, 1%) and builds the swap plan from that quote. A quote that measured a price impact above the quick buy
 * max (`QUICK_BUY_MAX_PRICE_IMPACT_BPS`, 5%) stops before any signature with the error `price_impact`. An estimate from USD prices never
 * stops it. The pay token is native MON, so the plan
 * is up to three transactions: wrap MON to WMON, approve WMON for the aggregator (skipped when the allowance is enough), then the swap.
 * `APPROVAL_MODE = "exact"` approves the amount of the buy only.
 *
 *   const run = useQuickBuyRun({ onSettled: (outcome) => ... })
 *   run.start({ token, amount: "0.5" })      // `run.isRunning` is true until the receipt
 *   run.buildError                           // the quote or the plan failed before any transaction
 *   outcome.outputs.swap                     // `SwapStepOutput`: the amount received
 */
export function useQuickBuyRun(options?: PlanRunnerOptions) {
  const swap = useService("swap")
  return usePlanRunner(async (p: QuickBuyParams) => {
    const params = {
      tokenIn: NATIVE_ADDRESS as Address,
      tokenOut: p.token,
      amountIn: p.amount,
      slippageBps: QUICK_BUY_SLIPPAGE_BPS,
      maxPriceImpactBps: QUICK_BUY_MAX_PRICE_IMPACT_BPS,
    }
    const quote = await swap.getQuote(params)
    if (quote.priceImpactSource === "quote" && quote.priceImpactBps !== null && quote.priceImpactBps > QUICK_BUY_MAX_PRICE_IMPACT_BPS) {
      throw new ServiceError("price_impact", "Price impact is above the 5% quick buy max.")
    }
    return swap.plan({ ...params, quote })
  }, options)
}
