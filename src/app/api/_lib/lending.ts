/**
 * Lending proxies. The backend serves rate history and the interest model, but it sends CORS headers for three
 * production origins only. These handlers run on the server and give the browser a same-origin source.
 */
import { NextResponse } from "next/server"
import { getCached, setCached } from "@/lib/cache"
import { backendGet, badRequest, proxyError } from "./backend"

// A letter or digit first: "." and ".." would survive encodeURIComponent and new URL() would resolve them to another backend path.
const SYMBOL_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,23}$/

const CDN = "public, s-maxage=60, stale-while-revalidate=120"

/** The ranges the Lend board offers and the backend `period` value for each. The backend treats an unknown period as 1d. */
const PERIOD_MAP: Record<string, string> = {
  "1d": "1d",
  "24h": "1d",
  "1w": "7d",
  "7d": "7d",
  all: "all",
}

type Cached = { body: unknown }

async function cachedGet(
  label: string,
  key: string,
  ttlMs: number,
  load: () => Promise<unknown>,
  failureExtra: Record<string, unknown>
): Promise<NextResponse> {
  const hit = getCached<Cached>(key)
  if (hit) {
    return NextResponse.json(hit.body, { headers: { "Cache-Control": CDN, "X-Cache-Status": "HIT" } })
  }
  try {
    const body = await load()
    setCached<Cached>(key, { body }, ttlMs, { fixedExpiry: true })
    return NextResponse.json(body, {
      headers: { "Cache-Control": CDN, "X-Cache-Status": "MISS", "X-Data-Source": "BACKEND" },
    })
  } catch (error) {
    return proxyError(error, label, failureExtra)
  }
}

/**
 * Rate history of one reserve. Query: `period` (or `range`) = 1d | 1w | all, default 1w. `limit` default 500, max 500.
 * Backend: GET /api/lending/markets/{symbol}/rates. Samples are 5 minutes apart. Response is the backend body:
 * `{ success, data: { symbol, period, dataPoints, chartData: [{ timestamp (s), supplyAPY, borrowAPY, stableBorrowAPY,
 * utilization, totalSupply, totalBorrow, priceUSD }], summary } }`. Backend 404 (not a reserve) returns 404.
 */
export async function lendingRates(symbol: string | null, period: string | null, limitRaw: string | null) {
  if (!symbol || !SYMBOL_RE.test(symbol)) return badRequest("Query symbol is required (a reserve symbol)")

  const periodKey = (period ?? "1w").toLowerCase()
  const backendPeriod = PERIOD_MAP[periodKey]
  if (!backendPeriod) return badRequest("Query period must be 1d, 1w or all")

  const parsedLimit = limitRaw === null ? 500 : Number.parseInt(limitRaw, 10)
  if (!Number.isFinite(parsedLimit) || parsedLimit < 1) return badRequest("Query limit must be a positive integer")
  const limit = Math.min(parsedLimit, 500)

  return cachedGet(
    "api/lending/rates",
    `lending:rates:${symbol}:${backendPeriod}:${limit}`,
    60_000,
    () =>
      backendGet(`/api/lending/markets/${encodeURIComponent(symbol)}/rates`, {
        query: { period: backendPeriod, limit },
        timeoutMs: 10000,
      }),
    { data: { symbol, period: periodKey, dataPoints: 0, chartData: [] } }
  )
}

/**
 * Interest model of one reserve. Query: `symbol` (optional on the backend, so optional here).
 * Backend: GET /api/lending/interest-model. Response is the backend body:
 * `{ success, data: { utilizationPoints[21], supplyRates[], borrowRates[], currentUtilization, currentSupplyRate,
 * currentBorrowRate, optimalUtilization, parameters } }`. Rates are percent.
 */
export async function lendingModel(symbol: string | null) {
  if (symbol !== null && symbol !== "" && !SYMBOL_RE.test(symbol)) return badRequest("Query symbol is not valid")

  return cachedGet(
    "api/lending/model",
    `lending:model:${symbol ?? "default"}`,
    60_000,
    () => backendGet("/api/lending/interest-model", { query: { symbol }, timeoutMs: 10000 }),
    { data: null }
  )
}

/**
 * All reserves with `liquidationBonus`, `reserveFactor` and the raw on-chain rates.
 * Backend: GET /api/lending/markets. Response is the backend body `{ success, data: Reserve[] }`.
 */
export async function lendingMarkets() {
  return cachedGet(
    "api/lending/markets",
    "lending:markets",
    30_000,
    () => backendGet("/api/lending/markets", { timeoutMs: 10000 }),
    { data: [] }
  )
}
