/**
 * Pure list logic for the Markets table: tabs, filters, sort and paging. No browser, no network.
 * The live adapter runs it over the full token list, and the mock adapter runs it over the fixtures, so both behave the same.
 *
 * Rules come from the boards (N-Markets-SortFilter) and the owner ranges:
 * - Market cap: a token with no market cap (null or 0) fails every value except "all". Buckets are half open:
 *   under $100K, $100K to under $1M, $1M to under $10M, $10M and over.
 * - Liquidity: High above $1M, Medium above $500K, Low above $100K, else Very low. A token with no liquidity value counts as Very low.
 * - 24h change: Positive above 0, Negative below 0, Above +5% above 5, Below -5% below -5. A token with no change fails every value except "all".
 * - Tabs (owner question 1 is open, so these are proposals): "new" is age of 7 days or less, youngest first.
 *   "trending" is a rising 24h volume (volume change above 0) with at least $1,000 of volume, strongest rise first. Stablecoins never trend.
 *   "watchlist" is the token list restricted to `query.addresses`.
 */
import type { MarketFilters, MarketSort, MarketTabCounts, MarketToken, TokenListQuery } from "../contracts/market"
import type { Paged } from "../types"
import { isStableToken } from "./market.dir"
import { decimalToNumber } from "./swap.math"

export const NEW_TOKEN_MAX_DAYS = 7
export const TRENDING_MIN_VOLUME_USD = 1_000
/** Euro and pound stablecoins. The backend types them "utility" or "unknown", and `isStableToken` knows only the dollar ones. */
const FIAT_STABLE_SYMBOLS = new Set(["EURM", "GBPM", "EURW"])

/** Backend `sortBy` for each sort key. `chg` has no entry: the backend field is broken, so the client sorts it. */
export const BACKEND_SORT: Partial<Record<MarketSort, string>> = {
  vol: "volume",
  price: "price",
  mcap: "marketCap",
  liq: "liquidity",
  name: "name",
  swaps: "swaps",
  age: "age",
}

/** The direction a sort key uses when the caller gives none. */
export function defaultDir(sort: MarketSort): "asc" | "desc" {
  return sort === "name" || sort === "age" ? "asc" : "desc"
}

function sortValue(t: MarketToken, sort: MarketSort): number | string | null {
  switch (sort) {
    case "vol":
      return decimalToNumber(t.volume24h)
    case "price":
      return decimalToNumber(t.price)
    case "chg":
      return t.change24h
    case "mcap":
      return decimalToNumber(t.marketCap)
    case "liq":
      return decimalToNumber(t.liquidity)
    case "name":
      return t.name.toLowerCase()
    case "swaps":
      return t.swaps24h
    case "age":
      return t.ageDays
  }
}

/** Sort a copy of `rows`. A row with no value goes last in both directions. The sort is stable. */
export function sortTokens(rows: readonly MarketToken[], sort: MarketSort, dir: "asc" | "desc" = defaultDir(sort)): MarketToken[] {
  const sign = dir === "asc" ? 1 : -1
  return rows
    .map((row, index) => ({ row, index, value: sortValue(row, sort) }))
    .sort((a, b) => {
      if (a.value === null && b.value === null) return a.index - b.index
      if (a.value === null) return 1
      if (b.value === null) return -1
      if (typeof a.value === "string" && typeof b.value === "string") {
        const c = a.value.localeCompare(b.value)
        return c !== 0 ? c * sign : a.index - b.index
      }
      const x = a.value as number
      const y = b.value as number
      return x === y ? a.index - b.index : (x < y ? -1 : 1) * sign
    })
    .map((e) => e.row)
}

function mcapMatches(value: number | null, f: MarketFilters["mcap"]): boolean {
  if (f === "all") return true
  if (value === null || value <= 0) return false
  if (f === "lt100k") return value < 100_000
  if (f === "100k-1m") return value >= 100_000 && value < 1_000_000
  if (f === "1m-10m") return value >= 1_000_000 && value < 10_000_000
  return value >= 10_000_000
}

function liqLevel(value: number | null): "high" | "med" | "low" | "vlow" {
  const v = value ?? 0
  if (v > 1_000_000) return "high"
  if (v > 500_000) return "med"
  if (v > 100_000) return "low"
  return "vlow"
}

function chgMatches(value: number | null, f: MarketFilters["chg"]): boolean {
  if (f === "all") return true
  if (value === null) return false
  if (f === "pos") return value > 0
  if (f === "neg") return value < 0
  if (f === "up5") return value > 5
  return value < -5
}

export function matchesFilters(t: MarketToken, filters: Partial<MarketFilters> | undefined): boolean {
  if (!filters) return true
  const { mcap = "all", liq = "all", chg = "all" } = filters
  if (!mcapMatches(decimalToNumber(t.marketCap), mcap)) return false
  if (liq !== "all" && liqLevel(decimalToNumber(t.liquidity)) !== liq) return false
  return chgMatches(t.change24h, chg)
}

export function isNewToken(t: MarketToken): boolean {
  return t.ageDays !== null && t.ageDays <= NEW_TOKEN_MAX_DAYS
}

export function isTrendingToken(t: MarketToken): boolean {
  if (isStableToken(t) || FIAT_STABLE_SYMBOLS.has(t.symbol.toUpperCase())) return false
  const vol = decimalToNumber(t.volume24h) ?? 0
  return t.volumeChange24h !== null && t.volumeChange24h > 0 && vol >= TRENDING_MIN_VOLUME_USD
}

/**
 * Tab, address restriction, filters and sort over the full list. With no `sort`, the order is the source order (the backend sorts by
 * 24h volume), except on "new" (youngest first) and "trending" (strongest rise first).
 */
export function applyMarketQuery(all: readonly MarketToken[], query: TokenListQuery): MarketToken[] {
  let rows: MarketToken[] = [...all]
  const tab = query.tab ?? "all"
  if (tab === "new") rows = rows.filter(isNewToken)
  else if (tab === "trending") rows = rows.filter(isTrendingToken)
  if (query.addresses) {
    const set = new Set(query.addresses.map((a) => a.toLowerCase()))
    rows = rows.filter((t) => set.has(t.address.toLowerCase()))
  }
  rows = rows.filter((t) => matchesFilters(t, query.filters))
  if (query.sort) return sortTokens(rows, query.sort, query.dir)
  if (tab === "new") return sortTokens(rows, "age", "asc")
  if (tab === "trending") {
    return rows
      .map((row, index) => ({ row, index }))
      .sort((a, b) => (b.row.volumeChange24h ?? 0) - (a.row.volumeChange24h ?? 0) || a.index - b.index)
      .map((e) => e.row)
  }
  return rows
}

/** Tab counts over the full list. `watchlist` is `null`: the hook fills it from the watchlist. */
export function computeTabCounts(all: readonly MarketToken[]): MarketTabCounts {
  return {
    all: all.length,
    trending: all.filter(isTrendingToken).length,
    new: all.filter(isNewToken).length,
    watchlist: null,
  }
}

/** One page of `rows`. `total` is the length of `rows`. */
export function pageOf(rows: readonly MarketToken[], offset: number, limit: number, updatedAt: number | null): Paged<MarketToken> {
  const items = rows.slice(offset, offset + limit)
  return { items, total: rows.length, offset, limit, hasMore: offset + items.length < rows.length, updatedAt }
}

export function hasListFilters(query: TokenListQuery): boolean {
  const f = query.filters
  return !!f && ((f.mcap ?? "all") !== "all" || (f.liq ?? "all") !== "all" || (f.chg ?? "all") !== "all")
}
