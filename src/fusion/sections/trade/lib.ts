/**
 * Trade page helpers: pair identity, number formats for the book and the header, tick sizes. Pure functions, no React.
 */
import { ESSENTIAL_TOKENS, WMON_ADDRESSES } from "@/config/tokens"

import { NETWORK_KEY } from "@/fusion/lib/constants"
import { MISSING, formatAmount, formatCompact, formatPrice, formatUsd, shortAddress, splitDim } from "@/fusion/lib/format"
import type { Address, Network, PairRef } from "@/fusion/data/types"
import { isAddress } from "@/fusion/data/types"
import { addDecimal, cmpDecimal, decimalToNumber, divDecimal, isDecimal, mulDecimal } from "@/fusion/data/live/swap.math"

// ---------------------------------------------------------------------------------------------------------------
// Pair identity
// ---------------------------------------------------------------------------------------------------------------
export function usdcAddress(network: Network): Address {
  const tokens = ESSENTIAL_TOKENS[NETWORK_KEY[network]] ?? ESSENTIAL_TOKENS["monad-mainnet"]
  return tokens.USDC.address.toLowerCase() as Address
}

export function wmonAddress(network: Network): Address {
  return (WMON_ADDRESSES[NETWORK_KEY[network]] ?? WMON_ADDRESSES["monad-mainnet"]).toLowerCase() as Address
}

/**
 * The quote token of a Trade link. `quote` is an address or a registry symbol. Without it the quote is USDC
 * (WMON when the base is USDC itself, because USDC / USDC is not a pair).
 */
export function resolveQuote(base: Address, quoteParam: string | null | undefined, network: Network): Address {
  const usdc = usdcAddress(network)
  if (quoteParam) {
    if (isAddress(quoteParam)) return quoteParam.toLowerCase() as Address
    const tokens = ESSENTIAL_TOKENS[NETWORK_KEY[network]] ?? {}
    const hit = Object.values(tokens).find((t) => t.symbol.toLowerCase() === quoteParam.toLowerCase() && !t.isNative)
    if (hit) return hit.address.toLowerCase() as Address
    if (quoteParam.toLowerCase() === "mon") return wmonAddress(network)
  }
  return base.toLowerCase() === usdc ? wmonAddress(network) : usdc
}

export function pairRefOf(base: Address, quote: Address): PairRef {
  return { base: base.toLowerCase() as Address, quote: quote.toLowerCase() as Address }
}

/**
 * The symbol of a token that the app ships in its registry (`src/config/tokens.ts`: WMON, USDC, USDT0 and the like), or `undefined`.
 * The page uses it while the pair loads, so the skeleton state still reads "Size (WMON)". It is not market data.
 */
export function registrySymbol(address: string | null | undefined): string | undefined {
  if (!address) return undefined
  const wanted = address.toLowerCase()
  for (const tokens of Object.values(ESSENTIAL_TOKENS)) {
    const hit = Object.values(tokens ?? {}).find((t) => t.address.toLowerCase() === wanted && !t.isNative)
    if (hit) return hit.symbol
  }
  return undefined
}

/** Show the contract address when the symbol is unavailable. */
export function symbolText(symbol: string | null | undefined, address: Address): string {
  if (!symbol || symbol === "[TOKEN]" || symbol === "[SYM]") return shortAddress(address)
  return symbol
}

// ---------------------------------------------------------------------------------------------------------------
// Header numbers
// ---------------------------------------------------------------------------------------------------------------
const DOLLAR_QUOTES = new Set(["USDC", "USDT0", "USDT", "USDM", "AUSD", "DAI"])

/** The quote token is a dollar stablecoin (or not known yet, which keeps the board's "$"). */
export function isDollarQuote(symbol: string | null | undefined): boolean {
  return !symbol || DOLLAR_QUOTES.has(symbol.toUpperCase())
}

/**
 * The hero price: "$0.034336" and "$0.13691" with the last 2 characters dimmed. The source gives up to 6 decimals. Trailing zeros are
 * trimmed down to 4 decimals (2 from 1000 up), so a price the source gave as 0.13691 is not shown as 0.136910.
 */
export function heroPrice(price: string | null | undefined, quoteSymbol?: string | null): { prefix: string; head: string; tail: string } {
  if (!price) return { prefix: "", head: MISSING, tail: "" }
  // The "$" is for a dollar quote only. A pair quoted in WMON shows the bare number (the pair name gives the unit).
  const p = formatPrice(price, { currency: isDollarQuote(quoteSymbol) ? "$" : "", decimals: 6 })
  let body = p.head
  const m = /^([\d,]+)\.(\d+)$/.exec(body)
  if (m) {
    const min = Number(m[1].replace(/,/g, "")) >= 1000 ? 2 : 4
    let frac = m[2]
    while (frac.length > min && frac.endsWith("0")) frac = frac.slice(0, -1)
    body = `${m[1]}.${frac}`
  }
  const k = Math.min(2, body.length)
  return { prefix: p.prefix, head: body.slice(0, body.length - k), tail: body.slice(body.length - k) }
}

/** 24h low and high. A missing value is the dash. */
export function statPrice(value: string | null | undefined, currency = ""): string {
  if (!value) return MISSING
  return formatPrice(value, { currency, decimals: 6 }).text
}

export function statVolume(value: string | null | undefined): string {
  if (!value) return MISSING
  return formatCompact(value, { precise: true })
}

// ---------------------------------------------------------------------------------------------------------------
// Order book formats
// ---------------------------------------------------------------------------------------------------------------
/** Decimals of a tick size: "0.0001" gives 4. */
export function tickDecimals(tick: string): number {
  const dot = tick.indexOf(".")
  return dot < 0 ? 0 : tick.length - dot - 1
}

/** The tick sizes of the stepper: powers of ten from the source tick (or 0.0001) up to 1. */
export function tickOptions(sourceTick: string | null | undefined): string[] {
  const out: string[] = []
  let dp = Math.min(8, Math.max(0, sourceTick && isDecimal(sourceTick) ? tickDecimals(sourceTick) : 4))
  for (; dp >= 0; dp -= 1) out.push(dp === 0 ? "1" : `0.${"0".repeat(dp - 1)}1`)
  return out
}

/** Trim a price string to `dp` decimals (rows are grouped to the tick, so the extra digits are zeros). */
export function priceAtTick(price: string, dp: number): string {
  const [i, f = ""] = price.split(".")
  if (dp === 0) return i
  return `${i}.${f.padEnd(dp, "0").slice(0, dp)}`
}

/** "10.00K", "200.00", "535.45K". Desktop book sizes. */
export function bookSizeDesktop(value: string): string {
  const n = Number(value)
  if (!Number.isFinite(n)) return MISSING
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`
  if (n >= 1000) return `${(n / 1000).toFixed(2)}K`
  return n.toFixed(2)
}

/** "20.0K", "109", "21.2K". Mobile book sizes. */
export function bookSizeMobile(value: string): string {
  const n = Number(value)
  if (!Number.isFinite(n)) return MISSING
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`
  if (n >= 1000) return `${(n / 1000).toFixed(1)}K`
  return n >= 100 ? String(Math.round(n)) : n.toFixed(2)
}

/** Recent trade size: "6.36". */
export function tradeSize(value: string): string {
  return formatAmount(value, { maxDecimals: 2, minDecimals: 2 })
}

/** Convert a quote-USD price to MON. `monUsd` is the price of one MON in USD. `null` when it cannot be done. */
export function toMon(price: string, monUsd: string | null | undefined): string | null {
  if (!monUsd || !isDecimal(monUsd) || cmpDecimal(monUsd, "0") <= 0) return null
  return divDecimal(price, monUsd, 10)
}

/** Best ask minus best bid, and that gap in percent of the mid: "0.000050 (0.15%)". `null` when a side is empty. */
export function spreadText(bestBid: number | null | undefined, bestAsk: number | null | undefined): string | null {
  if (bestBid == null || bestAsk == null) return null
  const mid = (bestBid + bestAsk) / 2
  if (!(mid > 0)) return null
  return `${(bestAsk - bestBid).toFixed(6)} (${(((bestAsk - bestBid) / mid) * 100).toFixed(2)}%)`
}

/** Share of the total in percent, one decimal. */
export function share(part: number, total: number): number {
  if (!(total > 0)) return 0
  return Math.round((part / total) * 1000) / 10
}

export { addDecimal, cmpDecimal, decimalToNumber, mulDecimal, formatUsd, splitDim }
