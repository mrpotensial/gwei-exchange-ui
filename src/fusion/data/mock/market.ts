/**
 * Mock `market` adapter. Contract: ../contracts/market.ts. Scenarios: design-v2/build/ctx/SERVICE-CATALOGUE.md section "market".
 *
 * Select with localStorage `fusion:scenario` (development only), for example `{"market":"stale"}`.
 *   default   52 tokens (board order), total 52, "$4.72M" volume, WMON 0.034336 and -2.82, 4h candles (72 bars), safety all null
 *   loading   every read never resolves
 *   error     every read rejects with `unavailable`
 *   stale     the first `listTokens` call succeeds, every later call rejects ("Prices from 2m ago")
 *   empty     `listTokens` and search return no rows, total 0
 *   nospark   `getSparklines` returns `{}`
 *   unknown   `getToken` returns null, metadata is all null, `getPair` resolves with dash values
 *   invalid   `getPair` and `getCandles` reject with `not_found`
 *   safety    `getTokenSafety` returns top 10 holders 88.79, dev holding 4.2 and status strings
 *   nolow     `getPair` returns `low24h: null`
 *   groups    default rows, but 5 tokens grow in volume (Trending) and 5 tokens are 1 to 6 days old (New), so both group tabs have rows
 *
 * With no `sort`, `listTokens` keeps the board order: the first 13 tokens by 24h volume, then the next 39 by 24h volume. With a `sort`, rows sort by that key.
 * Mock mode never ticks: `subscribe*` methods do nothing, so a screenshot stays the same.
 */
import { MARKETS_PAGE_SIZE } from "../../lib/constants"
import { shortAddress } from "../../lib/format"
import { candleQuerySchema, type AdapterContext, type CandleQuery, type MarketService, type MarketToken, type PairStats, type TokenMetadata } from "../contracts"
import {
  EMPTY_METADATA,
  EMPTY_SAFETY,
  MOCK_MON,
  MOCK_SAFETY,
  MOCK_TOKENS,
  MOCK_USDC,
  MOCK_WMON,
  MOCK_WMON_METADATA,
  MOCK_WMON_PRICE,
  mockCandleSeries,
  mockPairAddress,
  mockRawByAddress,
  mockTokenByAddress,
  sliceCandles,
} from "../fixtures/market"
import { applyMarketQuery, computeTabCounts, pageOf, sortTokens } from "../live/market.logic"
import { divDecimal } from "../live/swap.math"
import { ServiceError, isAddress, type Candle, type Pair, type PairRef, type Token } from "../types"
import { hasScenario, mockLatency } from "./_infra"

const SVC = "market" as const

/**
 * The order of an unsorted list. The first page of the boards is the first 13 tokens of the data file by 24h volume (EURW, USDC, USDm, USDT0,
 * WMON, APR, CHOG ...). The next 39 tokens follow, also by volume. A page by page sort like this is what the boards show.
 */
const BOARD_ORDER: readonly MarketToken[] = [...sortTokens(MOCK_TOKENS.slice(0, MARKETS_PAGE_SIZE), "vol", "desc"), ...sortTokens(MOCK_TOKENS.slice(MARKETS_PAGE_SIZE), "vol", "desc")]

/** The 24h volume of all tokens on the Markets header: "$4.72M". */
const MOCK_TOTAL_VOLUME = "4720000"

/**
 * The `groups` scenario. No board shows the Trending and New tabs, and the default rows carry no volume change and no young token,
 * so both tabs are empty in the default scenario. This overlay gives each tab a few rows. Every other value stays as the boards show it.
 */
const GROUP_OVERRIDES: Readonly<Record<string, Partial<Pick<MarketToken, "volumeChange24h" | "ageDays">>>> = {
  APR: { volumeChange24h: 38.4 },
  MONI: { volumeChange24h: 112.5 },
  CHOG: { volumeChange24h: 6.2 },
  "SAVVA.M": { volumeChange24h: 21.7 },
  NXF: { volumeChange24h: 54.1 },
  HAPPY: { ageDays: 2 },
  MONCHEL: { ageDays: 4 },
  NPC: { ageDays: 1 },
  WIT: { ageDays: 6 },
  MOLLY: { ageDays: 3 },
}

const GROUPS_ORDER: readonly MarketToken[] = BOARD_ORDER.map((t) => (GROUP_OVERRIDES[t.symbol] ? { ...t, ...GROUP_OVERRIDES[t.symbol] } : t))
const GROUPS_ALL: readonly MarketToken[] = MOCK_TOKENS.map((t) => (GROUP_OVERRIDES[t.symbol] ? { ...t, ...GROUP_OVERRIDES[t.symbol] } : t))

function toToken(t: MarketToken): Token {
  return { address: t.address, symbol: t.symbol, name: t.name, decimals: t.decimals, logoUrl: t.logoUrl, isNative: t.isNative, isTest: t.isTest, badge: t.badge }
}

function placeholderToken(address: string): Token {
  return { address: address as Token["address"], symbol: "[TOKEN]", name: "[TOKEN]", decimals: 18, logoUrl: null, isNative: false, isTest: false, badge: null }
}

export function createMockMarketService(_ctx: AdapterContext): MarketService {
  let listCalls = 0
  const has = (name: string) => hasScenario(SVC, name)

  function tokenFor(address: string): MarketToken | undefined {
    return has("unknown") ? undefined : mockTokenByAddress(address)
  }

  function pairStats(ref: PairRef): PairStats {
    if (has("invalid")) throw new ServiceError("not_found", "Mock scenario: invalid pair.")
    if (!isAddress(ref.base) || !isAddress(ref.quote)) throw new ServiceError("not_found", "Invalid pair.")
    const base = tokenFor(ref.base)
    const quote = mockTokenByAddress(ref.quote) ?? MOCK_USDC
    const pair: Pair = {
      base: base ? toToken(base) : placeholderToken(ref.base),
      quote: toToken(quote),
      pairAddress: base ? mockPairAddress(ref.base, quote.address) : null,
      symbol: `${base?.symbol ?? shortAddress(ref.base)} / ${quote.symbol}`,
      dex: base ? "Uniswap-V3" : null,
    }
    if (!base) return { pair, price: null, change24h: null, high24h: null, low24h: null, volume24h: null, swaps24h: null, updatedAt: null }
    const raw = mockRawByAddress(base.address)
    const price = quote.address === MOCK_USDC.address ? base.price : base.price && quote.price ? divDecimal(base.price, quote.price, 12) : null
    return {
      pair,
      price,
      change24h: base.change24h,
      high24h: raw?.hi != null ? String(raw.hi) : null,
      low24h: has("nolow") || raw?.lo == null ? null : String(raw.lo),
      volume24h: base.volume24h,
      swaps24h: base.swaps24h,
      updatedAt: Date.now(),
    }
  }

  function candlesFor(ref: PairRef, q: CandleQuery): Candle[] {
    if (has("invalid")) throw new ServiceError("not_found", "Mock scenario: invalid pair.")
    if (!isAddress(ref.base) || !isAddress(ref.quote)) throw new ServiceError("not_found", "Invalid pair.")
    const base = tokenFor(ref.base)
    if (!base || !base.price) return []
    const series = mockCandleSeries(q.resolution, Math.floor(Date.now() / 1000))
    const wmon = Number(MOCK_WMON_PRICE)
    const target = Number(base.price)
    let scaled: Candle[]
    if (base.address === MOCK_WMON.address || base.address === MOCK_MON.address) scaled = series
    else if (base.type === "stablecoin") scaled = series.map((c) => ({ ...c, open: target, high: target, low: target, close: target }))
    else {
      // Another token: the WMON shape at that token's price.
      const k = target / wmon
      scaled = series.map((c) => ({ ...c, open: c.open * k, high: c.high * k, low: c.low * k, close: c.close * k }))
    }
    return sliceCandles(scaled, q)
  }

  const service: MarketService = {
    listTokens: (query = {}) =>
      mockLatency(SVC, () => {
        listCalls += 1
        if (has("stale") && listCalls > 1) throw new ServiceError("unavailable", "Mock scenario: stale.", { retryable: true })
        const limit = Math.max(1, Math.trunc(query.limit ?? MARKETS_PAGE_SIZE))
        const offset = Math.max(0, Math.trunc(query.offset ?? 0))
        const all = has("empty") ? [] : has("groups") ? GROUPS_ORDER : BOARD_ORDER
        return pageOf(applyMarketQuery(all, query), offset, limit, Date.now())
      }),

    getTabCounts: () =>
      mockLatency(SVC, () => {
        const all = has("empty") ? [] : has("groups") ? GROUPS_ALL : MOCK_TOKENS
        // The boards show a count on "All" only.
        return { ...computeTabCounts(all), trending: null, new: null }
      }),

    searchTokens: (query, opts = {}) =>
      mockLatency(SVC, () => {
        const q = query.trim().toLowerCase()
        if (q.length < 2 || has("empty")) return []
        return MOCK_TOKENS.filter((t) => t.symbol.toLowerCase().includes(q) || t.name.toLowerCase().includes(q) || t.address.toLowerCase().includes(q)).slice(0, opts.limit ?? 50)
      }),

    getToken: (address) => mockLatency(SVC, () => (isAddress(address) ? (tokenFor(address) ?? null) : null)),

    getSummary: () =>
      mockLatency(SVC, () => {
        const empty = has("empty")
        return {
          volume24h: empty ? null : MOCK_TOTAL_VOLUME,
          swaps24h: empty ? 0 : 17_204,
          tokenCount: empty ? 0 : MOCK_TOKENS.length,
          pairCount: empty ? 0 : 1_607,
          updatedAt: Date.now(),
        }
      }),

    getTicker: (options) =>
      mockLatency(SVC, () => {
        if (has("empty")) return []
        if (!options) return BOARD_ORDER.slice(0, 20)
        return sortTokens(BOARD_ORDER.filter(options.accepts), "vol").slice(0, options.limit)
      }),

    getSparklines: (addresses) =>
      mockLatency(SVC, () => {
        const out: Record<string, number[]> = {}
        if (has("nospark")) return out
        for (const a of addresses) {
          const t = mockTokenByAddress(a)
          if (t?.spark7d) out[a.toLowerCase()] = t.spark7d
        }
        return out
      }),

    subscribeTokens: () => () => undefined,

    getPair: (ref) => mockLatency(SVC, () => pairStats(ref)),

    subscribePair: () => () => undefined,

    getCandles: (ref, query) => mockLatency(SVC, () => candlesFor(ref, candleQuerySchema.parse(query))),

    subscribeCandles: () => () => undefined,

    getMonUsd: () => mockLatency(SVC, () => MOCK_WMON_PRICE),

    getTokenMetadata: (address) =>
      mockLatency(SVC, (): TokenMetadata => {
        if (!isAddress(address) || has("unknown")) return { ...EMPTY_METADATA }
        if (address.toLowerCase() === MOCK_WMON.address || address.toLowerCase() === MOCK_MON.address) return { ...MOCK_WMON_METADATA }
        const t = mockTokenByAddress(address)
        return { ...EMPTY_METADATA, logoUrl: t?.logoUrl ?? null, category: t?.type ?? null }
      }),

    getTokenSafety: () => mockLatency(SVC, () => (has("safety") ? { ...MOCK_SAFETY } : { ...EMPTY_SAFETY })),
  }
  return service
}
