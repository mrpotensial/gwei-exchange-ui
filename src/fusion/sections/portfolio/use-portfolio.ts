"use client"

/**
 * Hooks that the Portfolio parts share. They only compose the data hooks of `@/fusion/data`.
 */
import { useQueryClient } from "@tanstack/react-query"
import { useCallback, useMemo, useState } from "react"

import { keys, useActiveAddress, useNetwork, usePortfolioBalances, type BalanceRow } from "@/fusion/data"
import { isZero } from "@/fusion/lib/format"

export type PageStatus = "loading" | "error" | "loaded"

export interface Holdings {
  status: PageStatus
  /** Rows the wallet holds (balance above zero), test tokens included. MON first, then by USD value, test tokens last. */
  rows: BalanceRow[]
  /** The wallet holds nothing that has value (no real token with a balance). Deposit becomes the amber button. */
  empty: boolean
  totalUsd: string | null
  /** Tokens detected: real tokens with a balance. */
  tokenCount: number
  refetch: () => void
}

/** The balances of the active wallet in the shape the page needs. */
export function useHoldings(): Holdings {
  const q = usePortfolioBalances()
  const data = q.data
  const rows = useMemo(() => {
    const held = (data?.rows ?? []).filter((r) => !isZero(r.balance))
    // MON first (the board lists it first), then real tokens by value, test tokens last.
    return held.sort((a, b) => {
      if (!!a.token.isNative !== !!b.token.isNative) return a.token.isNative ? -1 : 1
      if (!!a.token.isTest !== !!b.token.isTest) return a.token.isTest ? 1 : -1
      return Number(b.usd ?? 0) - Number(a.usd ?? 0)
    })
  }, [data])
  const tokenCount = useMemo(() => rows.filter((r) => !r.token.isTest).length, [rows])
  const status: PageStatus = q.isError && !data ? "error" : q.isPending ? "loading" : "loaded"
  return { status, rows, empty: tokenCount === 0, totalUsd: data?.totalUsd ?? null, tokenCount, refetch: () => void q.refetch() }
}

export interface Refresher {
  refreshing: boolean
  refresh: () => void
}

/** The refresh button: reloads balances, history, lending and orders. `refreshing` is true until the reads finish. */
export function useRefresh(): Refresher {
  const queryClient = useQueryClient()
  const [refreshing, setRefreshing] = useState(false)
  const refresh = useCallback(() => {
    if (refreshing) return
    setRefreshing(true)
    void Promise.allSettled([
      queryClient.invalidateQueries({ queryKey: keys.portfolio.all }),
      queryClient.invalidateQueries({ queryKey: keys.lend.all }),
      queryClient.invalidateQueries({ queryKey: keys.limit.all }),
    ]).finally(() => setRefreshing(false))
  }, [queryClient, refreshing])
  return { refreshing, refresh }
}

/** The active wallet address and network for the wallet card and the dialogs. */
export function useWalletContext() {
  const address = useActiveAddress()
  const network = useNetwork()
  return { address, network }
}
