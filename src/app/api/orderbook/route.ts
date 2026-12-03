import { NextRequest, NextResponse } from "next/server"
import { getCached, setCached } from "@/lib/cache"

export const dynamic = 'force-dynamic'
export const revalidate = 0

// Kuru API base URL
const KURU_API_URL = 'https://api.kuru.io'

// Cache for market mappings (token -> market address)
let marketCache: Map<string, any> | null = null
let marketCacheTimestamp = 0
const MARKET_CACHE_TTL = 5 * 60 * 1000 // 5 minutes

// Kuru lists over 90,000 markets, 100 per page by default, and many copies reuse the MON and USDC tickers with zero precision and
// an empty book. A ticker lookup cannot find the real market, so a pair the app trades is pinned to Kuru's own market for it
// (strict tokens, with an AMM vault).
const PINNED_MARKETS: Record<string, string> = {
  'MON/USDC': '0x065c9d28e428a0db40191a54d33d5b7c71a9c394',
}
const pinnedCache = new Map<string, { at: number; market: any }>()

async function getPinnedMarket(address: string): Promise<any> {
  const hit = pinnedCache.get(address)
  if (hit && Date.now() - hit.at < MARKET_CACHE_TTL) return hit.market

  try {
    const response = await fetch(`${KURU_API_URL}/api/v2/markets/${address}`, {
      headers: { 'Accept': 'application/json' },
      signal: AbortSignal.timeout(10000)
    })

    if (!response.ok) {
      throw new Error(`Failed to fetch market ${address}: ${response.status}`)
    }

    const result = await response.json()

    if (!result.success || !result.data?.data) {
      throw new Error('Invalid market response')
    }

    pinnedCache.set(address, { at: Date.now(), market: result.data.data })
    return result.data.data

  } catch (error) {
    if (hit) return hit.market
    throw error
  }
}

/**
 * Fetch all Kuru markets and build a mapping
 */
async function getKuruMarkets(): Promise<Map<string, any>> {
  const now = Date.now()

  // Return cached if still valid
  if (marketCache && (now - marketCacheTimestamp) < MARKET_CACHE_TTL) {
    return marketCache
  }

  try {
    const response = await fetch(`${KURU_API_URL}/api/v1/markets`, {
      headers: { 'Accept': 'application/json' },
      signal: AbortSignal.timeout(10000)
    })

    if (!response.ok) {
      throw new Error(`Failed to fetch markets: ${response.status}`)
    }

    const result = await response.json()

    if (!result.success || !result.data?.data) {
      throw new Error('Invalid markets response')
    }

    // Build mapping: symbol -> market data
    const mapping = new Map<string, any>()

    for (const market of result.data.data) {
      const baseSymbol = market.basetoken?.ticker?.toUpperCase()
      const quoteSymbol = market.quotetoken?.ticker?.toUpperCase()

      if (baseSymbol && quoteSymbol) {
        // Store by base symbol (e.g., "CHOG" -> market with CHOG/MON)
        // Prefer MON or USDC quote pairs
        const key = baseSymbol
        const existing = mapping.get(key)

        // Prioritize: MON > USDC > AUSD > others
        const quotePriority = (quote: string) => {
          if (quote === 'MON') return 3
          if (quote === 'USDC') return 2
          if (quote === 'AUSD') return 1
          return 0
        }

        if (!existing || quotePriority(quoteSymbol) > quotePriority(existing.quotetoken?.ticker)) {
          mapping.set(key, market)
        }

        // Also store by pair (e.g., "CHOG/MON")
        mapping.set(`${baseSymbol}/${quoteSymbol}`, market)
      }
    }

    // Cache the mapping
    marketCache = mapping
    marketCacheTimestamp = now

    console.log(`[Orderbook API] Cached ${mapping.size} Kuru markets`)
    return mapping

  } catch (error) {
    console.error('[Orderbook API] Failed to fetch Kuru markets:', error)
    return marketCache || new Map()
  }
}

/**
 * Fetch L2 orderbook from Kuru
 */
async function fetchKuruOrderbook(marketAddress: string) {
  try {
    const url = `${KURU_API_URL}/api/v2/orders/market/${marketAddress}/l2book`

    const response = await fetch(url, {
      headers: { 'Accept': 'application/json' },
      signal: AbortSignal.timeout(5000)
    })

    if (!response.ok) {
      console.error(`[Orderbook API] Kuru API error: ${response.status}`)
      return null
    }

    const result = await response.json()

    if (!result.success || !result.data) {
      return null
    }

    return result.data

  } catch (error) {
    console.error('[Orderbook API] Failed to fetch orderbook:', error)
    return null
  }
}

/**
 * Transform Kuru orderbook to our format
 */
function transformOrderbook(
  kuruData: { asks: number[][], bids: number[][] },
  market: any
) {
  const baseDecimals = parseInt(market.basetoken?.decimal || '18')
  const quoteDecimals = parseInt(market.quotetoken?.decimal || '6')
  const pricePrecision = parseInt(market.priceprecision || '1000000')
  const sizePrecision = parseInt(market.sizeprecision || '1000000000000')

  // Transform asks: [[price, size], ...] -> [{price, volume}, ...]
  // No limit - show all available levels for full orderbook depth
  const asks = (kuruData.asks || [])
    .map(([rawPrice, rawSize]) => {
      // Price is in quote token terms, scaled by pricePrecision
      const price = rawPrice / pricePrecision
      // Size is in base token terms, scaled by sizePrecision
      const volume = rawSize / sizePrecision
      return { price, volume }
    })
    .filter(item => item.volume > 0)
    .sort((a, b) => a.price - b.price) // Ascending for asks

  // Transform bids: [[price, size], ...] -> [{price, volume}, ...]
  const bids = (kuruData.bids || [])
    .map(([rawPrice, rawSize]) => {
      const price = rawPrice / pricePrecision
      const volume = rawSize / sizePrecision
      return { price, volume }
    })
    .filter(item => item.volume > 0)
    .sort((a, b) => b.price - a.price) // Descending for bids

  return { buy: bids, sell: asks }
}

export async function GET(req: NextRequest) {
  try {
    const symbol = req.nextUrl.searchParams.get('symbol')?.toUpperCase() || 'MON'
    const pair = req.nextUrl.searchParams.get('pair')?.toUpperCase() // Optional: "CHOG/MON"

    // Check cache first
    const cacheKey = `orderbook:${pair || symbol}`
    const cached = getCached(cacheKey)

    if (cached) {
      return NextResponse.json(cached, {
        headers: {
          'X-Cache-Status': 'HIT',
          'X-Data-Source': 'kuru',
          'Cache-Control': 'public, s-maxage=2, stale-while-revalidate=5'
        }
      })
    }

    // Find market for this symbol
    const lookupKey = pair || symbol
    const pinned = PINNED_MARKETS[lookupKey]
    const market = pinned ? await getPinnedMarket(pinned) : (await getKuruMarkets()).get(lookupKey)

    if (!market) {
      // Return empty orderbook if no market found
      console.log(`[Orderbook API] No Kuru market found for ${lookupKey}`)
      return NextResponse.json({
        success: true,
        symbol,
        pair: pair || `${symbol}/MON`,
        orderBook: { buy: [], sell: [] },
        spread: 0,
        midPrice: 0,
        source: 'none',
        message: `No Kuru market found for ${lookupKey}`
      }, {
        headers: {
          'X-Cache-Status': 'MISS',
          'X-Data-Source': 'none'
        }
      })
    }

    // Fetch orderbook from Kuru
    const kuruOrderbook = await fetchKuruOrderbook(market.market)

    if (!kuruOrderbook || (!kuruOrderbook.asks?.length && !kuruOrderbook.bids?.length)) {
      // Return market data without orderbook
      return NextResponse.json({
        success: true,
        symbol,
        pair: `${market.basetoken?.ticker}/${market.quotetoken?.ticker}`,
        orderBook: { buy: [], sell: [] },
        spread: 0,
        midPrice: market.lastPrice || 0,
        source: 'kuru',
        marketAddress: market.market,
        message: 'Orderbook is empty'
      })
    }

    // Transform orderbook
    const orderBook = transformOrderbook(kuruOrderbook, market)

    // Calculate spread and mid price
    const bestBid = orderBook.buy[0]?.price || 0
    const bestAsk = orderBook.sell[0]?.price || 0
    const spread = bestAsk > 0 && bestBid > 0 ? ((bestAsk - bestBid) / bestAsk) * 100 : 0
    const midPrice = bestAsk > 0 && bestBid > 0 ? (bestAsk + bestBid) / 2 : (market.lastPrice || 0)

    const responseData = {
      success: true,
      symbol,
      pair: `${market.basetoken?.ticker}/${market.quotetoken?.ticker}`,
      orderBook,
      spread: parseFloat(spread.toFixed(4)),
      midPrice,
      bestBid,
      bestAsk,
      source: 'kuru',
      marketAddress: market.market,
      lastPrice: market.lastPrice,
      volume24h: market.volume24h,
      priceChange24h: market.priceChange24h,
      syncBlock: kuruOrderbook.syncBlock,
      // Market params for limit orders - from Kuru API, no RPC needed
      marketParams: {
        pricePrecision: parseInt(market.priceprecision || '1000000'),
        sizePrecision: parseInt(market.sizeprecision || '1000000000000'),
        baseAssetAddress: market.basetoken?.address || '',
        baseAssetDecimals: parseInt(market.basetoken?.decimal || '18'),
        quoteAssetAddress: market.quotetoken?.address || '',
        quoteAssetDecimals: parseInt(market.quotetoken?.decimal || '6'),
        tickSize: parseInt(market.ticksize || '1'),
        minSize: parseInt(market.minsize || '1'),
        maxSize: parseInt(market.maxsize || '1000000000000000000'),
      }
    }

    // Cache for 2 seconds
    setCached(cacheKey, responseData, 2)

    return NextResponse.json(responseData, {
      headers: {
        'X-Cache-Status': 'MISS',
        'X-Data-Source': 'kuru',
        'X-Market-Address': market.market,
        'Cache-Control': 'public, s-maxage=2, stale-while-revalidate=5'
      }
    })

  } catch (error) {
    console.error('[Orderbook API] Error:', error)

    return NextResponse.json({
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
      orderBook: { buy: [], sell: [] }
    }, {
      status: 500
    })
  }
}
