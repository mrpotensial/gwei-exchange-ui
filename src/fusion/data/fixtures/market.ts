/**
 * Mock market fixtures. Mock mode only: a live adapter never imports this file.
 *
 * Source: design-v2/brief/gwei-v2-data.json, a real snapshot of api.gwei.exchange (2026-10-06), through ./market.data.ts.
 * - 52 tokens: the 13 tokens of the first Markets page in board order, then the next 39 by 24h volume.
 * - WMON 4h candles (72 bars), the MON / USDC book (12 levels a side) and 14 recent trades, all rescaled to the 0.034336 mid.
 *
 * The data file has no token addresses. WMON, USDC and USDT0 use their real addresses. Every other token gets a stable address that
 * is made up from its symbol (`mockAddress`). Those addresses are not on chain.
 * Other mock services import `mockTokenBySymbol` and `mockTokenByAddress` from here, so every mock agrees on a token.
 */
import { ESSENTIAL_TOKENS } from "@/config/tokens"

import { NATIVE_ADDRESS, WMON_ADDRESS } from "../../lib/constants"
import type { BookLevel, BookTrade, MarketToken, TokenMetadata, TokenSafety } from "../contracts"
import { numberToDecimal } from "../live/swap.math"
import type { Address, Candle, Resolution } from "../types"
import { RAW_BOOK_ASKS, RAW_BOOK_BIDS, RAW_MOCK_TOKENS, RAW_TRADES, RAW_WMON_CANDLES_4H, type RawMockToken } from "./market.data"

// ---------------------------------------------------------------------------------------------------------------
// Addresses
// ---------------------------------------------------------------------------------------------------------------
/** A stable 20 byte address made up from `seed`. Not on chain. */
export function mockAddress(seed: string): Address {
  let out = ""
  for (let w = 0; w < 5; w += 1) {
    let h = 0x811c9dc5 ^ Math.imul(w + 1, 0x9e3779b1)
    for (let i = 0; i < seed.length; i += 1) {
      h ^= seed.charCodeAt(i)
      h = Math.imul(h, 0x01000193)
    }
    h ^= h >>> 15
    h = Math.imul(h, 0x2c1b3c6d)
    h ^= h >>> 12
    out += (h >>> 0).toString(16).padStart(8, "0")
  }
  return `0x${out}` as Address
}

const REAL = ESSENTIAL_TOKENS["monad-mainnet"]

const KNOWN: Record<string, { address: Address; decimals: number; logoUrl: string | null }> = {
  WMON: { address: WMON_ADDRESS.toLowerCase() as Address, decimals: 18, logoUrl: "/coins/MON.png" },
  USDC: { address: REAL.USDC.address.toLowerCase() as Address, decimals: 6, logoUrl: "/coins/USDC.png" },
  USDT0: { address: REAL.USDT0.address.toLowerCase() as Address, decimals: 6, logoUrl: "/coins/USDT.png" },
}

export function mockPairAddress(base: string, quote: string): Address {
  return mockAddress(`pair:${base.toLowerCase()}:${quote.toLowerCase()}`)
}

// ---------------------------------------------------------------------------------------------------------------
// Tokens
// ---------------------------------------------------------------------------------------------------------------
const USDC_ADDRESS = KNOWN.USDC.address
const WMON_LOWER = KNOWN.WMON.address

function dec(n: number | null | undefined): string | null {
  return numberToDecimal(n)
}

/** Badges as the token select boards draw them: the four shipped tokens are Verified, the rest of the first Markets page are Known, the long tail is Unknown. */
const VERIFIED_SYMBOLS = new Set(["WMON", "USDC", "USDT0"])
const KNOWN_SYMBOLS = new Set(RAW_MOCK_TOKENS.slice(0, 13).map((t) => t.s))

function badgeOf(symbol: string): MarketToken["badge"] {
  return VERIFIED_SYMBOLS.has(symbol) ? "verified" : KNOWN_SYMBOLS.has(symbol) ? "known" : "unknown"
}

function buildToken(raw: RawMockToken): MarketToken {
  const known = KNOWN[raw.s]
  const address = known?.address ?? mockAddress(`token:${raw.s}`)
  const quoteAddress = address === USDC_ADDRESS ? WMON_LOWER : USDC_ADDRESS
  const pairBase = address === USDC_ADDRESS ? WMON_LOWER : address
  const pairBaseSymbol = address === USDC_ADDRESS ? "WMON" : raw.s
  return {
    address,
    symbol: raw.s,
    name: raw.n,
    decimals: known?.decimals ?? 18,
    logoUrl: known?.logoUrl ?? null,
    isNative: false,
    isTest: false,
    badge: badgeOf(raw.s),
    price: dec(raw.p),
    change24h: raw.c,
    volume24h: dec(raw.v),
    // The boards show a dash for "Volume change".
    volumeChange24h: null,
    liquidity: dec(raw.l),
    marketCap: dec(raw.mc),
    swaps24h: raw.sw,
    makers24h: raw.mk,
    ageDays: raw.a,
    security: null,
    primaryPair: {
      base: pairBase,
      quote: quoteAddress === pairBase ? USDC_ADDRESS : quoteAddress,
      pairAddress: mockPairAddress(pairBase, quoteAddress),
      symbol: `${pairBaseSymbol} / USDC`,
      dex: "Uniswap-V3",
    },
    spark7d: raw.sp.length > 1 ? raw.sp : null,
    type: raw.st ? "stablecoin" : raw.s === "WMON" ? "native_wrapped" : null,
  }
}

/** The 52 tokens in board order. Treat as read only. */
export const MOCK_TOKENS: readonly MarketToken[] = RAW_MOCK_TOKENS.map(buildToken)

export const MOCK_WMON: MarketToken = MOCK_TOKENS.find((t) => t.symbol === "WMON")!
export const MOCK_USDC: MarketToken = MOCK_TOKENS.find((t) => t.symbol === "USDC")!

/** Native MON. Not in the list. It shares the WMON price and logo. */
export const MOCK_MON: MarketToken = {
  ...MOCK_WMON,
  address: NATIVE_ADDRESS as Address,
  symbol: "MON",
  name: "Monad",
  isNative: true,
  type: "native",
  badge: "verified",
  primaryPair: null,
  spark7d: null,
}

const bySymbol = new Map<string, MarketToken>([...MOCK_TOKENS.map((t) => [t.symbol.toUpperCase(), t] as const), ["MON", MOCK_MON]])
const byAddress = new Map<string, MarketToken>([...MOCK_TOKENS.map((t) => [t.address.toLowerCase(), t] as const), [MOCK_MON.address.toLowerCase(), MOCK_MON]])

export function mockTokenBySymbol(symbol: string): MarketToken | undefined {
  return bySymbol.get(symbol.toUpperCase())
}

export function mockTokenByAddress(address: string): MarketToken | undefined {
  return byAddress.get(address.toLowerCase())
}

/** The raw row (high, low, swaps) behind a mock token. */
export function mockRawByAddress(address: string): RawMockToken | undefined {
  const t = byAddress.get(address.toLowerCase())
  return t ? RAW_MOCK_TOKENS.find((r) => r.s === t.symbol) : undefined
}

export const MOCK_WMON_PRICE = MOCK_WMON.price ?? "0.034336"

// ---------------------------------------------------------------------------------------------------------------
// Metadata and safety
// ---------------------------------------------------------------------------------------------------------------
export const MOCK_WMON_METADATA: TokenMetadata = {
  description: "Wrapped MON, Monad's native token as an ERC-20.",
  website: "https://www.monad.xyz",
  twitter: "https://x.com/monad",
  telegram: null,
  discord: "https://discord.com/invite/monad",
  logoUrl: "/coins/MON.png",
  deployedAt: null,
  deployerAddress: null,
  tags: null,
  category: "native_wrapped",
}

export const EMPTY_METADATA: TokenMetadata = {
  description: null,
  website: null,
  twitter: null,
  telegram: null,
  discord: null,
  logoUrl: null,
  deployedAt: null,
  deployerAddress: null,
  tags: null,
  category: null,
}

export const EMPTY_SAFETY: TokenSafety = { topHolders: null, devHolding: null, freezeAuthority: null, mintAuthority: null, dexPaid: null }

/** Scenario `safety`: the numbers of the old hard coded panel (88.79 and 4.2). */
export const MOCK_SAFETY: TokenSafety = { topHolders: 88.79, devHolding: 4.2, freezeAuthority: "Disabled", mintAuthority: "Renounced", dexPaid: "Paid" }

// ---------------------------------------------------------------------------------------------------------------
// Candles
// ---------------------------------------------------------------------------------------------------------------
const BASE_STEP = 14_400

export const RESOLUTION_SECONDS: Record<Resolution, number> = { "1": 60, "5": 300, "15": 900, "60": 3600, "240": 14_400, D: 86_400, W: 604_800 }

/**
 * The WMON series for a resolution. The 72 real 4h bars are shifted in time so that the last bar opens in the current 4h slot.
 * Coarser resolutions group bars. Finer ones split each bar along a straight path from its open to its close, with the bar's high and
 * low placed on two sub-bars. No randomness: the same call gives the same bars.
 */
export function mockCandleSeries(resolution: Resolution, nowSec: number): Candle[] {
  const last = RAW_WMON_CANDLES_4H[RAW_WMON_CANDLES_4H.length - 1]
  const shift = Math.floor(nowSec / BASE_STEP) * BASE_STEP - last.t
  const base: Candle[] = RAW_WMON_CANDLES_4H.map((r) => ({ time: r.t + shift, open: r.o, high: r.h, low: r.l, close: r.c, volume: r.v }))
  const step = RESOLUTION_SECONDS[resolution]
  if (step === BASE_STEP) return base
  if (step > BASE_STEP) {
    const groups = new Map<number, Candle>()
    for (const c of base) {
      const t = Math.floor(c.time / step) * step
      const g = groups.get(t)
      if (!g) groups.set(t, { ...c, time: t })
      else {
        g.high = Math.max(g.high, c.high)
        g.low = Math.min(g.low, c.low)
        g.close = c.close
        g.volume += c.volume
      }
    }
    return [...groups.values()].sort((a, b) => a.time - b.time)
  }
  const n = BASE_STEP / step
  const out: Candle[] = []
  for (const c of base) {
    const highAt = Math.floor((n - 1) * 0.3)
    const lowAt = Math.min(n - 1, Math.max(highAt + (n > 1 ? 1 : 0), Math.floor((n - 1) * 0.7)))
    for (let i = 0; i < n; i += 1) {
      const o = c.open + ((c.close - c.open) * i) / n
      const cl = c.open + ((c.close - c.open) * (i + 1)) / n
      out.push({
        time: c.time + i * step,
        open: o,
        close: cl,
        high: i === highAt ? Math.max(c.high, o, cl) : Math.max(o, cl),
        low: i === lowAt ? Math.min(c.low, o, cl) : Math.min(o, cl),
        volume: c.volume / n,
      })
    }
  }
  return out
}

/** Bars inside `[from, to]`. With `countBack` the last `countBack` bars up to `to`. */
export function sliceCandles(series: Candle[], q: { from: number; to: number; countBack?: number }): Candle[] {
  const upTo = series.filter((c) => c.time <= q.to)
  if (q.countBack) return upTo.slice(-q.countBack)
  return upTo.filter((c) => c.time >= q.from)
}

// ---------------------------------------------------------------------------------------------------------------
// Book and trades
// ---------------------------------------------------------------------------------------------------------------
function toLevels(rows: ReadonlyArray<{ price: number; size: number; total: number }>): BookLevel[] {
  return rows.map((r) => ({ price: dec(r.price)!, size: dec(r.size)!, total: dec(r.total)! }))
}

export function mockBookLevels(): { bids: BookLevel[]; asks: BookLevel[] } {
  return { bids: toLevels(RAW_BOOK_BIDS), asks: toLevels(RAW_BOOK_ASKS) }
}

/** Board numbers: best ask 0.034361, best bid 0.034311, mid 0.034336. */
export const MOCK_BOOK_TICK = "0.000001"

/** 14 trades, newest first. Ages are as in the snapshot, counted back from `nowMs`. */
export function mockTrades(nowMs: number, you: Address | null): BookTrade[] {
  return RAW_TRADES.map((t, i) => ({
    id: t.id,
    time: nowMs - t.offsetMs - 1_000,
    side: t.side,
    price: dec(t.price)!,
    size: dec(t.size)!,
    trader: i === 0 && you ? you : mockAddress(`trader:${t.trader}`),
    txHash: null,
  }))
}
