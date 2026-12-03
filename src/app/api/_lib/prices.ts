/**
 * USD prices of tokens, read from the backend market list (`/api/price-feed/tokens/market`, volume order).
 * The backend has no price endpoint: `/api/tokens/prices` does not exist there (it is read as a token address).
 *
 * Rules that keep the value honest:
 * - A price is a positive finite number, or `null`. The code never returns a guess or a hard-coded price.
 * - Native MON (the zero address) has a wrong row upstream (0.000004). It takes the WMON price, which is 1:1.
 * - A stablecoin whose price is outside 0.5 to 1.5 is a bad row (AUSD reads 32.44). It becomes `null`.
 */
import { getCached, setCached } from "@/lib/cache"
import { getWMONAddress } from "@/config/tokens"
import { backendGet } from "./backend"

export const NATIVE_ADDRESS = "0x0000000000000000000000000000000000000000"
const PAGE_SIZE = 100
const MAX_PAGES = 8
const PAGE_TTL_MS = 30_000

type MarketRow = { address: string; symbol: string; price: string | null; type: string | null }
type MarketPage = { rows: MarketRow[]; total: number }

async function loadPage(offset: number): Promise<MarketPage> {
  const key = `prices:page:${offset}`
  const hit = getCached<MarketPage>(key)
  if (hit) return hit

  const body = await backendGet<{
    data?: { tokens?: MarketRow[] }
    pagination?: { total?: number }
  }>("/api/price-feed/tokens/market", { query: { limit: PAGE_SIZE, offset }, timeoutMs: 25000 })

  const page: MarketPage = {
    rows: (body.data?.tokens ?? []).map((t) => ({
      address: String(t.address).toLowerCase(),
      symbol: t.symbol,
      price: t.price ?? null,
      type: t.type ?? null,
    })),
    total: body.pagination?.total ?? 0,
  }
  setCached(key, page, PAGE_TTL_MS, { fixedExpiry: true })
  return page
}

/** Number of tokens the backend lists. `null` when the backend is not reachable. */
export async function getTokenCount(): Promise<number | null> {
  try {
    const first = await loadPage(0)
    return first.total > 0 ? first.total : null
  } catch {
    return null
  }
}

function cleanPrice(row: MarketRow): number | null {
  const n = Number.parseFloat(row.price ?? "")
  if (!Number.isFinite(n) || n <= 0) return null
  if (row.type === "stablecoin" && (n < 0.5 || n > 1.5)) return null
  return n
}

/**
 * Prices for the given token addresses (any case). The result maps each lower-case address to a USD price or `null`.
 * With no addresses it returns the first page (the 100 tokens with the most volume).
 * Pages load until every address is found, at most 8 pages (800 rows), and each page is cached for 30 seconds.
 */
export async function getUsdPrices(addresses: string[]): Promise<Record<string, number | null>> {
  const wanted = Array.from(new Set(addresses.map((a) => a.toLowerCase())))
  const byAddress = new Map<string, number | null>()

  const absorb = (page: MarketPage) => {
    for (const row of page.rows) if (!byAddress.has(row.address)) byAddress.set(row.address, cleanPrice(row))
  }

  const first = await loadPage(0)
  absorb(first)

  // Native MON is priced from WMON, so WMON must be found too.
  const wmonAddress = getWMONAddress("monad-mainnet").toLowerCase()
  const search = wanted.includes(NATIVE_ADDRESS) ? [...wanted, wmonAddress] : wanted
  const missing = () => search.filter((a) => a !== NATIVE_ADDRESS && !byAddress.has(a))
  if (wanted.length > 0 && missing().length > 0 && first.total > PAGE_SIZE) {
    const pageCount = Math.min(MAX_PAGES, Math.ceil(first.total / PAGE_SIZE))
    const offsets = Array.from({ length: pageCount - 1 }, (_, i) => (i + 1) * PAGE_SIZE)
    const pages = await Promise.allSettled(offsets.map(loadPage))
    for (const result of pages) if (result.status === "fulfilled") absorb(result.value)
  }

  const out: Record<string, number | null> = {}
  const targets = wanted.length > 0 ? wanted : Array.from(byAddress.keys())
  const wmon = byAddress.get(wmonAddress) ?? null
  for (const address of targets) {
    out[address] = address === NATIVE_ADDRESS ? wmon : (byAddress.get(address) ?? null)
  }
  return out
}
