import { NextResponse } from "next/server"
import { createPublicClient, http, formatUnits, Address } from "viem"
import {
  LENDING_CONTRACTS,
  LENDING_RESERVES,
  POOL_ABI,
  PRICE_ORACLE_ABI,
  ERC20_ABI,
  calculateSupplyAPY,
  calculateBorrowAPY,
  basisPointsToPercent,
  LendingReserve,
} from "@/config/lending"
import { getCached, setCached } from "@/lib/cache"
import { CACHE_KEYS, CACHE_TTL } from "@/lib/cache-keys"
import { networks } from "@/config/network"

// Disable Next.js default static caching for this route
export const dynamic = "force-dynamic"
export const revalidate = 0

export interface LendingMarketData {
  name: string
  symbol: string
  logo: string
  address: string
  decimals: number
  liquidationLTV: string
  ltv: string
  totalBorrow: string
  totalBorrowRaw: string
  totalSupply: string
  totalSupplyRaw: string
  borrowAPY: string
  supplyAPY: string
  utilization: string
  available: string
  availableRaw: string
  collateralFactor: string
  priceUSD: string
  aTokenAddress: string
  variableDebtTokenAddress: string
  stableDebtTokenAddress?: string
  borrowingEnabled: boolean
  stableBorrowingEnabled: boolean
  usageAsCollateralEnabled: boolean
}

// ReserveData structure from Pool contract
interface ReserveData {
  configuration: { data: bigint }
  liquidityIndex: bigint
  currentLiquidityRate: bigint
  variableBorrowIndex: bigint
  currentVariableBorrowRate: bigint
  currentStableBorrowRate: bigint
  lastUpdateTimestamp: number
  id: number
  aTokenAddress: Address
  stableDebtTokenAddress: Address
  variableDebtTokenAddress: Address
  interestRateStrategyAddress: Address
  accruedToTreasury: bigint
  unbacked: bigint
  isolationModeTotalDebt: bigint
}

// Create Monad mainnet client
function createMonadClient() {
  return createPublicClient({
    chain: networks["monad-mainnet"].viemChain,
    transport: http("https://rpc.monad.xyz"),
  })
}

// Fetch on-chain lending data
async function fetchLendingData(): Promise<LendingMarketData[]> {
  const client = createMonadClient()
  const marketData: LendingMarketData[] = []

  try {
    // Prepare multicall contracts for all reserves
    const reserveDataCalls = LENDING_RESERVES.map((reserve) => ({
      address: LENDING_CONTRACTS.Pool,
      abi: POOL_ABI,
      functionName: "getReserveData" as const,
      args: [reserve.address],
    }))

    // Get prices for all assets
    const priceCall = {
      address: LENDING_CONTRACTS.PriceOracle,
      abi: PRICE_ORACLE_ABI,
      functionName: "getAssetsPrices" as const,
      args: [LENDING_RESERVES.map((r) => r.address)],
    }

    // Get aToken total supply (total supplied) for each reserve
    const aTokenSupplyCalls = LENDING_RESERVES.map((reserve) => ({
      address: reserve.aTokenAddress,
      abi: ERC20_ABI,
      functionName: "totalSupply" as const,
    }))

    // Get variable debt token total supply (total borrowed) for each reserve
    const debtTokenSupplyCalls = LENDING_RESERVES.map((reserve) => ({
      address: reserve.variableDebtTokenAddress,
      abi: ERC20_ABI,
      functionName: "totalSupply" as const,
    }))

    // Execute all calls in parallel using multicall
    const [reserveDataResults, pricesResult, aTokenSupplyResults, debtSupplyResults] =
      await Promise.all([
        client.multicall({ contracts: reserveDataCalls, allowFailure: true }),
        client.readContract({
          address: LENDING_CONTRACTS.PriceOracle,
          abi: PRICE_ORACLE_ABI,
          functionName: "getAssetsPrices",
          args: [LENDING_RESERVES.map((r) => r.address)],
        }),
        client.multicall({ contracts: aTokenSupplyCalls, allowFailure: true }),
        client.multicall({ contracts: debtTokenSupplyCalls, allowFailure: true }),
      ])

    const prices = pricesResult as bigint[]

    // Process each reserve
    for (let i = 0; i < LENDING_RESERVES.length; i++) {
      const reserve = LENDING_RESERVES[i]
      const reserveDataResult = reserveDataResults[i]
      const aTokenSupplyResult = aTokenSupplyResults[i]
      const debtSupplyResult = debtSupplyResults[i]
      const priceRaw = prices[i] || reserve.oraclePrice || BigInt(0)

      // Handle failed calls
      if (
        reserveDataResult.status === "failure" ||
        aTokenSupplyResult.status === "failure" ||
        debtSupplyResult.status === "failure"
      ) {
        console.error(`[Lending API] Failed to fetch data for ${reserve.symbol}`)
        continue
      }

      const reserveData = reserveDataResult.result as ReserveData
      const totalSupplyRaw = aTokenSupplyResult.result as bigint
      const totalBorrowRaw = debtSupplyResult.result as bigint

      // Calculate APYs from on-chain rates (in RAY = 10^27)
      const supplyAPY = calculateSupplyAPY(reserveData.currentLiquidityRate)
      const borrowAPY = calculateBorrowAPY(reserveData.currentVariableBorrowRate)

      // Calculate utilization
      const utilization =
        totalSupplyRaw > 0n
          ? Number((totalBorrowRaw * BigInt(10000)) / totalSupplyRaw) / 100
          : 0

      // Available liquidity
      const availableRaw = totalSupplyRaw - totalBorrowRaw

      // Price in USD (oracle returns 8 decimals)
      const priceUSD = Number(priceRaw) / 1e8

      // Format amounts
      const totalSupplyFormatted = formatUnits(totalSupplyRaw, reserve.decimals)
      const totalBorrowFormatted = formatUnits(totalBorrowRaw, reserve.decimals)
      const availableFormatted = formatUnits(availableRaw, reserve.decimals)

      // Calculate USD values
      const totalSupplyUSD = parseFloat(totalSupplyFormatted) * priceUSD
      const totalBorrowUSD = parseFloat(totalBorrowFormatted) * priceUSD
      const availableUSD = parseFloat(availableFormatted) * priceUSD

      // Format display strings
      const formatUSD = (value: number): string => {
        if (value >= 1_000_000) return `$${(value / 1_000_000).toFixed(2)}M`
        if (value >= 1_000) return `$${(value / 1_000).toFixed(2)}K`
        return `$${value.toFixed(2)}`
      }

      marketData.push({
        name: reserve.name,
        symbol: reserve.symbol,
        logo: reserve.logoUrl || "https://s2.coinmarketcap.com/static/img/coins/64x64/30495.png",
        address: reserve.address,
        decimals: reserve.decimals,
        liquidationLTV: basisPointsToPercent(reserve.liquidationThreshold),
        ltv: basisPointsToPercent(reserve.ltv),
        totalBorrow: formatUSD(totalBorrowUSD),
        totalBorrowRaw: totalBorrowRaw.toString(),
        totalSupply: formatUSD(totalSupplyUSD),
        totalSupplyRaw: totalSupplyRaw.toString(),
        borrowAPY: borrowAPY.toFixed(2) + "%",
        supplyAPY: supplyAPY.toFixed(2) + "%",
        utilization: utilization.toFixed(1) + "%",
        available: formatUSD(availableUSD),
        availableRaw: availableRaw.toString(),
        collateralFactor: basisPointsToPercent(reserve.ltv),
        priceUSD: priceUSD.toFixed(8),
        aTokenAddress: reserve.aTokenAddress,
        variableDebtTokenAddress: reserve.variableDebtTokenAddress,
        stableDebtTokenAddress: reserve.stableDebtTokenAddress,
        borrowingEnabled: reserve.borrowingEnabled,
        stableBorrowingEnabled: reserve.stableBorrowingEnabled,
        usageAsCollateralEnabled: reserve.usageAsCollateralEnabled,
      })
    }

    return marketData
  } catch (error) {
    console.error("[Lending API] Error fetching on-chain data:", error)
    // Return empty array on error - let the fallback handle it
    return []
  }
}

// Fallback mock data if on-chain fetch fails
function generateFallbackData(): LendingMarketData[] {
  return LENDING_RESERVES.map((reserve) => ({
    name: reserve.name,
    symbol: reserve.symbol,
    logo: reserve.logoUrl || "https://s2.coinmarketcap.com/static/img/coins/64x64/30495.png",
    address: reserve.address,
    decimals: reserve.decimals,
    liquidationLTV: basisPointsToPercent(reserve.liquidationThreshold),
    ltv: basisPointsToPercent(reserve.ltv),
    totalBorrow: "$0.00",
    totalBorrowRaw: "0",
    totalSupply: "$0.00",
    totalSupplyRaw: "0",
    borrowAPY: "0.00%",
    supplyAPY: "0.00%",
    utilization: "0.0%",
    available: "$0.00",
    availableRaw: "0",
    collateralFactor: basisPointsToPercent(reserve.ltv),
    priceUSD: (Number(reserve.oraclePrice || 0n) / 1e8).toFixed(4),
    aTokenAddress: reserve.aTokenAddress,
    variableDebtTokenAddress: reserve.variableDebtTokenAddress,
    stableDebtTokenAddress: reserve.stableDebtTokenAddress,
    borrowingEnabled: reserve.borrowingEnabled,
    stableBorrowingEnabled: reserve.stableBorrowingEnabled,
    usageAsCollateralEnabled: reserve.usageAsCollateralEnabled,
  }))
}

// Stale cache key with longer TTL - used as fallback when RPC fails
const STALE_CACHE_KEY = "lending:all:stale"
const STALE_TTL_MS = 5 * 60 * 1000

/**
 * What the route remembers. `source` is where the data came from and `at` is when it was read from the chain (ms).
 * A cache hit sends the ORIGINAL source again, so a client can tell chain data from the zero fallback.
 * Header `X-Data-Source`: "on-chain" | "stale-cache" (RPC failed, last good chain read, see `X-Data-Updated-At`) |
 * "stale-cache-error" (same, after an exception) | "fallback" (invented zeros: never show as real). `X-Data-Updated-At` is ms.
 */
type LendingSource = "on-chain" | "stale-cache" | "stale-cache-error" | "fallback"
type LendingEntry = { data: LendingMarketData[]; source: LendingSource; at: number }
type StaleEntry = { data: LendingMarketData[]; at: number }

const CDN = "public, s-maxage=30, stale-while-revalidate=60"

function respond(entry: LendingEntry, cacheStatus: "HIT" | "MISS" | "STALE") {
  return NextResponse.json(entry.data, {
    headers: {
      "X-Cache-Status": cacheStatus,
      "X-Data-Source": entry.source,
      "X-Data-Updated-At": String(entry.at),
      // Zeros that were invented must not sit in a shared cache.
      "Cache-Control": entry.source === "fallback" ? "no-store" : CDN,
    },
  })
}

export async function GET() {
  try {
    // Check cache first
    const cacheKey = CACHE_KEYS.lendingMarket()
    const cached = getCached<LendingEntry>(cacheKey)
    if (cached) return respond(cached, "HIT")

    // Fetch real on-chain data
    console.log("[Lending API] Fetching on-chain data...")
    const lendingData = await fetchLendingData()
    let entry: LendingEntry

    if (lendingData.length === 0) {
      // RPC failed - try returning stale cached data first
      const stale = getCached<StaleEntry>(STALE_CACHE_KEY)
      if (stale && stale.data.length > 0) {
        console.log("[Lending API] RPC failed, returning stale cache")
        entry = { data: stale.data, source: "stale-cache", at: stale.at }
        setCached(cacheKey, entry, CACHE_TTL.lendingMarket, { fixedExpiry: true })
        return respond(entry, "STALE")
      }

      // No stale cache - use fallback as last resort. It keeps its source when cached, so a hit still says "fallback".
      console.log("[Lending API] No stale cache, using fallback data")
      entry = { data: generateFallbackData(), source: "fallback", at: Date.now() }
    } else {
      entry = { data: lendingData, source: "on-chain", at: Date.now() }
      // Success - save to stale cache with 5 min hard expiry (reads must not extend it)
      setCached<StaleEntry>(STALE_CACHE_KEY, { data: lendingData, at: entry.at }, STALE_TTL_MS, { fixedExpiry: true })
    }

    // Cache the response
    setCached(cacheKey, entry, CACHE_TTL.lendingMarket, { fixedExpiry: true })
    return respond(entry, "MISS")
  } catch (error) {
    console.error("[Lending API] Error:", error)

    // On total failure, try stale cache before returning error
    const stale = getCached<StaleEntry>(STALE_CACHE_KEY)
    if (stale && stale.data.length > 0) {
      return respond({ data: stale.data, source: "stale-cache-error", at: stale.at }, "STALE")
    }

    return NextResponse.json({ error: "Failed to fetch lending data" }, { status: 500 })
  }
}
