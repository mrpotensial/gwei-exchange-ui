/**
 * Live lend adapter, the read methods. Contract: ../contracts/lend.ts. Sources: design-v2/build/ctx/SERVICE-CATALOGUE.md, section "lend".
 * The write methods live in ./lend.writes.ts and are spread in at the end.
 *
 * Sources:
 * - Markets: `GET /api/lending` (viem multicall on rpc.monad.xyz, 30 s cache). Header `X-Data-Source` says what the body is: `on-chain`,
 *   `stale-cache` / `stale-cache-error` (last good read, age in `X-Data-Updated-At`), or `fallback` (invented zeros, even on a cache hit).
 *   Only the first three are used; `updatedAt` is the time of the chain read. Anything else is `unavailable`.
 *   Bonus and reserve factor come from `LENDING_RESERVES` (the route lacks them).
 * - Rate history: `GET /api/lending/rates?symbol=&period=1d|1w|all`. Interest model: `GET /api/lending/interest-model?symbol=`.
 *   Both are same-origin proxies (src/app/api/lending/rates and interest-model). A 404 means an unknown symbol and gives `[]` for the
 *   history. The interest model then falls back to the deployed rate strategy parameters in `INTEREST_RATE_MODEL` (config), which is the real curve.
 * - Position and wallet balances: one multicall on chain 143 (`ctx.rpcFor("mainnet")`): `getUserAccountData`, `getUserConfiguration`,
 *   the live oracle `getAssetsPrices`, `getReserveData` per reserve, aToken and variable debt `balanceOf`.
 *
 * Nothing here runs at creation time. Every method reads the network at call time.
 */
import { erc20Abi, maxUint256, type Abi, type ContractFunctionParameters } from "viem"
import { z } from "zod"

import {
  LENDING_CONTRACTS,
  LENDING_RESERVES,
  POOL_ABI,
  PRICE_ORACLE_ABI,
  RESERVE_FACTOR_PERCENT,
  getLendingReserve,
  getLendingReserveByAddress,
} from "../../lib/constants"
import { INTEREST_RATE_MODEL } from "@/config/lending"
import {
  interestModelSchema,
  lendMarketListSchema,
  lendMarketSchema,
  lendPositionSchema,
  ratePointSchema,
  walletBalancesSchema,
  type AdapterContext,
  type CollateralState,
  type InterestModel,
  type LendMarket,
  type LendMarketList,
  type LendPosition,
  type LendService,
  type LendWalletBalances,
  type RatePoint,
  type RateRange,
  type ReserveBalance,
} from "../contracts"
import { decToUnits, floorFixed, sumDec, unitsToDec, usdOf } from "../decimal-math"
import { ServiceError, isAddress, isServiceError, parseResponse, type Address } from "../types"
import { httpError, httpGet } from "./_http"
import { createLendWrites } from "./lend.writes"

// ---------------------------------------------------------------------------------------------------------------
// Route schemas
// ---------------------------------------------------------------------------------------------------------------
const percentString = z
  .string()
  .transform((s) => Number(s.replace("%", "").trim()))
  .refine((n) => Number.isFinite(n), "Expected a percent string")

const rawUnits = z.string().regex(/^\d+$/, "Expected an integer string")

/** `GET /api/lending` item (src/app/api/lending/route.ts). Only the fields this adapter uses. */
const lendingRouteItemSchema = z.object({
  name: z.string(),
  symbol: z.string(),
  logo: z.string().nullish(),
  address: z.string(),
  decimals: z.number().int(),
  totalSupplyRaw: rawUnits,
  totalBorrowRaw: rawUnits,
  supplyAPY: percentString,
  borrowAPY: percentString,
  priceUSD: z.string().regex(/^\d+(\.\d+)?$/, "Expected a price string"),
  aTokenAddress: z.string(),
  variableDebtTokenAddress: z.string(),
  borrowingEnabled: z.boolean(),
  usageAsCollateralEnabled: z.boolean(),
})
const lendingRouteSchema = z.array(lendingRouteItemSchema)

const intervalNumber = z.coerce.number().refine((n) => Number.isFinite(n), "Expected a number")

/** Rate history. The proxy forwards the backend body `{ success, data: { chartData: [...] } }`. A bare list is accepted too. */
const rateRowSchema = z.object({
  timestamp: intervalNumber,
  supplyAPY: intervalNumber,
  borrowAPY: intervalNumber,
  utilization: intervalNumber,
})
const rateHistoryBodySchema = z.union([
  z.object({ success: z.literal(true).optional(), data: z.object({ chartData: z.array(rateRowSchema) }) }).transform((b) => b.data.chartData),
  z.object({ success: z.literal(true).optional(), data: z.array(rateRowSchema) }).transform((b) => b.data),
  z.array(rateRowSchema),
])

/** Interest model. The proxy forwards `{ success, data: { utilizationPoints, supplyRates, borrowRates, currentUtilization, optimalUtilization } }`. */
const interestModelBodySchema = z.object({
  success: z.literal(true).optional(),
  data: z.object({
    utilizationPoints: z.array(intervalNumber),
    supplyRates: z.array(intervalNumber),
    borrowRates: z.array(intervalNumber),
    currentUtilization: intervalNumber.optional(),
    optimalUtilization: intervalNumber.optional(),
  }),
})

// ---------------------------------------------------------------------------------------------------------------
// Chain reads
// ---------------------------------------------------------------------------------------------------------------
const POOL_READ_ABI = POOL_ABI as unknown as Abi

const RAY = BigInt("1000000000000000000000000000")
const ONE = BigInt(1)
const ZERO = BigInt(0)
/** The oracle and the pool totals use 8 decimals. */
const BASE_DECIMALS = 8
const HEALTH_FACTOR_DECIMALS = 18
/** The pool returns max uint256 for "no debt". Anything above this is treated the same way. */
const NO_DEBT_HF = BigInt("1000000000000000000000000000")

/** The backend curve carries float noise (2.8800000000000003). Six decimals of a percent is far below anything shown. */
function round6(value: number): number {
  return Math.round(value * 1e6) / 1e6
}

function rayToPercent(rate: bigint): number {
  return (Number(rate) / Number(RAY)) * 100
}

function failure(source: string, error: unknown): ServiceError {
  if (isServiceError(error)) return error
  const message = error instanceof Error ? error.message : String(error)
  const code = /timeout|timed out/i.test(message) ? "timeout" : /fetch|network|failed to fetch/i.test(message) ? "network" : "unavailable"
  return new ServiceError(code, `${source} failed: ${message}`, { cause: error })
}

type McResult = { status: "success"; result: unknown } | { status: "failure"; error: Error }

function ok(result: McResult | undefined): unknown {
  if (!result || result.status !== "success") throw new ServiceError("unavailable", "A chain read failed.", { retryable: true })
  return result.result
}

function okOrNull(result: McResult | undefined): unknown | null {
  return result && result.status === "success" ? result.result : null
}

// ---------------------------------------------------------------------------------------------------------------
// Markets
// ---------------------------------------------------------------------------------------------------------------
function mapMarket(item: z.infer<typeof lendingRouteItemSchema>): LendMarket | null {
  const config = getLendingReserve(item.symbol)
  if (!config || !isAddress(item.address)) return null
  const supply = BigInt(item.totalSupplyRaw)
  const borrow = BigInt(item.totalBorrowRaw)
  const available = supply > borrow ? supply - borrow : ZERO
  const utilization = supply > ZERO ? Number((borrow * BigInt(10_000)) / supply) / 100 : 0
  return parseResponse(lendMarketSchema, {
    symbol: item.symbol,
    name: item.name,
    address: item.address,
    decimals: item.decimals,
    logoUrl: item.logo ?? config.logoUrl ?? null,
    supplyApy: item.supplyAPY,
    borrowApy: item.borrowAPY,
    totalSupplied: usdOf(supply, item.decimals, item.priceUSD),
    totalBorrowed: usdOf(borrow, item.decimals, item.priceUSD),
    utilization,
    availableLiquidity: unitsToDec(available, item.decimals),
    priceUsd: item.priceUSD,
    ltv: config.ltv / 100,
    liquidationThreshold: config.liquidationThreshold / 100,
    // Config stores 10500 for a 5% bonus. The contract wants the part above 100%.
    liquidationBonus: config.liquidationBonus / 100 - 100,
    reserveFactor: config.reserveFactor / 100,
    borrowingEnabled: item.borrowingEnabled,
    usageAsCollateralEnabled: item.usageAsCollateralEnabled,
    borrowRateType: "variable",
    aTokenAddress: item.aTokenAddress,
    variableDebtTokenAddress: item.variableDebtTokenAddress,
  }, "GET /api/lending")
}

async function fetchMarkets(): Promise<LendMarketList> {
  const res = await httpGet("/api/lending")
  if (!res.ok) throw httpError("GET /api/lending", res)
  // Only chain data is real. "on-chain" is a fresh read (a cache hit repeats it). "stale-cache" and "stale-cache-error" are the last good chain
  // read after an RPC failure: they show with their real age. "fallback" is invented zeros. An unknown or missing source is not trusted.
  const source = res.headers.get("x-data-source")
  if (source !== "on-chain" && source !== "stale-cache" && source !== "stale-cache-error") {
    throw new ServiceError("unavailable", `GET /api/lending served ${source ?? "an unlabelled answer"}, not chain data.`, { retryable: true })
  }
  const readAt = Number(res.headers.get("x-data-updated-at"))
  const updatedAt = Number.isFinite(readAt) && readAt > 0 && readAt <= Date.now() ? readAt : Date.now()
  const items = parseResponse(lendingRouteSchema, res.body, "GET /api/lending")
  const markets = items.map(mapMarket).filter((m): m is LendMarket => m !== null)
  if (markets.length === 0) throw new ServiceError("unavailable", "GET /api/lending returned no reserves.", { retryable: true })
  return parseResponse(lendMarketListSchema, { markets, updatedAt, isExampleRates: false }, "lend.listMarkets")
}

// ---------------------------------------------------------------------------------------------------------------
// Interest model from the deployed strategy (fallback when the proxy route is missing)
// ---------------------------------------------------------------------------------------------------------------
function modelFromStrategy(symbol: string, currentUtilization: number, reserveFactorPercent: number): InterestModel {
  const { optimalUtilization, baseVariableRate, variableSlope1, variableSlope2 } = INTEREST_RATE_MODEL
  const points: InterestModel["points"] = []
  for (let u = 0; u <= 100; u += 5) {
    const borrow =
      u <= optimalUtilization
        ? baseVariableRate + (variableSlope1 * u) / optimalUtilization
        : baseVariableRate + variableSlope1 + (variableSlope2 * (u - optimalUtilization)) / (100 - optimalUtilization)
    const supply = borrow * (u / 100) * (1 - reserveFactorPercent / 100)
    points.push({ utilization: u, supplyApy: Math.round(supply * 1e5) / 1e5, borrowApy: Math.round(borrow * 1e5) / 1e5 })
  }
  return { symbol, points, optimalUtilization, currentUtilization }
}

// ---------------------------------------------------------------------------------------------------------------
// Adapter
// ---------------------------------------------------------------------------------------------------------------
const PERIOD: Record<RateRange, string> = { "1d": "1d", "1w": "1w", all: "all" }
const RANGE_MS: Record<RateRange, number> = { "1d": 86_400_000, "1w": 7 * 86_400_000, all: Number.POSITIVE_INFINITY }
/** Calls for the same list inside this window share one request (the list page and the detail page both ask). */
const LIST_SHARE_MS = 2_000

export function createLiveLendService(ctx: AdapterContext): LendService {
  let shared: { at: number; promise: Promise<LendMarketList> } | null = null

  function markets(): Promise<LendMarketList> {
    const now = Date.now()
    if (shared && now - shared.at < LIST_SHARE_MS) return shared.promise
    const promise = fetchMarkets().catch((error: unknown) => {
      if (shared?.promise === promise) shared = null
      throw failure("lend.listMarkets", error)
    })
    shared = { at: now, promise }
    return promise
  }

  async function getMarket(symbolOrAddress: string): Promise<LendMarket | null> {
    const needle = symbolOrAddress.trim().toLowerCase()
    if (!needle) return null
    // A symbol or address that is not a configured reserve does not exist: no need to hit the route.
    const known =
      LENDING_RESERVES.some((r) => r.symbol.toLowerCase() === needle) || (isAddress(symbolOrAddress) && !!getLendingReserveByAddress(symbolOrAddress as Address))
    if (!known) return null
    const list = await markets()
    return list.markets.find((m) => m.symbol.toLowerCase() === needle || m.address.toLowerCase() === needle) ?? null
  }

  async function getRateHistory(symbol: string, range: RateRange): Promise<RatePoint[]> {
    const res = await httpGet(`/api/lending/rates?symbol=${encodeURIComponent(symbol)}&period=${PERIOD[range]}`)
    // The route is a request for the api agent. Until it exists a 404 means "no history source": the chart draws its flat line.
    if (res.status === 404) return []
    if (!res.ok) throw httpError("GET /api/lending/rates", res)
    const rows = parseResponse(rateHistoryBodySchema, res.body, "GET /api/lending/rates")
    const cutoff = Number.isFinite(RANGE_MS[range]) ? Date.now() - RANGE_MS[range] : Number.NEGATIVE_INFINITY
    const points = rows
      // Seconds from the backend, milliseconds in the contract.
      .map((r) => ({ time: r.timestamp < 1e12 ? r.timestamp * 1000 : r.timestamp, supplyApy: r.supplyAPY, borrowApy: r.borrowAPY, utilization: r.utilization }))
      .filter((p) => p.time >= cutoff)
      .sort((a, b) => a.time - b.time)
    return points.map((p) => parseResponse(ratePointSchema, p, "lend.getRateHistory"))
  }

  async function getInterestModel(symbol: string): Promise<InterestModel> {
    const config = getLendingReserve(symbol)
    if (!config) throw new ServiceError("not_found", `Unknown reserve ${symbol}.`)
    // The current utilization is the one number the chain gives us. Read it from the markets list.
    let current: number | null = null
    try {
      const market = await getMarket(symbol)
      current = market ? market.utilization : null
    } catch {
      current = null
    }
    const res = await httpGet(`/api/lending/interest-model?symbol=${encodeURIComponent(config.symbol)}`).catch(() => null)
    if (res && res.ok) {
      const body = parseResponse(interestModelBodySchema, res.body, "GET /api/lending/interest-model").data
      const n = body.utilizationPoints.length
      if (n > 0 && body.supplyRates.length === n && body.borrowRates.length === n) {
        return parseResponse(
          interestModelSchema,
          {
            symbol: config.symbol,
            points: body.utilizationPoints.map((utilization, i) => ({ utilization, supplyApy: round6(body.supplyRates[i]), borrowApy: round6(body.borrowRates[i]) })),
            optimalUtilization: body.optimalUtilization ?? INTEREST_RATE_MODEL.optimalUtilization,
            currentUtilization: current ?? body.currentUtilization ?? 0,
          },
          "lend.getInterestModel",
        )
      }
    }
    // No route (404), or an unusable body: the deployed strategy parameters give the same curve. The current utilization must be real.
    if (current === null) throw new ServiceError("unavailable", "The interest model needs the current utilization and the markets list is down.", { retryable: true })
    return modelFromStrategy(config.symbol, current, config.reserveFactor / 100 || RESERVE_FACTOR_PERCENT)
  }

  async function getPosition(address: Address): Promise<LendPosition> {
    if (!isAddress(address)) throw new ServiceError("unauthenticated", "Log in to see your position.")
    const rpc = ctx.rpcFor("mainnet")
    const reserves = LENDING_RESERVES
    const n = reserves.length
    const calls: ContractFunctionParameters[] = [
      { address: LENDING_CONTRACTS.Pool, abi: POOL_READ_ABI, functionName: "getUserAccountData", args: [address] },
      { address: LENDING_CONTRACTS.Pool, abi: POOL_READ_ABI, functionName: "getUserConfiguration", args: [address] },
      { address: LENDING_CONTRACTS.PriceOracle, abi: PRICE_ORACLE_ABI as unknown as Abi, functionName: "getAssetsPrices", args: [reserves.map((r) => r.address)] },
      ...reserves.map((r): ContractFunctionParameters => ({ address: LENDING_CONTRACTS.Pool, abi: POOL_READ_ABI, functionName: "getReserveData", args: [r.address] })),
      ...reserves.map((r): ContractFunctionParameters => ({ address: r.aTokenAddress, abi: erc20Abi, functionName: "balanceOf", args: [address] })),
      ...reserves.map((r): ContractFunctionParameters => ({ address: r.variableDebtTokenAddress, abi: erc20Abi, functionName: "balanceOf", args: [address] })),
    ]
    let results: McResult[]
    try {
      results = (await rpc.multicall({ contracts: calls, allowFailure: true })) as McResult[]
    } catch (error) {
      throw failure("lend.getPosition", error)
    }

    const account = ok(results[0]) as readonly bigint[]
    const configRaw = okOrNull(results[1]) as { data?: bigint } | readonly bigint[] | bigint | null
    const prices = ok(results[2]) as readonly bigint[]
    if (account.length < 6 || prices.length < n) throw new ServiceError("parse", "Unexpected pool answer.", { retryable: false })
    const [, totalDebtBase, availableBorrowsBase, currentLiquidationThreshold, ltvBps, healthFactor] = account

    const userConfig =
      configRaw === null ? null : typeof configRaw === "bigint" ? configRaw : Array.isArray(configRaw) ? (configRaw as readonly bigint[])[0] ?? null : ((configRaw as { data?: bigint }).data ?? null)

    const rows: ReserveBalance[] = []
    for (let i = 0; i < n; i += 1) {
      const reserve = reserves[i]
      const data = ok(results[3 + i]) as { id: number; currentLiquidityRate: bigint; currentVariableBorrowRate: bigint }
      const aBalance = ok(results[3 + n + i]) as bigint
      const dBalance = ok(results[3 + 2 * n + i]) as bigint
      const price = unitsToDec(prices[i], BASE_DECIMALS)
      const collateral: CollateralState =
        userConfig === null ? "unavailable" : ((userConfig >> BigInt(2 * Number(data.id) + 1)) & ONE) === ONE ? "on" : "off"
      rows.push({
        symbol: reserve.symbol,
        address: reserve.address,
        supplied: unitsToDec(aBalance, reserve.decimals),
        suppliedUsd: usdOf(aBalance, reserve.decimals, price),
        borrowed: unitsToDec(dBalance, reserve.decimals),
        borrowedUsd: usdOf(dBalance, reserve.decimals, price),
        collateral,
        supplyApy: rayToPercent(data.currentLiquidityRate),
        borrowApy: rayToPercent(data.currentVariableBorrowRate),
      })
    }

    const suppliedUsd = sumDec(rows.map((r) => r.suppliedUsd))
    const borrowedUsd = unitsToDec(totalDebtBase, BASE_DECIMALS)
    const hasSupply = decToUnits(suppliedUsd, 18) > ZERO
    const hasDebt = totalDebtBase > ZERO && healthFactor < NO_DEBT_HF && healthFactor !== maxUint256
    const weight = (pick: (r: ReserveBalance) => string, apy: (r: ReserveBalance) => number): number | null => {
      let total = 0
      let sum = 0
      for (const r of rows) {
        const usd = Number(pick(r))
        total += usd
        sum += usd * apy(r)
      }
      return total > 0 ? sum / total : null
    }

    return parseResponse(
      lendPositionSchema,
      {
        address,
        supplied: suppliedUsd,
        borrowed: borrowedUsd,
        canBorrow: unitsToDec(availableBorrowsBase, BASE_DECIMALS),
        // Floor, never round up: 0.99996 must not read as 1.00 in a field that decides liquidation.
        healthFactor: hasDebt ? floorFixed(unitsToDec(healthFactor, HEALTH_FACTOR_DECIMALS), 4) : null,
        earningApy: hasSupply ? weight((r) => r.suppliedUsd, (r) => r.supplyApy) : null,
        payingApy: hasDebt ? weight((r) => r.borrowedUsd, (r) => r.borrowApy) : null,
        liquidationThreshold: Number(currentLiquidationThreshold) / 100,
        ltv: Number(ltvBps) / 100,
        reserves: rows,
        updatedAt: Date.now(),
      },
      "lend.getPosition",
    )
  }

  async function getWalletBalances(address: Address): Promise<LendWalletBalances> {
    if (!isAddress(address)) throw new ServiceError("unauthenticated", "Log in to see your balances.")
    const rpc = ctx.rpcFor("mainnet")
    let results: McResult[]
    try {
      results = (await rpc.multicall({
        contracts: LENDING_RESERVES.map((r): ContractFunctionParameters => ({ address: r.address, abi: erc20Abi, functionName: "balanceOf", args: [address] })),
        allowFailure: true,
      })) as McResult[]
    } catch (error) {
      throw failure("lend.getWalletBalances", error)
    }
    const out: Record<string, string> = {}
    LENDING_RESERVES.forEach((r, i) => {
      const value = okOrNull(results[i])
      // A failed read is left out. The UI treats a missing symbol as unknown, never as zero.
      if (typeof value === "bigint") out[r.symbol] = unitsToDec(value, r.decimals)
    })
    if (Object.keys(out).length === 0) throw new ServiceError("unavailable", "No wallet balance could be read.", { retryable: true })
    return parseResponse(walletBalancesSchema, out, "lend.getWalletBalances")
  }

  const reads: Omit<LendService, keyof ReturnType<typeof createLendWrites>> = {
    listMarkets: markets,
    getMarket: (symbolOrAddress) => getMarket(symbolOrAddress).catch((e: unknown) => Promise.reject(failure("lend.getMarket", e))),
    getRateHistory: (symbol, range) => getRateHistory(symbol, range).catch((e: unknown) => Promise.reject(failure("lend.getRateHistory", e))),
    getInterestModel: (symbol) => getInterestModel(symbol).catch((e: unknown) => Promise.reject(failure("lend.getInterestModel", e))),
    getPosition,
    getWalletBalances,
    async getAllowance({ symbol, amount }) {
      const owner = ctx.getActiveAddress()
      if (!owner) throw new ServiceError("unauthenticated", "Log in to read an allowance.")
      const reserve = LENDING_RESERVES.find((r) => r.symbol.toLowerCase() === symbol.toLowerCase())
      if (!reserve) throw new ServiceError("invalid_input", `${symbol} is not a lending market.`, { retryable: false })
      try {
        const raw = await ctx.rpcFor("mainnet").readContract({
          address: reserve.address,
          abi: erc20Abi,
          functionName: "allowance",
          args: [owner, LENDING_CONTRACTS.Pool],
        })
        return { sufficient: raw >= decToUnits(amount, reserve.decimals) }
      } catch (e) {
        throw failure("lend.getAllowance", e)
      }
    },
  }

  return { ...reads, ...createLendWrites(ctx) }
}
