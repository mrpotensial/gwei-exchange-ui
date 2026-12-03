/**
 * Live `market` adapter. Contract: ../contracts/market.ts. Sources and repairs: ./market.dir.ts and design-v2/build/ctx/SERVICE-CATALOGUE.md.
 *
 * Same-origin routes only:
 *   GET /api/tokens/market           token list (the proxy forwards `limit` and `offset`; `sortBy` and `order` are requested anyway)
 *   GET /api/tokens/search           search and single token
 *   GET /api/tokens/[address]/metadata
 *   GET /api/datafeed/history        candles (UDF). Resolution 240 (4H) works on the backend.
 *   WebSocket `market` (wsManager)   live ticks, merged by address
 * Planned routes (the adapter calls them and fails soft when the route returns a Next 404):
 *   GET /api/market/summary          24h volume of all tokens
 *   GET /api/tokens/sparklines       7 day closes for many tokens
 *   GET /api/pairs/{pairAddress}/stats   realtime pair numbers
 *   GET /api/tokens/{address}/safety
 *
 * Live mode never invents a value. See market.dir.ts for the repair rules.
 */
import { z } from "zod"

import { wsManager } from "@/lib/api/websocket"

import { MARKETS_PAGE_SIZE, WMON_ADDRESS } from "../../lib/constants"
import { shortAddress } from "../../lib/format"
import {
  candleQuerySchema,
  marketSummarySchema,
  pairStatsSchema,
  tokenMetadataSchema,
  tokenSafetySchema,
  type AdapterContext,
  type MarketService,
  type MarketSummary,
  type MarketToken,
  type PairStats,
  type TokenListQuery,
  type TokenMetadata,
  type TokenPatch,
  type TokenSafety,
} from "../contracts"
import { ServiceError, isAddress, parseResponse, candleSchema, type Address, type Candle, type Pair, type Paged, type PairRef, type Resolution, type Token } from "../types"
import { fetchTokenPage, getMarketToken, getTokenInfo, isStableToken, loadAllTokens, normalizeBatch, peekSnapshot, rawTokenSchema, resolvePair, searchTokenRows, tradable, type TokenPage } from "./market.dir"
import { apiRequest, errorForResponse, isRouteMissing, seg } from "./market.http"

import { applyMarketQuery, computeTabCounts, hasListFilters, pageOf, sortTokens } from "./market.logic"
import { divDecimal, toDecimalString } from "./swap.math"

/** Set when `GET /api/tokens/{address}/safety` answered "route missing". Module state: one page life. */
let safetyRouteMissing = false

const numLike = z.union([z.string(), z.number()]).nullish()

function num(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null
  if (typeof value === "string" && value.trim() !== "") {
    const n = Number(value.replace(/,/g, ""))
    return Number.isFinite(n) ? n : null
  }
  return null
}

const POLL_PAIR_MS = 5_000
const POLL_CANDLE_MS = 10_000
const SPARK_CHUNK = 50
const SPARK_BACKOFF_MS = 5 * 60_000
/**
 * `GET /api/tokens/sparklines` is not built yet (frontend only phase). While this is false the adapter does not request it, so the browser
 * console shows no 404 on every Markets load. Set it to true when the backend ships the route (spec: docs/frontend/10-markets.md).
 */
const SPARKLINES_ENDPOINT = false

const RESOLUTION_SECONDS: Record<Resolution, number> = { "1": 60, "5": 300, "15": 900, "60": 3600, "240": 14_400, D: 86_400, W: 604_800 }

function toPaged(page: TokenPage, offset: number, limit: number): Paged<MarketToken> {
  const hasMore = page.total !== null ? offset + page.items.length < page.total : page.items.length >= limit
  return { items: page.items, total: page.total, offset, limit, hasMore, updatedAt: page.at }
}

function toToken(t: MarketToken): Token {
  return { address: t.address, symbol: t.symbol, name: t.name, decimals: t.decimals, logoUrl: t.logoUrl, isNative: t.isNative, isTest: t.isTest, badge: t.badge }
}

const emptyMetadata = (): TokenMetadata => ({ description: null, website: null, twitter: null, telegram: null, discord: null, logoUrl: null, deployedAt: null, deployerAddress: null, tags: null, category: null })
const emptySafety = (): TokenSafety => ({ topHolders: null, devHolding: null, freezeAuthority: null, mintAuthority: null, dexPaid: null })

/** The backend returns Monad's own links for USDC. They belong to MON and WMON only. */
const MONAD_BRAND = /(^|[/.])monad\.xyz|(x|twitter)\.com\/monad(\b|\/|$)|discord\.(com|gg)\/(invite\/)?monad(\b|\/|$)|dbdf1b40bce8361d/i
function isMonadBrand(m: TokenMetadata): boolean {
  return [m.website, m.twitter, m.discord, m.telegram, m.logoUrl].some((v) => !!v && MONAD_BRAND.test(v))
}

const metadataResponseSchema = z.object({ data: z.record(z.unknown()).nullish() }).passthrough()

const pairStatsBodySchema = z
  .object({
    pairAddress: z.string().nullish(),
    price: numLike,
    priceChange24h: numLike,
    high24h: numLike,
    low24h: numLike,
    volumeUSD24h: numLike,
    volume24h: numLike,
    swapCount24h: numLike,
    timestamp: numLike,
    quoteTokenUsdPrice: numLike,
  })
  .passthrough()
const pairStatsResponseSchema = z.object({ data: pairStatsBodySchema.nullish() }).passthrough()

const udfSchema = z.object({
  s: z.string(),
  t: z.array(z.number()).optional(),
  o: z.array(z.number()).optional(),
  h: z.array(z.number()).optional(),
  l: z.array(z.number()).optional(),
  c: z.array(z.number()).optional(),
  v: z.array(z.number()).optional(),
})

export function createLiveMarketService(ctx: AdapterContext): MarketService {
  let sparkBlockedUntil = 0

  async function tokenFor(address: Address): Promise<MarketToken | null> {
    return getMarketToken(address)
  }

  /** A `Token` for a pair side. Falls back to the contract, then to a placeholder. */
  async function pairToken(address: Address): Promise<Token> {
    const row = await tokenFor(address).catch(() => null)
    if (row) return toToken(row)
    const info = await getTokenInfo(address, { rpc: ctx.rpc }).catch(() => null)
    if (info) return { address: info.address, symbol: info.symbol, name: info.name, decimals: info.decimals, logoUrl: info.logoUrl, isNative: info.isNative, isTest: info.isTest, badge: null }
    return { address, symbol: "[TOKEN]", name: "[TOKEN]", decimals: 18, logoUrl: null, isNative: false, isTest: false, badge: null }
  }

  async function getMonUsd(): Promise<string | null> {
    const wmon = await getMarketToken(WMON_ADDRESS)
    return wmon?.price ?? null
  }

  async function getCandles(ref: PairRef, query: z.input<typeof candleQuerySchema>): Promise<Candle[]> {
    const q = candleQuerySchema.parse(query)
    if (!isAddress(ref.base) || !isAddress(ref.quote)) throw new ServiceError("not_found", "Invalid pair.")
    const resolved = await resolvePair(ref)
    // The backend plots the pair base token. A pair that lists the requested quote first would plot the wrong token.
    if (!resolved || resolved.inverted) return []
    const baseRow = await tokenFor(resolved.base)
    const symbol = [baseRow?.symbol ?? "TOKEN", resolved.base, resolved.pairAddress, "USDC"].join("|")
    const params = new URLSearchParams({ symbol, resolution: q.resolution, from: String(q.from), to: String(q.to) })
    if (q.countBack) params.set("countback", String(q.countBack))
    const source = "GET /api/datafeed/history"
    const res = await apiRequest(`/api/datafeed/history?${params.toString()}`, { timeoutMs: 18_000 })
    if (!res.ok) throw errorForResponse(res, source)
    const body = parseResponse(udfSchema, res.body, source)
    if (body.s === "no_data") return []
    if (body.s !== "ok") throw new ServiceError("unavailable", `${source} reported ${body.s}.`)
    const t = body.t ?? []
    const out: Candle[] = []
    for (let i = 0; i < t.length; i += 1) {
      const o = body.o?.[i]
      const h = body.h?.[i]
      const l = body.l?.[i]
      const c = body.c?.[i]
      if (![o, h, l, c].every((v) => typeof v === "number" && Number.isFinite(v)) || !(o! > 0) || !(c! > 0)) continue
      const high = Math.max(h!, o!, c!)
      const bodyLow = Math.min(o!, c!)
      // The backend reports a low of 0 on some bars (D3). A low above the body is not a low either.
      const low = l! > 0 && l! <= bodyLow ? l! : bodyLow
      out.push({ time: Math.trunc(t[i]), open: o!, high, low, close: c!, volume: Math.max(0, body.v?.[i] ?? 0) })
    }
    out.sort((a, b) => a.time - b.time)
    const deduped = out.filter((c, i) => i === 0 || c.time !== out[i - 1].time)
    return parseResponse(z.array(candleSchema), deduped, `${source} (normalised)`)
  }

  async function getPair(ref: PairRef): Promise<PairStats> {
    if (!isAddress(ref.base) || !isAddress(ref.quote)) throw new ServiceError("not_found", "Invalid pair.")
    const [base, quote] = await Promise.all([pairToken(ref.base), pairToken(ref.quote)])
    const resolved = await resolvePair(ref)
    const pairSymbol = (token: Token) => token.symbol === "[TOKEN]" || token.symbol === "[SYM]" ? shortAddress(token.address) : token.symbol
    const pair: Pair = {
      base,
      quote,
      pairAddress: resolved?.pairAddress ?? ref.pairAddress ?? null,
      symbol: `${pairSymbol(base)} / ${pairSymbol(quote)}`,
      dex: resolved?.dex ?? null,
    }
    const dash: PairStats = { pair, price: null, change24h: null, high24h: null, low24h: null, volume24h: null, swaps24h: null, updatedAt: null }

    if (resolved && !resolved.inverted) {
      const source = "GET /api/pairs/{pairAddress}/stats"
      const res = await apiRequest(`/api/pairs/${seg(resolved.pairAddress)}/stats`)
      if (res.ok && res.isJson) {
        const parsed = parseResponse(pairStatsResponseSchema, res.body, source)
        // The route answers 200 with `data: null` when the pair has no price data (no recent swaps). That is a valid pair
        // with empty numbers, not a missing pair.
        if (parsed.data === null || (parsed.data === undefined && (res.body as { success?: unknown }).success === false)) return dash
        const d = parsed.data ?? (res.body as z.infer<typeof pairStatsBodySchema>)
        const body = parseResponse(pairStatsBodySchema, d, source)
        const priceN = num(body.price)
        const highN = num(body.high24h)
        const lowN = num(body.low24h)
        const changeN = num(body.priceChange24h)
        const volN = num(body.volumeUSD24h ?? body.volume24h)
        const swaps = num(body.swapCount24h)
        const ts = num(body.timestamp)
        // The route asks the backend for USD prices (priceFormat=usd). `PairStats.price`, `high24h` and `low24h` are in
        // QUOTE units, which is what the Trade header shows after the pair name. A dollar quote keeps the USD number. Any
        // other quote divides by the USD price of the quote token. Without that price the numbers are unknown, never USD.
        const quoteRow = await tokenFor(tradable(ref.quote)).catch(() => null)
        const quoteIsDollar = isStableToken(quoteRow ?? { symbol: quote.symbol, type: null })
        const quoteUsdN = num(body.quoteTokenUsdPrice) ?? num(quoteRow?.price)
        const quoteUsd = quoteUsdN !== null && quoteUsdN > 0 ? toDecimalString(body.quoteTokenUsdPrice ?? quoteRow?.price ?? "") : null
        const inQuote = (v: number | null, raw: unknown): string | null => {
          if (v === null || v <= 0) return null
          const usd = toDecimalString(raw)
          if (usd === null) return null
          if (quoteIsDollar) return usd
          if (quoteUsd === null) return null
          const out = divDecimal(usd, quoteUsd, 12)
          return out === null || out === "0" ? null : out
        }
        const price = inQuote(priceN, body.price)
        const stats: PairStats = {
          pair,
          price,
          // D1: an absurd change is not a change.
          change24h: changeN !== null && changeN <= 1000 && changeN > -90 ? Math.round(changeN * 100) / 100 : null,
          high24h: highN !== null && (priceN === null || highN >= priceN) ? inQuote(highN, body.high24h) : null,
          // D3: the backend writes "0" for a missing low. A low above the price is wrong too.
          low24h: lowN !== null && (priceN === null || lowN <= priceN) ? inQuote(lowN, body.low24h) : null,
          volume24h: volN !== null && volN >= 0 ? toDecimalString(body.volumeUSD24h ?? body.volume24h) : null,
          swaps24h: swaps !== null ? Math.trunc(swaps) : null,
          updatedAt: ts !== null ? (ts < 1e12 ? ts * 1000 : ts) : Date.now(),
        }
        return parseResponse(pairStatsSchema, stats, source)
      }
      if (res.status === 404 && res.isJson) throw new ServiceError("not_found", "No such pair.")
      if (!isRouteMissing(res)) throw errorForResponse(res, source)
      // The route is not built yet. Fall through to the numbers of the token list.
    }

    // Soft path: the USD prices of the two tokens give the pair price. Nothing else is pair specific, so the rest stays empty.
    const [baseRow, quoteRow] = await Promise.all([tokenFor(tradable(ref.base)).catch(() => null), tokenFor(tradable(ref.quote)).catch(() => null)])
    if (baseRow?.price && quoteRow?.price) {
      dash.price = divDecimal(baseRow.price, quoteRow.price, 12)
      if (dash.price === "0") dash.price = null
      if (dash.price !== null && quoteRow && isStableToken(quoteRow)) dash.change24h = baseRow.change24h
      dash.updatedAt = Date.now()
    }
    return dash
  }

  const service: MarketService = {
    async listTokens(query: TokenListQuery = {}): Promise<Paged<MarketToken>> {
      const limit = Math.min(100, Math.max(1, Math.trunc(query.limit ?? MARKETS_PAGE_SIZE)))
      const offset = Math.max(0, Math.trunc(query.offset ?? 0))
      // The default list (24h volume, high to low, no tab, no filter) is one cheap page of the backend order. Its pages can repeat a
      // token in the zero volume tail, so `useMarketTokensInfinite` drops repeats. Every other query runs over the full list, which
      // is complete and sorted on the client: the backend pages of any key with ties (volume, market cap, liquidity) are not stable.
      const plain = (query.tab ?? "all") === "all" && !query.addresses && !hasListFilters(query)
      if (plain && (!query.sort || (query.sort === "vol" && (query.dir ?? "desc") === "desc"))) {
        return toPaged(await fetchTokenPage(offset, limit), offset, limit)
      }
      const snap = await loadAllTokens()
      return pageOf(applyMarketQuery(snap.items, query), offset, limit, snap.at)
    },

    async getTabCounts() {
      const snap = await loadAllTokens()
      return computeTabCounts(snap.items)
    },

    async searchTokens(query, opts = {}) {
      const q = query.trim()
      if (q.length < 2) return []
      return searchTokenRows(q, opts.limit ?? 50)
    },

    async getToken(address) {
      if (!isAddress(address)) return null
      return tokenFor(address)
    },

    async getSummary(): Promise<MarketSummary> {
      const source = "GET /api/market/summary"
      const res = await apiRequest("/api/market/summary")
      const tokenCount = peekSnapshot()?.total ?? null
      if (isRouteMissing(res)) {
        return parseResponse(marketSummarySchema, { volume24h: null, swaps24h: null, tokenCount, pairCount: null, updatedAt: null }, source)
      }
      if (!res.ok) throw errorForResponse(res, source)
      const { data } = (res.body ?? {}) as {
        data?: {
          volume24h?: unknown
          overall?: { totalVolume?: unknown }
          totalSwaps?: unknown
          tokenCount?: unknown
          uniquePairs?: unknown
          updatedAt?: unknown
        }
      }
      const volume = data?.volume24h ?? data?.overall?.totalVolume
      const n = num(volume)
      const swaps = num(data?.totalSwaps)
      const count = num(data?.tokenCount)
      const pairs = num(data?.uniquePairs)
      const at = num(data?.updatedAt)
      return parseResponse(
        marketSummarySchema,
        {
          volume24h: n !== null && n >= 0 ? toDecimalString(volume) : null,
          swaps24h: swaps !== null ? Math.trunc(swaps) : null,
          tokenCount: count !== null ? Math.trunc(count) : tokenCount,
          pairCount: pairs !== null ? Math.trunc(pairs) : null,
          updatedAt: at ?? Date.now(),
        },
        source,
      )
    },

    async getTicker(options) {
      if (!options) return (await service.listTokens({ sort: "vol", limit: 20 })).items

      const page = await service.listTokens({ sort: "vol", limit: 50 })
      const leading = page.items.filter(options.accepts)
      if (!page.hasMore || leading.length >= options.limit) return sortTokens(leading, "vol").slice(0, options.limit)

      // The complete directory uses stable pagination when volumes tie.
      const { items } = await loadAllTokens()
      return sortTokens(items.filter(options.accepts), "vol").slice(0, options.limit)
    },

    async getSparklines(addresses, range = "7d") {
      const out: Record<string, number[]> = {}
      const unique = [...new Set(addresses.map((a) => a.toLowerCase()))]
      // A list row can carry its own series once the backend adds it.
      const missing: string[] = []
      for (const a of unique) {
        const spark = (await getMarketToken(a).catch(() => null))?.spark7d
        if (spark && spark.length > 1) out[a] = spark
        else missing.push(a)
      }
      if (missing.length === 0 || !SPARKLINES_ENDPOINT || Date.now() < sparkBlockedUntil) return out
      for (let i = 0; i < missing.length; i += SPARK_CHUNK) {
        const chunk = missing.slice(i, i + SPARK_CHUNK)
        const res = await apiRequest(`/api/tokens/sparklines?addresses=${chunk.join(",")}&range=${range}`)
        if (isRouteMissing(res)) {
          sparkBlockedUntil = Date.now() + SPARK_BACKOFF_MS
          return out
        }
        if (!res.ok) throw errorForResponse(res, "GET /api/tokens/sparklines")
        const body = parseResponse(z.object({ data: z.record(z.array(z.number())).nullish() }).passthrough(), res.body, "GET /api/tokens/sparklines")
        for (const [address, series] of Object.entries(body.data ?? {})) {
          if (series.length > 1) out[address.toLowerCase()] = series
        }
      }
      return out
    },

    subscribeTokens(listener) {
      if (typeof window === "undefined") return () => undefined
      const handler = (payload: unknown) => {
        // The live server sends a bare array. The v1 client type says `{ tokens }`. Accept both.
        const rows = Array.isArray(payload) ? payload : payload && typeof payload === "object" && Array.isArray((payload as { tokens?: unknown }).tokens) ? (payload as { tokens: unknown[] }).tokens : null
        if (!rows) return
        const parsed = rows.flatMap((r) => {
          const p = rawTokenSchema.safeParse(r)
          return p.success ? [p.data] : []
        })
        // The first message is a partial snapshot (3 to 15 of 100 tokens). It becomes patches, and the hook merges them by address.
        const patches: TokenPatch[] = normalizeBatch(parsed, "list").map((t) => {
          const patch: TokenPatch = { address: t.address }
          if (t.price !== null) patch.price = t.price
          if (t.change24h !== null) patch.change24h = t.change24h
          if (t.volume24h !== null) patch.volume24h = t.volume24h
          if (t.volumeChange24h !== null) patch.volumeChange24h = t.volumeChange24h
          if (t.liquidity !== null) patch.liquidity = t.liquidity
          if (t.marketCap !== null) patch.marketCap = t.marketCap
          if (t.swaps24h !== null) patch.swaps24h = t.swaps24h
          if (t.makers24h !== null) patch.makers24h = t.makers24h
          return patch
        })
        if (patches.length > 0) listener(patches)
      }
      const off = wsManager.subscribeMarket(handler as never)
      if (wsManager.getStatus() === "disconnected") wsManager.connect()
      return off
    },

    getPair,

    subscribePair(ref, listener) {
      if (typeof window === "undefined") return () => undefined
      // The `spot` channel serves WMON only and reports a broken 24h change. A poll is the truthful live source for every pair.
      let stopped = false
      const tick = async () => {
        if (stopped || document.visibilityState === "hidden") return
        try {
          const stats = await getPair(ref)
          if (!stopped) listener(stats)
        } catch {
          /* the next tick tries again */
        }
      }
      const id = window.setInterval(() => void tick(), POLL_PAIR_MS)
      return () => {
        stopped = true
        window.clearInterval(id)
      }
    },

    getCandles,

    subscribeCandles(ref, resolution, listener) {
      if (typeof window === "undefined") return () => undefined
      // `subscribe_candles` rejects every parameter shape that was tried. Poll the last two bars instead.
      let stopped = false
      const step = RESOLUTION_SECONDS[resolution]
      const tick = async () => {
        if (stopped || document.visibilityState === "hidden") return
        try {
          const now = Math.floor(Date.now() / 1000)
          const bars = await getCandles(ref, { resolution, from: now - step * 3, to: now, countBack: 2 })
          const last = bars[bars.length - 1]
          if (last && !stopped) listener(last)
        } catch {
          /* the next tick tries again */
        }
      }
      const id = window.setInterval(() => void tick(), POLL_CANDLE_MS)
      return () => {
        stopped = true
        window.clearInterval(id)
      }
    },

    getMonUsd,

    async getTokenMetadata(address) {
      if (!isAddress(address)) return emptyMetadata()
      const source = "GET /api/tokens/[address]/metadata"
      const res = await apiRequest(`/api/tokens/${seg(address.toLowerCase())}/metadata`)
      if (res.status === 400) return emptyMetadata()
      if (!res.ok) throw errorForResponse(res, source)
      const body = parseResponse(metadataResponseSchema, res.body, source)
      const d = (body.data ?? {}) as Record<string, unknown>
      const str = (v: unknown) => (typeof v === "string" && v.trim() !== "" ? v : null)
      const raw: TokenMetadata = {
        description: str(d.description),
        website: str(d.website),
        twitter: str(d.twitter),
        telegram: str(d.telegram),
        discord: str(d.discord),
        logoUrl: str(d.logoUrl),
        deployedAt: str(d.deployedAt),
        deployerAddress: str(d.deployerAddress),
        tags: Array.isArray(d.tags) ? d.tags.filter((t): t is string => typeof t === "string") : null,
        category: str(d.category),
      }
      const key = address.toLowerCase()
      const owner = key === WMON_ADDRESS.toLowerCase() || key === "0x0000000000000000000000000000000000000000"
      const repaired = !owner && isMonadBrand(raw) ? { ...emptyMetadata(), deployedAt: raw.deployedAt, deployerAddress: raw.deployerAddress, tags: raw.tags, category: raw.category } : raw
      return parseResponse(tokenMetadataSchema, repaired, source)
    },

    async getTokenSafety(address) {
      if (!isAddress(address)) return emptySafety()
      // The route does not exist on the backend yet. The first miss is remembered for this page life, so a page with several tokens
      // asks once and not once for each token (each 404 is a console error).
      if (safetyRouteMissing) return emptySafety()
      const source = "GET /api/tokens/{address}/safety"
      const res = await apiRequest(`/api/tokens/${seg(address.toLowerCase())}/safety`)
      if (isRouteMissing(res)) {
        safetyRouteMissing = true
        return emptySafety()
      }
      if (!res.ok) throw errorForResponse(res, source)
      const body = (res.body ?? {}) as { data?: Partial<Record<keyof TokenSafety, unknown>> }
      const d = body.data ?? {}
      const pct = (v: unknown) => {
        const n = num(v)
        return n !== null && n >= 0 && n <= 100 ? n : null
      }
      const str = (v: unknown) => (typeof v === "string" && v.trim() !== "" ? v : null)
      return parseResponse(
        tokenSafetySchema,
        { topHolders: pct(d.topHolders), devHolding: pct(d.devHolding), freezeAuthority: str(d.freezeAuthority), mintAuthority: str(d.mintAuthority), dexPaid: str(d.dexPaid) },
        source,
      )
    },
  }
  return service
}
