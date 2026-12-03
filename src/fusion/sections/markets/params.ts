"use client"

/**
 * Markets state in the URL: `tab`, `sort`, `dir`, `mcap`, `liq`, `chg` and `q`. Every value that equals its default stays out of the URL,
 * so `/markets` is the clean address of the default list. Columns and the quick buy amount are device values, not URL values.
 *
 * `useMarketsParams()` reads the query and gives the writers. A tab change or a header sort pushes a history entry, so Back works. The writers use the native History API: it syncs with `useSearchParams()` and makes no server request.
 * A change inside the Sort and filter dialog and the typing in the filter field replace the entry, so one visit does not fill the history.
 */
import { usePathname, useSearchParams } from "next/navigation"
import { useCallback, useMemo, useRef } from "react"

import { marketFiltersSchema, marketSortSchema, marketTabSchema, type MarketFilters, type MarketSort, type MarketTab } from "@/fusion/data"

export type SortDir = "asc" | "desc"

export interface MarketsParams {
  tab: MarketTab
  sort: MarketSort
  dir: SortDir
  filters: MarketFilters
  /** The text of the Filter tokens field. */
  q: string
}

export const DEFAULT_SORT: MarketSort = "vol"

/** The direction a sort key starts with: names and age ascending, everything else descending. */
export function defaultDirFor(sort: MarketSort): SortDir {
  return sort === "name" || sort === "age" ? "asc" : "desc"
}

/** "Swaps" has one direction (high to low). */
export function dirsFor(sort: MarketSort): readonly SortDir[] {
  if (sort === "swaps") return ["desc"]
  return sort === "name" ? ["asc", "desc"] : ["desc", "asc"]
}

export const DEFAULT_FILTERS: MarketFilters = { mcap: "all", liq: "all", chg: "all" }

export const MAX_QUERY_LENGTH = 64

function pick<T extends string>(values: readonly T[], raw: string | null, fallback: T): T {
  return raw !== null && (values as readonly string[]).includes(raw) ? (raw as T) : fallback
}

/** Parse a query string. A bad value falls back to its default. */
export function parseMarketsParams(search: { get(name: string): string | null }): MarketsParams {
  const tab = pick(marketTabSchema.options, search.get("tab"), "all")
  const sort = pick(marketSortSchema.options, search.get("sort"), DEFAULT_SORT)
  const dirRaw = search.get("dir")
  const wanted: SortDir = dirRaw === "asc" || dirRaw === "desc" ? dirRaw : defaultDirFor(sort)
  const dir = dirsFor(sort).includes(wanted) ? wanted : defaultDirFor(sort)
  const filters: MarketFilters = {
    mcap: pick(marketFiltersSchema.shape.mcap.removeDefault().options, search.get("mcap"), "all"),
    liq: pick(marketFiltersSchema.shape.liq.removeDefault().options, search.get("liq"), "all"),
    chg: pick(marketFiltersSchema.shape.chg.removeDefault().options, search.get("chg"), "all"),
  }
  const q = (search.get("q") ?? "").slice(0, MAX_QUERY_LENGTH)
  return { tab, sort, dir, filters, q }
}

/** Build the query string of `params`, without the defaults. */
export function buildMarketsQuery(params: MarketsParams): string {
  const out = new URLSearchParams()
  if (params.tab !== "all") out.set("tab", params.tab)
  if (params.sort !== DEFAULT_SORT) out.set("sort", params.sort)
  if (params.dir !== defaultDirFor(params.sort)) out.set("dir", params.dir)
  if (params.filters.mcap !== "all") out.set("mcap", params.filters.mcap)
  if (params.filters.liq !== "all") out.set("liq", params.filters.liq)
  if (params.filters.chg !== "all") out.set("chg", params.filters.chg)
  if (params.q) out.set("q", params.q)
  return out.toString()
}

/** Number of changes that the badge on "Sort and filter" counts: any filter (one) plus a sort that is not the default (one). */
export function activeChangeCount(params: Pick<MarketsParams, "sort" | "dir" | "filters">): number {
  const filtered = params.filters.mcap !== "all" || params.filters.liq !== "all" || params.filters.chg !== "all"
  const sorted = params.sort !== DEFAULT_SORT || params.dir !== defaultDirFor(params.sort)
  return (filtered ? 1 : 0) + (sorted ? 1 : 0)
}

export interface MarketsParamsApi {
  params: MarketsParams
  /** Change values. `history: "push"` adds an entry (default), `"replace"` swaps the current one. */
  update(patch: Partial<MarketsParams>, history?: "push" | "replace"): void
  /** Sort and filters back to the default. The tab and the text stay. */
  clearSortFilter(history?: "push" | "replace"): void
}

export function useMarketsParams(): MarketsParamsApi {
  const search = useSearchParams()
  const pathname = usePathname()
  const key = search.toString()
  const params = useMemo(() => parseMarketsParams(new URLSearchParams(key)), [key])
  // The writers read the latest params from a ref, so two changes in one event do not drop the first.
  const latest = useRef(params)
  latest.current = params

  const update = useCallback(
    (patch: Partial<MarketsParams>, history: "push" | "replace" = "push") => {
      const next: MarketsParams = { ...latest.current, ...patch, filters: { ...latest.current.filters, ...patch.filters } }
      // A new sort key starts with its own direction unless the caller gave one.
      if (patch.sort && patch.sort !== latest.current.sort && patch.dir === undefined) next.dir = defaultDirFor(patch.sort)
      if (!dirsFor(next.sort).includes(next.dir)) next.dir = defaultDirFor(next.sort)
      latest.current = next
      const qs = buildMarketsQuery(next)
      const url = qs ? `${pathname}?${qs}` : pathname
      // The native History API integrates with the Next.js router: `useSearchParams()` updates at once and no server request runs.
      // Replace passes `null` as the state: Next 16 skips the sync for a state that carries its own `__NA` marker.
      if (history === "replace") window.history.replaceState(null, "", url)
      else window.history.pushState(null, "", url)
    },
    [pathname]
  )

  const clearSortFilter = useCallback(
    (history: "push" | "replace" = "replace") => update({ sort: DEFAULT_SORT, dir: defaultDirFor(DEFAULT_SORT), filters: { ...DEFAULT_FILTERS } }, history),
    [update]
  )

  return { params, update, clearSortFilter }
}
