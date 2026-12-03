"use client"

/**
 * The data of the Markets page in one hook: the rows (paged list, or the result of the Filter tokens field), the count, the state
 * (loading, error, stale, empty) and the footer text. The two layouts only draw it.
 *
 * States, in order:
 *   loading   no data yet and the first read runs. Skeleton rows.
 *   error     no data and the read failed. "Couldn't load markets" with "Try again".
 *   rows      data. `stale` is true when a refresh failed: the rows stay and a banner says "Prices from 2m ago".
 *   empty     the read worked and there is no row: an empty tab, no match for the filters or for the text.
 */
import { useQueryClient } from "@tanstack/react-query"
import { useCallback, useEffect, useMemo, useState } from "react"

import {
  keys,
  useMarketSearchRows,
  useMarketTabCounts,
  useMarketTokensInfinite,
  useMarketStream,
  useSparklines,
  useWatchedAddresses,
  useWatchlist,
  type MarketFilters,
  type MarketToken,
} from "@/fusion/data"

import { activeChangeCount, DEFAULT_FILTERS, DEFAULT_SORT, defaultDirFor, type MarketsParams } from "./params"

export type ViewState = "loading" | "error" | "rows" | "empty"

export interface MarketsView {
  state: ViewState
  rows: MarketToken[]
  /** Rows that match, over every page. `null` while unknown. */
  total: number | null
  /** The "All" count of the first tab. `null` hides it. */
  allCount: number | null
  /** ms of the last good read. `null` before the first one. */
  updatedAt: number | null
  /** A refresh failed and the rows are old. */
  stale: boolean
  /** The list is being read again (refresh, retry). */
  refreshing: boolean
  refresh: () => void
  hasMore: boolean
  loadMore: () => void
  loadingMore: boolean
  /** The server search for the filter text runs. */
  searching: boolean
  /** The text of the filter field that the rows follow (after the delay), trimmed. */
  query: string
  /** The text in the filter field is not empty (after the delay). */
  filtering: boolean
  /** The 7d series for the rows, by lower case address. Empty when no source exists: the column hides. */
  sparks: Record<string, number[]>
  /** The 7d read finished for loaded rows and returned no series at all: the source is missing and the column can hide. */
  sparksMissing: boolean
  /** The number of changes on the "Sort and filter" badge. */
  changeCount: number
  filtersActive: boolean
}

const QUERY_DELAY_MS = 250
/** A retry shows its "Trying again" state for at least this long, so a read that fails at once still gives feedback. */
const RETRY_HOLD_MS = 600

/** The text after a short pause, so a typed word starts one search and not one for each letter. */
export function useDebounced<T>(value: T, ms = QUERY_DELAY_MS): T {
  const [settled, setSettled] = useState(value)
  useEffect(() => {
    const id = window.setTimeout(() => setSettled(value), ms)
    return () => window.clearTimeout(id)
  }, [value, ms])
  return settled
}

export function hasFilters(filters: MarketFilters): boolean {
  return filters.mcap !== DEFAULT_FILTERS.mcap || filters.liq !== DEFAULT_FILTERS.liq || filters.chg !== DEFAULT_FILTERS.chg
}

export function useMarketsView(params: MarketsParams, queryText: string): MarketsView {
  const queryClient = useQueryClient()
  useMarketStream()

  const watchlist = useWatchlist()
  const watched = useWatchedAddresses("spot")
  const onWatchlist = params.tab === "watchlist"
  const filtersActive = hasFilters(params.filters)
  const isDefaultSort = params.sort === DEFAULT_SORT && params.dir === defaultDirFor(DEFAULT_SORT)

  // The list for the tab, sort and filters. The Watchlist tab waits for the saved tokens.
  const listQuery = useMemo(
    () => ({
      tab: params.tab,
      // The default sort (24h volume, high to low) is the source order. Leaving it out keeps the cheap first page of the live adapter.
      sort: isDefaultSort ? undefined : params.sort,
      dir: isDefaultSort ? undefined : params.dir,
      filters: filtersActive ? params.filters : undefined,
      addresses: onWatchlist ? watched : undefined,
    }),
    [params.tab, params.sort, params.dir, params.filters, filtersActive, isDefaultSort, onWatchlist, watched]
  )
  const list = useMarketTokensInfinite({ ...listQuery, enabled: !onWatchlist || watched !== undefined })

  // The Filter tokens field. It replaces the paged list while it has text.
  const text = queryText.trim()
  const search = useMarketSearchRows(text, listQuery)
  const filtering = text.length > 0

  const counts = useMarketTabCounts()

  const pages = list.data?.pages
  const paged = useMemo(() => (pages ? pages.flatMap((p) => p.items) : []), [pages])
  const rows = filtering ? search.items : paged
  const total = filtering ? search.items.length : (pages?.[pages.length - 1]?.total ?? null)

  const sparkAddresses = useMemo(() => rows.map((r) => r.address), [rows])
  const sparkQuery = useSparklines(sparkAddresses)
  const sparks = sparkQuery.data ?? {}
  const sparksMissing = sparkQuery.isSuccess && sparkAddresses.length > 0 && Object.keys(sparks).length === 0

  const refresh = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: keys.market.all })
  }, [queryClient])
  // The retrying state lasts at least RETRY_HOLD_MS after a click.
  const [holding, setHolding] = useState(false)
  useEffect(() => {
    if (!holding) return
    const id = window.setTimeout(() => setHolding(false), RETRY_HOLD_MS)
    return () => window.clearTimeout(id)
  }, [holding])

  const retryingAfterError = list.isPending && list.isFetching && list.errorUpdateCount > 0 && !filtering
  let state: ViewState
  const watchlistFailed = onWatchlist && watchlist.isError && watched === undefined
  if (watchlistFailed) state = "error"
  else if (onWatchlist && watched === undefined) state = "loading"
  // A retry after a failure keeps the error panel (its button reads "Trying again"). The query goes back to pending while it reads.
  else if (list.isPending && retryingAfterError) state = "error"
  else if (list.isPending) state = "loading"
  else if (list.isError && !list.data) state = "error"
  else state = rows.length === 0 && !(filtering && search.isSearching) ? "empty" : "rows"
  // Searching with no loaded match yet is a loading list, not an empty one.
  if (filtering && search.isSearching && rows.length === 0 && state === "empty") state = "rows"

  const updatedAt = list.dataUpdatedAt > 0 ? list.dataUpdatedAt : null
  const lastPage = pages?.[pages.length - 1]

  return {
    state,
    rows,
    total,
    allCount: counts.data?.all ?? null,
    updatedAt,
    stale: !!list.data && list.isRefetchError,
    refreshing: list.isRefetching || retryingAfterError || holding,
    refresh: () => {
      setHolding(true)
      if (watchlistFailed) void watchlist.refetch()
      refresh()
    },
    hasMore: !filtering && !!lastPage?.hasMore,
    loadMore: () => {
      if (!filtering && list.hasNextPage && !list.isFetchingNextPage) void list.fetchNextPage()
    },
    loadingMore: !filtering && list.isFetchingNextPage,
    searching: filtering && search.isSearching,
    query: text,
    filtering,
    sparks,
    sparksMissing,
    changeCount: activeChangeCount(params),
    filtersActive,
  }
}
