/**
 * Secure Market Data Proxy
 * Hides API key from client, fetches from backend API.
 *
 * Performance notes:
 * - Cache-Control s-maxage=30: Vercel CDN caches per URL for 30s → subsequent requests <50ms
 * - In-process LRU cache: warm serverless instances skip the backend roundtrip entirely
 */
import { NextRequest, NextResponse } from "next/server"
import { getCached, setCached } from "@/lib/cache"
import { CACHE_KEYS, CACHE_TTL } from "@/lib/cache-keys"

// Server-side only — not exposed to client
const BACKEND_API_URL = process.env.BACKEND_API_URL || 'https://api.gwei.exchange'
const BACKEND_API_KEY = process.env.BACKEND_API_KEY || ''

// Standard CDN caching headers — Vercel CDN caches per URL (including query params)
const CDN_CACHE_HEADERS = {
  "Cache-Control": "public, s-maxage=30, stale-while-revalidate=60",
} as const

// Sort keys the backend accepts (`INVALID_SORT_FIELD` lists them). The default is volume, descending.
const SORT_FIELDS = new Set(['volume', 'marketCap', 'swaps', 'price', 'liquidity', 'name', 'priceChange', 'age'])
const SORT_ORDERS = new Set(['asc', 'desc'])

async function fetchBackendMarketData(params?: { limit?: number; offset?: number; sortBy?: string; order?: string }) {
  const url = new URL('/api/price-feed/tokens/market', BACKEND_API_URL)

  if (params?.limit) url.searchParams.set('limit', String(params.limit))
  if (params?.offset) url.searchParams.set('offset', String(params.offset))
  if (params?.sortBy) url.searchParams.set('sortBy', params.sortBy)
  if (params?.order) url.searchParams.set('order', params.order)

  const controller = new AbortController()
  const timeoutId = setTimeout(() => controller.abort(), 25000)

  try {
    const response = await fetch(url.toString(), {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        ...(BACKEND_API_KEY && { 'X-API-Key': BACKEND_API_KEY }),
        'User-Agent': 'gwei-exchange-frontend'
      },
      signal: controller.signal,
    })

    if (!response.ok) {
      throw new Error(`Backend API returned ${response.status}: ${response.statusText}`)
    }

    return await response.json()
  } finally {
    clearTimeout(timeoutId)
  }
}

export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams
    // The backend caps one request at 100 rows. A bad number falls back to the default instead of becoming NaN.
    const rawLimit = parseInt(sp.get('limit') || '100', 10)
    const rawOffset = parseInt(sp.get('offset') || '0', 10)
    const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(rawLimit, 1), 100) : 100
    const offset = Number.isFinite(rawOffset) ? Math.max(rawOffset, 0) : 0

    // Sorting: forwarded to the backend. `volume` and `desc` are the backend defaults.
    const sortBy = sp.get('sortBy') || 'volume'
    const order = (sp.get('order') || 'desc').toLowerCase()
    if (!SORT_FIELDS.has(sortBy) || !SORT_ORDERS.has(order)) {
      return NextResponse.json(
        {
          success: false,
          error: !SORT_FIELDS.has(sortBy)
            ? `Invalid sortBy: ${sortBy}. Must be one of: ${Array.from(SORT_FIELDS).join(', ')}`
            : `Invalid order: ${order}. Must be asc or desc`,
          code: 'INVALID_INPUT',
          data: { tokens: [] },
          pagination: { total: 0, limit: 0, offset: 0 },
        },
        { status: 400 }
      )
    }

    // In-process cache (warm edge worker — skips backend roundtrip)
    const cacheKey = CACHE_KEYS.marketData() + `:${limit}:${offset}:${sortBy}:${order}`
    const cached = getCached(cacheKey)

    if (cached) {
      return NextResponse.json(cached, {
        headers: {
          ...CDN_CACHE_HEADERS,
          "X-Cache-Status": "HIT",
        },
      })
    }

    const data = await fetchBackendMarketData({ limit, offset, sortBy, order })
    setCached(cacheKey, data, CACHE_TTL.marketData)

    return NextResponse.json(data, {
      headers: {
        ...CDN_CACHE_HEADERS,
        "X-Cache-Status": "MISS",
        "X-Data-Source": "BACKEND",
      },
    })
  } catch (error) {
    console.error('Error in market proxy:', error)

    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch market data',
        data: { tokens: [] },
        pagination: { total: 0, limit: 0, offset: 0 }
      },
      {
        status: 500,
        headers: {
          "X-Data-Source": "ERROR",
        }
      }
    )
  }
}
