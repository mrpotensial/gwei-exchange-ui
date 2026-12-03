/**
 * `market` service: tokens, prices, pairs, candles, token info.
 *
 * Today's sources are in `design-v2/build/ctx/ENDPOINTS-EXISTING.md` and `APP-MAP-01-02.md`.
 * The live adapter must repair known data defects before it returns a value (APP-MAP-01-02, section 0.1):
 * - D1 `priceChange` is absurd for large tokens. Clamp, or recompute from candles, or return `null`. Never return 2169078.02.
 * - D3 `low24h` is "0". Return `null` when the low is 0 or above the price.
 * - D9 "0.00" liquidity or market cap means no value. Return `null`.
 * - The USDC and WMON logos are the same Monad logo. Return `null` for a logo that belongs to another token.
 * - `primaryPair.baseToken` is not always the token itself (USDC maps to WMON / USDC). Resolve the pair with `getPair()`.
 */
import { z } from "zod"

import type { Address, Candle, Decimal, Paged, PairRef, Resolution, Unsubscribe } from "../types"
import { addressSchema, decimalSchema, pagedSchema, pairRefSchema, pairSchema, resolutionSchema, tokenSchema } from "../types"
import type { ServiceFactory } from "./context"

// ---------------------------------------------------------------------------------------------------------------
// Schemas
// ---------------------------------------------------------------------------------------------------------------
export const marketTabSchema = z.enum(["all", "trending", "new", "watchlist"])
export type MarketTab = z.infer<typeof marketTabSchema>

/** Sort keys from the Sort and filter board. `age` is extra: the backend sorts by it. */
export const marketSortSchema = z.enum(["vol", "price", "chg", "mcap", "liq", "name", "swaps", "age"])
export type MarketSort = z.infer<typeof marketSortSchema>

export const marketFiltersSchema = z.object({
  /** Under $100K, $100K to $1M, $1M to $10M, over $10M. A token with no market cap fails every value except "all". */
  mcap: z.enum(["all", "lt100k", "100k-1m", "1m-10m", "gt10m"]).default("all"),
  /** High above $1M, Medium above $500K, Low above $100K, else Very low. */
  liq: z.enum(["all", "high", "med", "low", "vlow"]).default("all"),
  /** Positive above 0, Negative below 0, Above +5%, Below -5%. */
  chg: z.enum(["all", "pos", "neg", "up5", "dn5"]).default("all"),
})
export type MarketFilters = z.infer<typeof marketFiltersSchema>

const primaryPairSchema = pairRefSchema.extend({
  symbol: z.string(), // "WMON / USDC"
  dex: z.string().nullable(),
})

/** One row of the Markets table, search, pair picker and ticker. A `null` field has no truthful source. */
export const marketTokenSchema = tokenSchema.extend({
  price: decimalSchema.nullable(),
  /** 24h change in percent, repaired (D1). `null` when it cannot be trusted. */
  change24h: z.number().nullable(),
  volume24h: decimalSchema.nullable(),
  volumeChange24h: z.number().nullable(),
  liquidity: decimalSchema.nullable(),
  marketCap: decimalSchema.nullable(),
  swaps24h: z.number().int().nullable(),
  makers24h: z.number().int().nullable(),
  /** Token age in days. */
  ageDays: z.number().nullable(),
  /** Security score 0 to 100. `null` for every token today (D8). */
  security: z.number().nullable(),
  primaryPair: primaryPairSchema.nullable(),
  /** 7 day closes for the Sparkline column. `null` until an endpoint exists. */
  spark7d: z.array(z.number()).nullable().default(null),
  /** Backend token type, for example "stablecoin". Not used for tabs. */
  type: z.string().nullable().default(null),
})
export type MarketToken = z.infer<typeof marketTokenSchema>

export const marketTokenPageSchema = pagedSchema(marketTokenSchema)

/** A partial row from the WebSocket. Merge by `address`. Never replace the list. */
export const tokenPatchSchema = marketTokenSchema.partial().extend({ address: addressSchema })
export type TokenPatch = z.infer<typeof tokenPatchSchema>

export const marketTabCountsSchema = z.object({
  all: z.number().int().nullable(),
  trending: z.number().int().nullable(),
  new: z.number().int().nullable(),
  watchlist: z.number().int().nullable(),
})
export type MarketTabCounts = z.infer<typeof marketTabCountsSchema>

export const marketSummarySchema = z.object({
  /** USD 24h volume of all tokens. */
  volume24h: decimalSchema.nullable(),
  swaps24h: z.number().int().nullable(),
  tokenCount: z.number().int().nullable(),
  pairCount: z.number().int().nullable(),
  updatedAt: z.number().nullable(),
})
export type MarketSummary = z.infer<typeof marketSummarySchema>

export const pairStatsSchema = z.object({
  pair: pairSchema,
  /** Quote units: base per one quote token (a USD number only when the quote is a dollar stablecoin). `high24h` and `low24h` use the same unit. */
  price: decimalSchema.nullable(),
  change24h: z.number().nullable(),
  high24h: decimalSchema.nullable(),
  /** `null` when the source gives 0 or a low above the price (D3). The header shows the dash placeholder. */
  low24h: decimalSchema.nullable(),
  /** USD. */
  volume24h: decimalSchema.nullable(),
  swaps24h: z.number().int().nullable(),
  updatedAt: z.number().nullable(),
})
export type PairStats = z.infer<typeof pairStatsSchema>

export const candleQuerySchema = z.object({
  resolution: resolutionSchema,
  /** Seconds. */
  from: z.number().int(),
  to: z.number().int(),
  countBack: z.number().int().positive().optional(),
})
export type CandleQuery = z.infer<typeof candleQuerySchema>

export const tokenMetadataSchema = z.object({
  description: z.string().nullable(),
  website: z.string().nullable(),
  twitter: z.string().nullable(),
  telegram: z.string().nullable(),
  discord: z.string().nullable(),
  logoUrl: z.string().nullable(),
  deployedAt: z.string().nullable(),
  deployerAddress: z.string().nullable(),
  tags: z.array(z.string()).nullable(),
  category: z.string().nullable(),
})
export type TokenMetadata = z.infer<typeof tokenMetadataSchema>

/** The Token safety rows. A `null` row is hidden, and "Token safety" hides when every row is `null`. */
export const tokenSafetySchema = z.object({
  /** Share held by the top 10 holders, percent. */
  topHolders: z.number().nullable(),
  /** Share held by the dev wallet, percent. */
  devHolding: z.number().nullable(),
  freezeAuthority: z.string().nullable(),
  mintAuthority: z.string().nullable(),
  dexPaid: z.string().nullable(),
})
export type TokenSafety = z.infer<typeof tokenSafetySchema>

export type TokenListQuery = {
  offset?: number
  /** Default 13 on Markets (`MARKETS_PAGE_SIZE`). The backend caps one request at 100. */
  limit?: number
  tab?: MarketTab
  sort?: MarketSort
  dir?: "asc" | "desc"
  filters?: Partial<MarketFilters>
  /** Restrict to these addresses. The Watchlist tab passes the watchlist. */
  addresses?: Address[]
}

// ---------------------------------------------------------------------------------------------------------------
// Interface
// ---------------------------------------------------------------------------------------------------------------
export interface StatusTickerOptions {
  limit: number
  accepts: (token: MarketToken) => boolean
}

export interface MarketService {
  /**
   * Rows for Markets, the pair picker (Spot tab) and Token select ("All tokens").
   * `total` is the count after tab and filters. "Show N tokens" is `listTokens({ filters, limit: 1 }).total`.
   * `updatedAt` feeds "Updated 4s ago". `Paged.updatedAt` replaces `market.getUpdatedAt()`.
   *
   * Live source today: `GET /api/tokens/market?limit&offset` (`src/app/api/tokens/market/route.ts`), backend
   * `/api/price-feed/tokens/market`, 664 rows, the backend caps `limit` at 100.
   * Endpoint needed: forward `sortBy` and `order` (volume, marketCap, swaps, price, liquidity, name, priceChange, age) in the
   * proxy. Without it the adapter sorts the loaded rows only. With filters set, the adapter fetches all pages (7 x 100) and
   * filters on the client, so "Show N tokens" is exact.
   * Tabs: "trending" and "new" need a definition (owner question 1). Proposal: new = ageDays <= 7;
   * trending = highest `volumeChange24h` above a volume floor. "watchlist" uses `addresses`.
   * Errors: `unavailable`, `network`, `timeout`, `rate_limited`, `parse`.
   */
  listTokens(query?: TokenListQuery): Promise<Paged<MarketToken>>

  /**
   * The counts on the tabs. `null` hides the count. Launchpads has no tab (always 0).
   * Live source: derived from `listTokens`. Watchlist count comes from `watchlist.list()` in the hook.
   */
  getTabCounts(): Promise<MarketTabCounts>

  /**
   * Search by name, symbol or address (2 or more characters; the hook filters loaded rows for 1 character).
   * Live source: `GET /api/tokens/search?q=&limit=50` (300 ms debounce in the hook).
   * Errors: `unavailable`, `network`.
   */
  searchTokens(query: string, opts?: { limit?: number }): Promise<MarketToken[]>

  /**
   * One token by address. `null` when no source knows it (the Trade page then shows the "unknown" panel with placeholders).
   * Live source: `GET /api/tokens/search?q=<address>&limit=1`.
   */
  getToken(address: Address): Promise<MarketToken | null>

  /**
   * "$4.72M 24h volume" in the Markets header.
   * Live source: backend `GET /api/analytics/market/volume` (`data.overall.totalVolume`). Not called today.
   * Endpoint needed: a same-origin proxy `GET /api/market/summary` (the backend allows CORS for 3 origins only).
   */
  getSummary(): Promise<MarketSummary>

  /**
   * Top tokens by 24h volume. Status ticker options filter candidates before applying the limit.
   * Without options, return 20 tokens for the search menu.
   */
  getTicker(options?: StatusTickerOptions): Promise<MarketToken[]>

  /**
   * 7 day sparkline for many tokens in one call. Keys are lower-case addresses. A missing key has no data.
   * Replaces `market.getSparkline(address, "7d")`: one call for a page of rows, not one call per row.
   * Live source: none. UDF history works for one token only, so 100 rows would mean 100 requests.
   * Endpoint needed: `GET /api/tokens/sparklines?addresses=0x..,0x..&range=7d`
   *   response `{ success: true, data: { "<address>": number[] } }` (about 42 closes, 4 hour step).
   *   Or add `spark7d: number[]` to each row of `/api/price-feed/tokens/market`.
   * Until then the live adapter returns `{}` and the table hides the Sparkline column.
   */
  getSparklines(addresses: Address[], range?: "7d"): Promise<Record<string, number[]>>

  /**
   * Live price ticks for the token list. Calls back with partial rows. The hook merges them into the query cache by
   * `address` and never replaces the list (the first WebSocket message is a partial snapshot).
   * Live source: `wsManager` channel `market` (`src/lib/api/websocket.ts`, `useMarketWebSocket`). Multi-tab leader election applies.
   */
  subscribeTokens(listener: (patches: TokenPatch[]) => void): Unsubscribe

  /**
   * Header numbers for one pair and the pair identity. Resolves `pairAddress` when `ref` has none.
   * Replaces `market.pair(address, quote)` and `market.price(pair)`.
   * Live source today: `GET /api/spot?address=` bundles fake trades (D4). Do not use it. Call the backend
   * `GET /api/price-feed/realtime/<BASE%2FQUOTE>?priceFormat=usd` through a proxy (the slash must be URL-encoded).
   * Endpoint needed: same-origin `GET /api/pairs/{pairAddress}/stats` that returns the realtime fields
   * `{ price, priceChange24h, high24h, low24h, volumeUSD24h, swapCount24h }`.
   * A valid pair with no price data returns the dash `PairStats` (all `null`), not `not_found`.
   * Errors: `not_found` (invalid pair), `unavailable`.
   */
  getPair(ref: PairRef): Promise<PairStats>

  /** Live price for the pair header and the alert panel. Live source: WebSocket channel `spot` (WMON only today), else a 5 s poll in the hook. */
  subscribePair(ref: PairRef, listener: (stats: PairStats) => void): Unsubscribe

  /**
   * Candles for the chart and the alert default price.
   * Live source: TradingView UDF `GET /api/datafeed/history` (`symbol`, `resolution`, `from`, `to`, `countback`).
   * Symbol format `SYMBOL|TOKEN_ADDRESS|PAIR_ADDRESS|QUOTE` (`history/route.ts:3-8`). The pair address decides the series.
   * Fix needed: add resolution `240` and `D`/`W` to `/api/datafeed/config` (D10). Default interval is 4H.
   */
  getCandles(ref: PairRef, query: CandleQuery): Promise<Candle[]>

  /** Live bar updates. Live source: WebSocket `subscribe_candles` (parameter shape unconfirmed); the hook falls back to polling. */
  subscribeCandles(ref: PairRef, resolution: Resolution, listener: (candle: Candle) => void): Unsubscribe

  /**
   * MON in USD, for the chart MON / USD toggle, the order book price header and withdraw USD lines.
   * Live source: WMON price from `listTokens`. Never use the hard-coded 0.018 or the dummy `useTokenPrice` (F1).
   */
  getMonUsd(): Promise<Decimal | null>

  /** About, links and logo of a token. Live source: `GET /api/tokens/[address]/metadata` (many nulls). */
  getTokenMetadata(address: Address): Promise<TokenMetadata>

  /**
   * Token safety rows. A `null` field hides its row, and "Token safety" hides when every field is `null`.
   * Live source: none. Endpoint needed: `GET /api/tokens/{address}/safety`
   *   response `{ success: true, data: { topHolders: number|null, devHolding: number|null, freezeAuthority: string|null, mintAuthority: string|null, dexPaid: string|null } }`.
   */
  getTokenSafety(address: Address): Promise<TokenSafety>
}

export type MarketServiceFactory = ServiceFactory<MarketService>
