/**
 * Live token directory for the market adapters: fetches `/api/tokens/*`, repairs the known bad fields and caches the result.
 * `live/market.ts`, `live/book.ts` and `live/swap.ts` share it. Module state lives for the page life.
 *
 * Repairs (ENDPOINTS-EXISTING.md section 2.1, APP-MAP-01-02 section 0.1):
 * - D1  `priceChange` is absurd for large tokens and exactly "0.00" for most others. A value above +1000 or at or below -90 is `null`:
 *       the live list sends -97.4 to -97.9 for nearly every token at once (a baseline defect, backend ticket in docs/frontend/10-markets.md).
 *       A stablecoin above 10 percent either way is `null`. An exact 0 is `null` too, except on a stablecoin (the backend writes 0 for
 *       "unknown"). Never an invented number.
 * - D8  `security` is not trusted: always `null`.
 * - D9  "0.00" liquidity or market cap means no value: `null`.
 * - The Monad logo is on USDC and WMON. It stays on MON and WMON only.
 * - Native MON comes back with a price of 0.000004. It takes the WMON price (1 MON is 1 WMON).
 * - A stablecoin priced more than 50 percent away from 1 (AUSD at 32.44) has no price: `null`.
 * - A volume change above 100000 percent is `null`.
 * - The `primaryPair` of the backend names its legs by symbol. The adapter resolves them to addresses or drops the pair.
 */
import { parseAbi, type PublicClient } from "viem"
import { z } from "zod"

import { ESSENTIAL_TOKENS } from "@/config/tokens"

import { FAUCET_TOKENS, MARKETS_FETCH_LIMIT, NATIVE_ADDRESS, WMON_ADDRESS } from "../../lib/constants"
import { marketTokenPageSchema, type MarketToken } from "../contracts/market"
import { ServiceError, isAddress, parseResponse, type Address, type Paged, type PairRef } from "../types"
import { BACKEND_SORT } from "./market.logic"
import { apiRequest, errorForResponse } from "./market.http"
import { toDecimalString } from "./swap.math"

// ---------------------------------------------------------------------------------------------------------------
// Constants and static knowledge
// ---------------------------------------------------------------------------------------------------------------
const ZERO = NATIVE_ADDRESS.toLowerCase()
const WMON = WMON_ADDRESS.toLowerCase()

/** A fragment of the Monad logo URL that the backend also puts on USDC (same CDN hash). */
const MONAD_LOGO_FRAGMENT = "dbdf1b40bce8361d"

/** The list is mainnet only: the market endpoints take no network. */
const MAX_PAGES = 15
const SNAPSHOT_TTL_MS = 30_000
const TOKEN_TTL_MS = 60_000

export interface DirToken {
  address: Address
  symbol: string
  name: string
  decimals: number
  logoUrl: string | null
  isNative: boolean
  isTest: boolean
}

let staticByAddress: Map<string, DirToken> | null = null
let staticBySymbol: Map<string, DirToken> | null = null

function buildStatic(): void {
  const byAddress = new Map<string, DirToken>()
  const bySymbol = new Map<string, DirToken>()
  const add = (t: DirToken) => {
    byAddress.set(t.address.toLowerCase(), t)
    bySymbol.set(t.symbol.toUpperCase(), t)
  }
  add({ address: NATIVE_ADDRESS as Address, symbol: "MON", name: "Monad", decimals: 18, logoUrl: null, isNative: true, isTest: false })
  for (const t of Object.values(ESSENTIAL_TOKENS["monad-mainnet"])) {
    if (t.address.toLowerCase() === ZERO) continue
    // The logo of a token the app ships (`src/config/tokens.ts`) is the fallback when the list drops or mislabels the backend logo.
    add({ address: t.address.toLowerCase() as Address, symbol: t.symbol, name: t.name, decimals: t.decimals, logoUrl: t.logoUrl ?? null, isNative: false, isTest: false })
  }
  for (const t of FAUCET_TOKENS) {
    add({ address: t.address.toLowerCase() as Address, symbol: t.symbol, name: t.name, decimals: t.decimals, logoUrl: null, isNative: false, isTest: true })
  }
  // The static config names WMON "Wrapped Monad". The list says "Wrapped MON". Keep the symbol, let the list name win.
  staticByAddress = byAddress
  staticBySymbol = bySymbol
}

export function staticToken(address: string): DirToken | null {
  if (!staticByAddress) buildStatic()
  return staticByAddress!.get(address.toLowerCase()) ?? null
}

function staticTokenBySymbol(symbol: string): DirToken | null {
  if (!staticBySymbol) buildStatic()
  return staticBySymbol!.get(symbol.toUpperCase()) ?? null
}

const TEST_ADDRESSES = new Set(FAUCET_TOKENS.map((t) => t.address.toLowerCase()))

/** Stablecoin symbols known to hold 1 USD. Used with the backend `type` for the price sanity check and the quote side of a pair. */
const STABLE_SYMBOLS = new Set(["USDC", "USDT", "USDT0", "DAI", "TUSDC", "TUSDC2", "TUSDT", "TDAI", "AUSD", "USDM"])

export function isStableToken(t: Pick<MarketToken, "symbol" | "type">): boolean {
  return t.type === "stablecoin" || STABLE_SYMBOLS.has(t.symbol.toUpperCase())
}

// ---------------------------------------------------------------------------------------------------------------
// Raw schemas
// ---------------------------------------------------------------------------------------------------------------
const numLike = z.union([z.string(), z.number()]).nullish()

const rawPrimaryPairSchema = z
  .object({
    pairAddress: z.string().nullish(),
    baseToken: z.string().nullish(),
    quoteToken: z.string().nullish(),
    pairSymbol: z.string().nullish(),
    dex: z.string().nullish(),
  })
  .passthrough()

export const rawTokenSchema = z
  .object({
    address: z.string(),
    symbol: z.string(),
    name: z.string().nullish(),
    decimals: numLike,
    logo: z.string().nullish(),
    type: z.string().nullish(),
    price: numLike,
    priceChange: numLike,
    volume: numLike,
    volumeChange: numLike,
    marketCap: numLike,
    liquidity: numLike,
    swaps: numLike,
    makers: numLike,
    security: numLike,
    age: numLike,
    primaryPair: rawPrimaryPairSchema.nullish(),
    spark7d: z.array(z.number()).nullish(),
  })
  .passthrough()
export type RawToken = z.infer<typeof rawTokenSchema>

const marketResponseSchema = z
  .object({
    data: z
      .object({
        tokens: z.array(rawTokenSchema),
        metadata: z.object({ sortBy: z.string().nullish(), order: z.string().nullish() }).passthrough().nullish(),
      })
      .passthrough(),
    pagination: z.object({ limit: numLike, offset: numLike, total: numLike }).passthrough().nullish(),
  })
  .passthrough()

const searchResponseSchema = z
  .object({
    data: z.object({ tokens: z.array(rawTokenSchema) }).passthrough(),
  })
  .passthrough()

// ---------------------------------------------------------------------------------------------------------------
// Number helpers
// ---------------------------------------------------------------------------------------------------------------
function num(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null
  if (typeof value === "string") {
    const v = value.trim().replace(/,/g, "")
    if (v === "") return null
    const n = Number(v)
    return Number.isFinite(n) ? n : null
  }
  return null
}

function intOrNull(value: unknown): number | null {
  const n = num(value)
  return n === null ? null : Math.trunc(n)
}

/** A decimal string for a value that must be above zero. "0.00" gives `null` (D9). */
function positiveDecimal(value: unknown): string | null {
  const n = num(value)
  if (n === null || n <= 0) return null
  return toDecimalString(value)
}

function round2(n: number): number {
  return Math.round(n * 100) / 100
}

/** Repair rule D1. See the header of this file. */
export function repairChange(raw: number | null, type: string | null): number | null {
  if (raw === null || !Number.isFinite(raw)) return null
  if (raw > 1000 || raw <= -90) return null
  // A stablecoin does not move 10 percent in a day. A larger value is the same defect as the others.
  if (type === "stablecoin" && Math.abs(raw) > 10) return null
  if (raw === 0 && type !== "stablecoin") return null
  return round2(raw)
}

// ---------------------------------------------------------------------------------------------------------------
// Normalisation
// ---------------------------------------------------------------------------------------------------------------
/** Symbol to the address of the most active row seen so far. */
const symbolIndex = new Map<string, { address: Address; volume: number }>()
let lastWmonPrice: string | null = null

function indexSymbol(raw: RawToken, address: Address): void {
  const key = raw.symbol.toUpperCase()
  const volume = num(raw.volume) ?? 0
  const current = symbolIndex.get(key)
  if (!current || volume > current.volume) symbolIndex.set(key, { address, volume })
}

function resolveLeg(symbol: string | null | undefined, ownSymbol: string, ownAddress: Address): Address | null {
  if (!symbol) return null
  const key = symbol.toUpperCase()
  if (key === ownSymbol.toUpperCase()) return ownAddress
  // A pair is always priced against WMON on chain. "MON" in a pair name means WMON.
  if (key === "MON") return WMON as Address
  const known = staticTokenBySymbol(key)
  if (known) return known.address
  return symbolIndex.get(key)?.address ?? null
}

function normalizePair(raw: RawToken, address: Address): MarketToken["primaryPair"] {
  const pp = raw.primaryPair
  if (!pp || !pp.pairAddress || !isAddress(pp.pairAddress)) return null
  const base = resolveLeg(pp.baseToken, raw.symbol, address)
  const quote = resolveLeg(pp.quoteToken, raw.symbol, address)
  if (!base || !quote) return null
  const label = pp.pairSymbol && pp.pairSymbol.trim() !== "" ? pp.pairSymbol.replace(/\s*\/\s*/, " / ") : `${pp.baseToken ?? ""} / ${pp.quoteToken ?? ""}`
  return { base, quote, pairAddress: pp.pairAddress.toLowerCase() as Address, symbol: label, dex: pp.dex ?? null }
}

/** Logo rule: the Monad logo belongs to MON and WMON only. */
function repairLogo(logo: string | null | undefined, address: string, type: string | null): string | null {
  // A shipped token (USDC, USDT0) falls back to its logo in `src/config/tokens.ts` when the list has none or the Monad logo.
  const shipped = staticToken(address.toLowerCase())?.logoUrl ?? null
  if (!logo || logo.trim() === "") return shipped
  if (logo.includes(MONAD_LOGO_FRAGMENT)) {
    const a = address.toLowerCase()
    return a === ZERO || a === WMON || type === "native" || type === "native_wrapped" ? logo : shipped
  }
  return logo
}

export interface NormalizeEnv {
  /** WMON price in USD, for the native MON row. */
  monPrice: string | null
  source: "list" | "search"
}

export function normalizeToken(raw: RawToken, env: NormalizeEnv): MarketToken | null {
  if (!isAddress(raw.address)) return null
  const address = raw.address.toLowerCase() as Address
  const known = staticToken(address)
  const type = raw.type && raw.type.trim() !== "" ? raw.type : null
  const isNative = address === ZERO

  const tokenLike = { symbol: raw.symbol, type }
  const stable = isStableToken(tokenLike) && !isNative
  let price = positiveDecimal(raw.price)
  let change = repairChange(num(raw.priceChange), stable ? "stablecoin" : type)
  if (isNative) {
    price = env.monPrice
    change = null
  }
  if (price !== null && stable) {
    const p = Number(price)
    if (Math.abs(p - 1) > 0.5) price = null
  }
  const volumeChange = num(raw.volumeChange)
  const decimalsRaw = intOrNull(raw.decimals)
  const decimals = known ? known.decimals : decimalsRaw !== null && decimalsRaw >= 0 && decimalsRaw <= 36 ? decimalsRaw : 18

  return {
    address,
    symbol: known && isNative ? "MON" : raw.symbol,
    name: raw.name && raw.name.trim() !== "" ? raw.name : raw.symbol,
    decimals,
    logoUrl: repairLogo(raw.logo, address, type),
    isNative,
    isTest: TEST_ADDRESSES.has(address),
    badge: null,
    price,
    change24h: change,
    volume24h: toDecimalString(raw.volume),
    volumeChange24h: volumeChange !== null && Math.abs(volumeChange) <= 100_000 ? round2(volumeChange) : null,
    liquidity: positiveDecimal(raw.liquidity),
    marketCap: positiveDecimal(raw.marketCap),
    swaps24h: intOrNull(raw.swaps),
    makers24h: intOrNull(raw.makers),
    ageDays: env.source === "list" ? num(raw.age) : null,
    // D8: the score is a default value in some responses. Not trusted.
    security: null,
    primaryPair: normalizePair(raw, address),
    spark7d: raw.spark7d && raw.spark7d.length > 1 ? raw.spark7d : null,
    type,
  }
}

/** Normalise a batch of raw rows. Updates the symbol index, the WMON price and the token cache. */
export function normalizeBatch(rows: readonly RawToken[], source: "list" | "search"): MarketToken[] {
  for (const raw of rows) {
    if (isAddress(raw.address)) indexSymbol(raw, raw.address.toLowerCase() as Address)
  }
  const wmonRow = rows.find((r) => r.address.toLowerCase() === WMON)
  const wmonPrice = wmonRow ? positiveDecimal(wmonRow.price) : null
  if (wmonPrice) lastWmonPrice = wmonPrice
  const env: NormalizeEnv = { monPrice: wmonPrice ?? lastWmonPrice, source }
  const out: MarketToken[] = []
  const seen = new Set<string>()
  for (const raw of rows) {
    const token = normalizeToken(raw, env)
    if (!token || seen.has(token.address)) continue
    seen.add(token.address)
    out.push(token)
    rememberToken(token)
  }
  return out
}

// ---------------------------------------------------------------------------------------------------------------
// Token cache and snapshot
// ---------------------------------------------------------------------------------------------------------------
interface CachedToken {
  token: MarketToken
  at: number
}
const tokenCache = new Map<string, CachedToken>()

function rememberToken(token: MarketToken): void {
  const prev = tokenCache.get(token.address)
  // A search row has no pair and no age. Keep the richer row's fields.
  const merged: MarketToken =
    prev && !token.primaryPair && prev.token.primaryPair
      ? { ...token, primaryPair: prev.token.primaryPair, ageDays: token.ageDays ?? prev.token.ageDays, spark7d: token.spark7d ?? prev.token.spark7d }
      : token
  tokenCache.set(token.address, { token: merged, at: Date.now() })
}

export interface Snapshot {
  items: MarketToken[]
  total: number
  at: number
}

let snapshot: Snapshot | null = null
let snapshotFlight: Promise<Snapshot> | null = null

export function peekSnapshot(): Snapshot | null {
  return snapshot
}

export interface TokenPage {
  items: MarketToken[]
  total: number | null
  /** What the upstream says it sorted by. `null` when it does not say. */
  sortedBy: { sortBy: string; order: string } | null
  at: number
}

/** One page of `/api/tokens/market`. Pass `sort` to request a server side sort (the proxy may ignore it). */
export async function fetchTokenPage(offset: number, limit: number, sort?: { key: keyof typeof BACKEND_SORT; dir: "asc" | "desc" }): Promise<TokenPage> {
  const params = new URLSearchParams({ limit: String(limit), offset: String(offset) })
  const backendKey = sort ? BACKEND_SORT[sort.key] : undefined
  if (sort && backendKey) {
    params.set("sortBy", backendKey)
    params.set("order", sort.dir)
  }
  const source = "GET /api/tokens/market"
  const res = await apiRequest(`/api/tokens/market?${params.toString()}`)
  if (!res.ok) throw errorForResponse(res, source)
  const body = parseResponse(marketResponseSchema, res.body, source)
  if ((res.body as { success?: unknown } | null)?.success === false) throw new ServiceError("unavailable", `${source} reported a failure.`)
  const items = normalizeBatch(body.data.tokens, "list")
  const at = Date.now()
  const total = num(body.pagination?.total)
  const meta = body.data.metadata
  const page: TokenPage = {
    items,
    total: total === null ? null : Math.trunc(total),
    sortedBy: meta?.sortBy && meta.order ? { sortBy: meta.sortBy, order: meta.order } : null,
    at,
  }
  parseResponse(marketTokenPageSchema, { items, total: page.total, offset, limit, hasMore: false, updatedAt: at } satisfies Paged<MarketToken>, `${source} (normalised)`)
  return page
}

/** Every token: all pages, de-duplicated by address, cached for 30 s. Concurrent callers share one load. */
export async function loadAllTokens(opts: { maxAgeMs?: number } = {}): Promise<Snapshot> {
  const maxAge = opts.maxAgeMs ?? SNAPSHOT_TTL_MS
  if (snapshot && Date.now() - snapshot.at <= maxAge) return snapshot
  if (snapshotFlight) return snapshotFlight
  const flight = (async () => {
    // Sort by name: the backend pages are only stable when the sort key has no ties. By volume (the default) 664 rows come back as 383
    // distinct tokens over 7 pages, because the many zero volume tokens swap places between requests. Names do not tie.
    const stable = { key: "name", dir: "asc" } as const
    const first = await fetchTokenPage(0, MARKETS_FETCH_LIMIT, stable)
    const total = first.total ?? first.items.length
    const pages = Math.min(MAX_PAGES, Math.ceil(total / MARKETS_FETCH_LIMIT))
    const rest = await Promise.all(Array.from({ length: Math.max(0, pages - 1) }, (_, i) => fetchTokenPage((i + 1) * MARKETS_FETCH_LIMIT, MARKETS_FETCH_LIMIT, stable)))
    const seen = new Set<string>()
    const items: MarketToken[] = []
    for (const page of [first, ...rest]) {
      for (const t of page.items) {
        if (seen.has(t.address)) continue
        seen.add(t.address)
        items.push(t)
      }
    }
    const next: Snapshot = { items, total: Math.max(total, items.length), at: Date.now() }
    snapshot = next
    return next
  })()
  snapshotFlight = flight
  try {
    return await flight
  } finally {
    if (snapshotFlight === flight) snapshotFlight = null
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Search and single token
// ---------------------------------------------------------------------------------------------------------------
export async function searchTokenRows(query: string, limit: number): Promise<MarketToken[]> {
  const source = "GET /api/tokens/search"
  const params = new URLSearchParams({ q: query, limit: String(Math.min(50, Math.max(1, limit))) })
  const res = await apiRequest(`/api/tokens/search?${params.toString()}`)
  if (!res.ok) throw errorForResponse(res, source)
  const body = parseResponse(searchResponseSchema, res.body, source)
  return normalizeBatch(body.data.tokens, "search")
}

const lookups = new Map<string, Promise<MarketToken | null>>()
const misses = new Map<string, number>()

/** The native MON row. It takes the logo and the price of WMON. */
export function nativeMonToken(): MarketToken {
  const wmon = tokenCache.get(WMON)?.token ?? null
  return {
    address: NATIVE_ADDRESS as Address,
    symbol: "MON",
    name: "Monad",
    decimals: 18,
    logoUrl: wmon?.logoUrl ?? null,
    isNative: true,
    isTest: false,
    badge: null,
    price: wmon?.price ?? lastWmonPrice,
    change24h: null,
    volume24h: null,
    volumeChange24h: null,
    liquidity: null,
    marketCap: null,
    swaps24h: null,
    makers24h: null,
    ageDays: null,
    security: null,
    primaryPair: null,
    spark7d: null,
    type: "native",
  }
}

/**
 * One token row by address: the cache (60 s), then `/api/tokens/search?q=<address>`. `null` when no source knows it.
 * Native MON (the zero address) is built from WMON.
 */
export async function getMarketToken(address: string): Promise<MarketToken | null> {
  if (!isAddress(address)) return null
  const key = address.toLowerCase()
  if (key === ZERO) {
    if (!tokenCache.has(WMON)) await getMarketToken(WMON).catch(() => null)
    return nativeMonToken()
  }
  const cached = tokenCache.get(key)
  if (cached && Date.now() - cached.at <= TOKEN_TTL_MS) return cached.token
  const missAt = misses.get(key)
  if (missAt && Date.now() - missAt <= TOKEN_TTL_MS) return null
  const pending = lookups.get(key)
  if (pending) return pending
  const flight = (async () => {
    const rows = await searchTokenRows(key, 5)
    const hit = rows.find((r) => r.address === key) ?? null
    if (!hit) misses.set(key, Date.now())
    return hit ? (tokenCache.get(key)?.token ?? hit) : null
  })()
  lookups.set(key, flight)
  try {
    return await flight
  } finally {
    lookups.delete(key)
  }
}

/** The cached row, however old. `null` when never loaded. */
export function peekToken(address: string): MarketToken | null {
  return tokenCache.get(address.toLowerCase())?.token ?? null
}

// ---------------------------------------------------------------------------------------------------------------
// Chain fallback for unknown tokens
// ---------------------------------------------------------------------------------------------------------------
const ERC20_META_ABI = parseAbi(["function decimals() view returns (uint8)", "function symbol() view returns (string)", "function name() view returns (string)"])

/** Read `symbol`, `name` and `decimals` from the contract. `null` when it is not an ERC-20. */
export async function readErc20Meta(rpc: PublicClient, address: Address): Promise<DirToken | null> {
  try {
    const [decimals, symbol, name] = await Promise.all([
      rpc.readContract({ address, abi: ERC20_META_ABI, functionName: "decimals" }),
      rpc.readContract({ address, abi: ERC20_META_ABI, functionName: "symbol" }),
      rpc.readContract({ address, abi: ERC20_META_ABI, functionName: "name" }).catch(() => ""),
    ])
    return { address: address.toLowerCase() as Address, symbol: String(symbol), name: String(name) || String(symbol), decimals: Number(decimals), logoUrl: null, isNative: false, isTest: false }
  } catch {
    return null
  }
}

const chainMeta = new Map<string, Promise<DirToken | null>>()

/**
 * Symbol, name and decimals of a token. Order: the static config (it fixes wrong backend decimals), the token cache, the search route,
 * then the contract itself when `opts.rpc` is given.
 */
export async function getTokenInfo(address: string, opts: { rpc?: PublicClient } = {}): Promise<DirToken | null> {
  if (!isAddress(address)) return null
  const key = address.toLowerCase()
  const known = staticToken(key)
  if (known) {
    const listed = tokenCache.get(key)?.token
    return listed ? { ...known, logoUrl: listed.logoUrl, name: known.isTest ? known.name : listed.name } : known
  }
  try {
    const row = await getMarketToken(key)
    if (row) return { address: row.address, symbol: row.symbol, name: row.name, decimals: row.decimals, logoUrl: row.logoUrl, isNative: row.isNative, isTest: row.isTest }
  } catch (e) {
    if (!opts.rpc) throw e
  }
  if (!opts.rpc) return null
  let flight = chainMeta.get(key)
  if (!flight) {
    flight = readErc20Meta(opts.rpc, key as Address)
    chainMeta.set(key, flight)
  }
  return flight
}

// ---------------------------------------------------------------------------------------------------------------
// Pairs
// ---------------------------------------------------------------------------------------------------------------
export interface ResolvedPair {
  pairAddress: Address
  base: Address
  quote: Address
  /** `true` when the pair lists the requested quote first. The series of such a pair is the quote token, so the adapter does not use it. */
  inverted: boolean
  dex: string | null
  label: string | null
}

const pairCache = new Map<string, { value: ResolvedPair | null; at: number }>()

/** Native MON trades as WMON. */
export function tradable(address: string): Address {
  return (address.toLowerCase() === ZERO ? WMON_ADDRESS : address).toLowerCase() as Address
}

/**
 * Find the pair address for `ref`. A `ref.pairAddress` wins. Otherwise the `primaryPair` of the base or the quote row decides, when its
 * two legs are exactly the requested base and quote. `null` when no row names such a pair.
 */
export async function resolvePair(ref: PairRef): Promise<ResolvedPair | null> {
  const base = tradable(ref.base)
  const quote = tradable(ref.quote)
  if (ref.pairAddress) {
    return { pairAddress: ref.pairAddress.toLowerCase() as Address, base, quote, inverted: false, dex: null, label: null }
  }
  const key = `${base}|${quote}`
  const cached = pairCache.get(key)
  if (cached && Date.now() - cached.at <= (cached.value ? 10 * 60_000 : TOKEN_TTL_MS)) return cached.value
  const snap = await loadAllTokens({ maxAgeMs: 10 * 60_000 })
  const find = (a: string) => snap.items.find((t) => t.address === a) ?? peekToken(a)
  let found: ResolvedPair | null = null
  for (const row of [find(base), find(quote)]) {
    const pp = row?.primaryPair
    if (!pp || !pp.pairAddress) continue
    const legs = [pp.base.toLowerCase(), pp.quote.toLowerCase()]
    if (legs.includes(base) && legs.includes(quote) && base !== quote) {
      found = { pairAddress: pp.pairAddress, base, quote, inverted: pp.base.toLowerCase() !== base, dex: pp.dex, label: pp.symbol }
      break
    }
  }
  pairCache.set(key, { value: found, at: Date.now() })
  return found
}

/** Used by tests and by the adapters when the market route reports a missing route: forget cached lookups. */
export function resetMarketDirectory(): void {
  snapshot = null
  snapshotFlight = null
  tokenCache.clear()
  misses.clear()
  pairCache.clear()
  symbolIndex.clear()
  lastWmonPrice = null
}

