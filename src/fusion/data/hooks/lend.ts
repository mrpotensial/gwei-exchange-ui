/**
 * Lend hooks. Contract: ../contracts/lend.ts. Lend always runs on chain 143. `isExampleRates` drives the "Example data" chip.
 *
 *   useLendMarkets()            list page, market switcher, pair picker "Lend" tab. `data.isExampleRates` is true only with mock data.
 *   useLendMarket(symbol)       detail page. `data === null` means "This market doesn’t exist."
 *   useRateHistory, useInterestModel   chart card
 *   useLendPosition()           the wallet position: totals, health factor, reserves. Disabled when logged out.
 *   useLendWalletBalances()     "Wallet 1,100.00"
 *   useLendStream()             mount on the Lend pages: merges WebSocket `lending_data` into the markets by symbol (live mode only)
 *   useLendProjection(input)    health factor now and after the form amount (no confirm step, so the form shows both)
 *   useLendLimits(symbol)       Max for each action: supply, withdraw, borrow, repay
 *   useLendAction(options)      the five writes as one plan runner
 */
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { useEffect, useMemo } from "react"

import { wsManager } from "@/lib/api/websocket"

import type { LendAmountParams, LendMarket, LendMaxParams, LendPosition, RateRange } from "../contracts"
import { floorDec, numToDec } from "../decimal-math"
import { keys } from "../keys"
import { deriveTotals, maxBorrow, maxRepay, maxWithdraw, projectHealthFactor, type LendActionKind, type LendMathReserve } from "../lend-math"
import { getMode } from "../registry"
import { useActiveAddress, useService } from "../ServicesProvider"
import type { Decimal } from "../types"
import { usePlanRunner, type PlanRunnerOptions } from "./_plan"

export function useLendMarkets() {
  const svc = useService("lend")
  return useQuery({ queryKey: keys.lend.markets, queryFn: () => svc.listMarkets(), staleTime: 5_000, refetchInterval: 15_000, retry: 1 })
}

/** `data` is `null` when the market does not exist ("This market doesn’t exist."). */
export function useLendMarket(symbolOrAddress: string | null | undefined) {
  const svc = useService("lend")
  return useQuery({ queryKey: keys.lend.market(symbolOrAddress ?? ""), queryFn: () => svc.getMarket(symbolOrAddress as string), enabled: !!symbolOrAddress, staleTime: 5_000, refetchInterval: 15_000 })
}

/** `data` is `[]` when there is no history: the chart draws today's rates as flat lines (`hist: false`). */
export function useRateHistory(symbol: string | null | undefined, range: RateRange) {
  const svc = useService("lend")
  return useQuery({ queryKey: keys.lend.rateHistory(symbol ?? "", range), queryFn: () => svc.getRateHistory(symbol as string, range), enabled: !!symbol, staleTime: 60_000 })
}

export function useInterestModel(symbol: string | null | undefined) {
  const svc = useService("lend")
  return useQuery({ queryKey: keys.lend.interestModel(symbol ?? ""), queryFn: () => svc.getInterestModel(symbol as string), enabled: !!symbol, staleTime: 5 * 60_000 })
}

/** The wallet position. Disabled when logged out (the page shows the login lines and hides the health factor). */
export function useLendPosition() {
  const svc = useService("lend")
  const address = useActiveAddress()
  return useQuery({ queryKey: keys.lend.position(address), queryFn: () => svc.getPosition(address!), enabled: !!address, staleTime: 5_000, refetchInterval: 15_000 })
}

export function useLendWalletBalances() {
  const svc = useService("lend")
  const address = useActiveAddress()
  return useQuery({ queryKey: keys.lend.walletBalances(address), queryFn: () => svc.getWalletBalances(address!), enabled: !!address, staleTime: 5_000 })
}

/** Does the pool allowance cover this amount? Decides "Approve and supply ...". `data.sufficient` is `undefined` while it loads. */
export function useLendAllowance(symbol: string | null | undefined, amount: string, enabled = true) {
  const svc = useService("lend")
  const address = useActiveAddress()
  const n = Number(amount)
  const on = enabled && !!symbol && !!address && Number.isFinite(n) && n > 0
  return useQuery({
    queryKey: keys.lend.allowance(address, symbol ?? "", amount),
    queryFn: () => svc.getAllowance({ symbol: symbol as string, amount }),
    enabled: on,
    staleTime: 5_000,
  })
}

// ---------------------------------------------------------------------------------------------------------------
// Stream
// ---------------------------------------------------------------------------------------------------------------
interface WsLendingMarket {
  symbol?: unknown
  supplyAPY?: unknown
  borrowAPY?: unknown
  utilization?: unknown
}

/** "1.54%" to 1.54. Anything else is `null`: a value that does not parse is skipped, never zeroed. */
function parsePercent(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null
  if (typeof value !== "string") return null
  const n = Number(value.replace("%", "").trim())
  return Number.isFinite(n) ? n : null
}

function mergeMarket(market: LendMarket, push: WsLendingMarket): LendMarket {
  const supply = parsePercent(push.supplyAPY)
  const borrow = parsePercent(push.borrowAPY)
  const util = parsePercent(push.utilization)
  return {
    ...market,
    supplyApy: supply ?? market.supplyApy,
    borrowApy: borrow ?? market.borrowApy,
    utilization: util ?? market.utilization,
  }
}

/**
 * Mount on the Lend pages. Merges pushed markets into `useLendMarkets` and `useLendMarket` by `symbol`. It never replaces a list and
 * it only touches the rates and the utilization: the push carries sizes as text such as "$1.00M", which cannot be merged without loss.
 * Live mode only. In mock mode the mock rates are the board numbers, so the stream stays off.
 */
export function useLendStream(enabled = true) {
  const queryClient = useQueryClient()
  useEffect(() => {
    if (!enabled || getMode("lend") !== "live") return undefined
    const unsubscribe = wsManager.subscribeChannel<{ markets?: WsLendingMarket[] }>("lending", (data) => {
      const pushed = Array.isArray(data?.markets) ? data.markets : []
      if (pushed.length === 0) return
      const bySymbol = new Map<string, WsLendingMarket>()
      for (const p of pushed) if (typeof p.symbol === "string") bySymbol.set(p.symbol.toLowerCase(), p)
      queryClient.setQueryData(keys.lend.markets, (old: { markets: LendMarket[]; updatedAt: number | null; isExampleRates: boolean } | undefined) => {
        if (!old) return old
        return { ...old, markets: old.markets.map((m) => (bySymbol.has(m.symbol.toLowerCase()) ? mergeMarket(m, bySymbol.get(m.symbol.toLowerCase()) as WsLendingMarket) : m)) }
      })
      queryClient.setQueriesData({ queryKey: ["lend", "market"] }, (old: LendMarket | null | undefined) => {
        if (!old) return old
        const push = bySymbol.get(old.symbol.toLowerCase())
        return push ? mergeMarket(old, push) : old
      })
    })
    return unsubscribe
  }, [queryClient, enabled])
}

// ---------------------------------------------------------------------------------------------------------------
// Form math: projected health factor and limits
// ---------------------------------------------------------------------------------------------------------------
function toNumber(value: string | undefined | null): number {
  const n = Number(value)
  return Number.isFinite(n) ? n : 0
}

function buildMathReserves(markets: readonly LendMarket[] | undefined, position: LendPosition | undefined): LendMathReserve[] | null {
  if (!markets || !position) return null
  return markets.map((m) => {
    const held = position.reserves.find((r) => r.symbol === m.symbol)
    const supplied = toNumber(held?.supplied)
    return {
      symbol: m.symbol,
      priceUsd: toNumber(m.priceUsd),
      liquidationThreshold: m.liquidationThreshold,
      ltv: m.ltv,
      supplied,
      borrowed: toNumber(held?.borrowed),
      // "unavailable" (the pool read failed) counts as on for a supplied reserve: Aave switches it on at the first supply.
      collateral: held ? held.collateral === "on" || (held.collateral === "unavailable" && supplied > 0) : false,
    }
  })
}

export interface LendProjectionInput {
  symbol: string | null | undefined
  action: LendActionKind
  /** What the user typed. Empty or not a number counts as zero. */
  amount: string
}

export interface LendProjection {
  /** `false` until the markets and the position are loaded, or when logged out. */
  ready: boolean
  /** Health factor now. `null` is "No debt". Round to 2 decimals in the UI before the tier. */
  now: number | null
  /** Health factor after the amount. Equals `now` for an empty amount. `null` is "No debt". */
  after: number | null
  /** After the action the pool would reject it: a borrow or withdraw that takes the health factor to 1.00 or below. */
  belowLimit: boolean
}

/** The health factor row of the form: the value now and after this action. */
export function useLendProjection(input: LendProjectionInput): LendProjection {
  const markets = useLendMarkets().data?.markets
  const position = useLendPosition().data
  const { symbol, action, amount } = input
  return useMemo(() => {
    const reserves = buildMathReserves(markets, position)
    if (!reserves || !symbol) return { ready: false, now: null, after: null, belowLimit: false }
    const now = deriveTotals(reserves).healthFactor
    const after = projectHealthFactor(reserves, { action, symbol, amount: toNumber(amount) })
    const risky = action === "borrow" || action === "withdraw"
    return { ready: true, now, after, belowLimit: risky && after !== null && toNumber(amount) > 0 && after <= 1 }
  }, [markets, position, symbol, action, amount])
}

export interface LendLimit {
  amount: Decimal
  /** The amount is cut by the health factor or the liquidity (withdraw), or by the liquidity (borrow). */
  capped: boolean
}

export interface LendLimits {
  ready: boolean
  /** Wallet balance of the token. */
  supply: LendLimit
  /** Without debt: everything supplied. With debt: 99% of the amount that takes the health factor to 1.00. Never above the available liquidity. Send this exact amount when capped. */
  withdraw: LendLimit
  /** `min(can borrow in tokens, available liquidity)`. `limitedBy` says which one binds. */
  borrow: LendLimit & { limitedBy: "collateral" | "liquidity" }
  /** `min(debt, wallet)`. `sendMax` is true when the wallet covers the whole debt: the adapter may send max. */
  repay: LendLimit & { sendMax: boolean }
}

const ZERO_LIMIT: LendLimit = { amount: "0", capped: false }

function atDecimals(value: number, decimals: number): Decimal {
  return floorDec(numToDec(Math.max(0, value)), decimals)
}

/** "Max" for every action on one reserve. */
export function useLendLimits(symbol: string | null | undefined): LendLimits {
  const markets = useLendMarkets().data?.markets
  const position = useLendPosition().data
  const wallet = useLendWalletBalances().data
  return useMemo(() => {
    const empty: LendLimits = { ready: false, supply: ZERO_LIMIT, withdraw: ZERO_LIMIT, borrow: { ...ZERO_LIMIT, limitedBy: "collateral" }, repay: { ...ZERO_LIMIT, sendMax: false } }
    const reserves = buildMathReserves(markets, position)
    const market = markets?.find((m) => m.symbol.toLowerCase() === (symbol ?? "").toLowerCase())
    if (!reserves || !market || !symbol) return empty
    const walletBalance = toNumber(wallet?.[market.symbol])
    const w = maxWithdraw(reserves, market.symbol, toNumber(market.availableLiquidity))
    const b = maxBorrow(reserves, market.symbol, toNumber(market.availableLiquidity))
    const r = maxRepay(reserves, market.symbol, walletBalance)
    const d = market.decimals
    return {
      ready: true,
      supply: { amount: wallet?.[market.symbol] ?? "0", capped: false },
      withdraw: { amount: atDecimals(w.amount, d), capped: w.capped },
      borrow: { amount: atDecimals(b.amount, d), capped: b.limitedBy === "liquidity", limitedBy: b.limitedBy },
      repay: { amount: atDecimals(r.amount, d), capped: walletBalance < toNumber(position?.reserves.find((x) => x.symbol === market.symbol)?.borrowed), sendMax: r.sendMax },
    }
  }, [markets, position, wallet, symbol])
}

// ---------------------------------------------------------------------------------------------------------------
// Writes
// ---------------------------------------------------------------------------------------------------------------
export type LendActionParams =
  | ({ action: "supply" } & LendAmountParams)
  | ({ action: "withdraw" } & LendMaxParams)
  | ({ action: "borrow" } & LendAmountParams)
  | ({ action: "repay" } & LendMaxParams)
  | { action: "collateral"; symbol: string; enabled: boolean }

/** One runner for the five lend writes. `start({ action: "supply", symbol: "tWMON2", amount: "100" })`. */
export function useLendAction(options?: PlanRunnerOptions) {
  const svc = useService("lend")
  return usePlanRunner((p: LendActionParams) => {
    switch (p.action) {
      case "supply":
        return svc.planSupply(p)
      case "withdraw":
        return svc.planWithdraw(p)
      case "borrow":
        return svc.planBorrow(p)
      case "repay":
        return svc.planRepay(p)
      case "collateral":
        return svc.planSetCollateral(p)
    }
  }, options)
}
