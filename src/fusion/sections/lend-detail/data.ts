"use client"

/**
 * One hook that gathers everything the Lend detail page reads: the market, the market list, the wallet position,
 * the wallet balances and the session. UI reads data only through the hooks in `@/fusion/data`.
 */
import { useEffect, useMemo, useState } from "react"

import {
  useIdentity,
  useLendMarket,
  useLendMarkets,
  useLendPosition,
  useLendWalletBalances,
  type LendMarket,
  type LendPosition,
} from "@/fusion/data"
import type { LendMathReserve } from "@/fusion/data/lend-math"
import { LEND_DISPLAY_DECIMALS } from "@/fusion/lib/constants"

import type { EngineMarket } from "./engine"

export function dpOf(symbol: string): number {
  return (LEND_DISPLAY_DECIMALS as Record<string, number>)[symbol] ?? LEND_DISPLAY_DECIMALS.default
}

export type PageStatus = "loading" | "error" | "notfound" | "ready"
export type SessionStatus = "loading" | "loggedOut" | "loggedIn"
export type PositionStatus = "off" | "loading" | "error" | "ready"

function num(value: string | undefined | null): number {
  const n = Number(value)
  return Number.isFinite(n) ? n : 0
}

function toMathReserves(markets: readonly LendMarket[], position: LendPosition | undefined): LendMathReserve[] {
  return markets.map((m) => {
    const held = position?.reserves.find((r) => r.symbol === m.symbol)
    const supplied = num(held?.supplied)
    return {
      symbol: m.symbol,
      priceUsd: num(m.priceUsd),
      liquidationThreshold: m.liquidationThreshold,
      ltv: m.ltv,
      supplied,
      borrowed: num(held?.borrowed),
      // "unavailable" (the pool read failed) counts as on for a supplied reserve: Aave switches it on at the first supply.
      collateral: held ? held.collateral === "on" || (held.collateral === "unavailable" && supplied > 0) : false,
    }
  })
}

export function toEngineMarket(m: LendMarket): EngineMarket {
  return {
    symbol: m.symbol,
    dp: dpOf(m.symbol),
    priceUsd: num(m.priceUsd),
    supplyApy: m.supplyApy,
    borrowApy: m.borrowApy,
    availableLiquidity: num(m.availableLiquidity),
    totalSuppliedUsd: num(m.totalSupplied),
  }
}

export interface DetailData {
  status: PageStatus
  market: LendMarket | null
  markets: LendMarket[]
  /** `true` shows the "Example data" chip. Live data: always `false`. */
  isExampleRates: boolean
  session: SessionStatus
  address: string | null
  position: LendPosition | undefined
  positionStatus: PositionStatus
  reserves: LendMathReserve[]
  /** Wallet balance of this market's token. */
  wallet: number
  /** The same balance as the decimal string the service gave: exact at every decimal. A Supply Max sends this. */
  walletText: string
  engineMarket: EngineMarket | null
  retry: () => void
  retryPosition: () => void
}

export function useDetailData(marketParam: string): DetailData {
  const identity = useIdentity()
  const marketQ = useLendMarket(marketParam)
  const listQ = useLendMarkets()
  const positionQ = useLendPosition()
  const walletQ = useLendWalletBalances()

  const session: SessionStatus = identity.status === "loggedIn" ? "loggedIn" : identity.status === "loading" ? "loading" : "loggedOut"
  const listed = useMemo(
    () => listQ.data?.markets.find((m) => m.symbol.toLowerCase() === marketParam.toLowerCase() || m.address.toLowerCase() === marketParam.toLowerCase()) ?? null,
    [listQ.data, marketParam],
  )

  // "Try again" shows the skeleton while the market loads again, not the stale error and not the list entry.
  const [manualRetry, setManualRetry] = useState(false)
  useEffect(() => {
    if (manualRetry && !marketQ.isFetching) setManualRetry(false)
  }, [manualRetry, marketQ.isFetching])

  // The error state shows at the first failed read: react-query keeps retrying in the background for seconds.
  const failed = !marketQ.data && marketQ.data !== null && (marketQ.isError || marketQ.failureCount > 0)

  let status: PageStatus
  let market: LendMarket | null = null
  if (marketQ.data) {
    status = "ready"
    market = marketQ.data
  } else if (marketQ.data === null) status = "notfound"
  else if (manualRetry && marketQ.isFetching) status = "loading"
  else if (failed) status = "error"
  else if (listed) {
    status = "ready"
    market = listed
  } else status = "loading"

  const markets = useMemo(() => {
    const all = listQ.data?.markets ?? []
    if (market && !all.some((m) => m.symbol === market.symbol)) return [...all, market]
    return all
  }, [listQ.data, market])

  const positionStatus: PositionStatus =
    session === "loggedOut" ? "off" : session === "loading" ? "loading" : positionQ.isError || walletQ.isError ? "error" : positionQ.data && walletQ.data ? "ready" : "loading"

  const reserves = useMemo(() => toMathReserves(markets, positionStatus === "ready" ? positionQ.data : undefined), [markets, positionQ.data, positionStatus])
  const wallet = market && positionStatus === "ready" ? num(walletQ.data?.[market.symbol]) : 0
  const walletText = market && positionStatus === "ready" ? (walletQ.data?.[market.symbol] ?? "0") : "0"

  return {
    status,
    market,
    markets,
    isExampleRates: listQ.data?.isExampleRates ?? false,
    session,
    address: identity.activeAddress,
    position: positionQ.data,
    positionStatus,
    reserves,
    wallet,
    walletText,
    engineMarket: market ? toEngineMarket(market) : null,
    retry: () => {
      setManualRetry(true)
      void marketQ.refetch()
      void listQ.refetch()
    },
    retryPosition: () => {
      void positionQ.refetch()
      void walletQ.refetch()
    },
  }
}
