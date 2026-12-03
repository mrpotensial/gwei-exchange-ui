/**
 * Limit hooks. Contract: ../contracts/limit.ts. The service is `mock` in development and `off` in production: check `isEnabled("limit")`
 * first. A live adapter (no backend yet) answers "unavailable": `useLimitMarket` data has `available: false`, the lists are empty.
 *
 *   useLimitMarket(ref)        availability and the `[min]` and `[max]` size limits
 *   useOpenOrders(), useLimitHistory(), useLimitFills(), useReservedFunds()   reads for the active wallet
 *   usePlaceLimit(options), useCancelLimit(options)   plan runners. `buildError.code` is `above_max_size`, `below_min_size`, `limit_unavailable`...
 *   useLimitEvents(onEvent)    mount ONCE in the shell: fill toasts on every page
 */
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { useEffect } from "react"

import type { LimitEvent, PlaceLimitParams } from "../contracts"
import { keys } from "../keys"
import { isEnabled } from "../registry"
import { useActiveAddress, useService } from "../ServicesProvider"
import type { PairRef } from "../types"
import { usePlanRunner, type PlanRunnerOptions } from "./_plan"

/**
 * The list reads retry once, after half a second, so a failed read shows the error state with "Try again" in about a second
 * and not after the default three retries. They stay idle while the service is `off` (nothing to read).
 */
const LIST_RETRY = { retry: 1, retryDelay: 500 } as const

const NONE: PairRef = { base: "0x", quote: "0x" }

export function useLimitMarket(ref: PairRef | null | undefined) {
  const svc = useService("limit")
  return useQuery({ queryKey: keys.limit.market(ref ?? NONE), queryFn: () => svc.getMarket(ref as PairRef), enabled: !!ref, staleTime: 60_000 })
}

export function useOpenOrders() {
  const svc = useService("limit")
  const address = useActiveAddress()
  return useQuery({ queryKey: keys.limit.open(address), queryFn: () => svc.listOpen(address!), enabled: !!address && isEnabled("limit"), ...LIST_RETRY, staleTime: 5_000 })
}

export function useLimitHistory() {
  const svc = useService("limit")
  const address = useActiveAddress()
  return useQuery({ queryKey: keys.limit.history(address), queryFn: () => svc.listHistory(address!), enabled: !!address && isEnabled("limit"), ...LIST_RETRY, staleTime: 15_000 })
}

export function useLimitFills() {
  const svc = useService("limit")
  const address = useActiveAddress()
  return useQuery({ queryKey: keys.limit.fills(address), queryFn: () => svc.listFills(address!), enabled: !!address && isEnabled("limit"), ...LIST_RETRY, staleTime: 15_000 })
}

/** Funds held by open orders: token address to amount ("in orders"). */
export function useReservedFunds() {
  const svc = useService("limit")
  const address = useActiveAddress()
  return useQuery({ queryKey: keys.limit.reserved(address), queryFn: () => svc.getReserved(address!), enabled: !!address && isEnabled("limit"), ...LIST_RETRY, staleTime: 5_000 })
}

/**
 * Mount ONCE in the shell. Calls `onEvent` for each order event (the fill toasts) and refreshes orders and balances.
 * The toast text is in APP-MAP-03-05, section 3.4.
 */
export function useLimitEvents(onEvent?: (event: LimitEvent) => void) {
  const svc = useService("limit")
  const address = useActiveAddress()
  const queryClient = useQueryClient()
  useEffect(() => {
    if (!address) return
    return svc.subscribeEvents(address, (event) => {
      void queryClient.invalidateQueries({ queryKey: keys.limit.all })
      void queryClient.invalidateQueries({ queryKey: keys.portfolio.all })
      onEvent?.(event)
    })
  }, [svc, address, queryClient, onEvent])
}

export function usePlaceLimit(options?: PlanRunnerOptions) {
  const svc = useService("limit")
  return usePlanRunner((params: PlaceLimitParams) => svc.planPlace(params), options)
}

/** The row shows "Cancelling" while `runner.isRunning`. */
export function useCancelLimit(options?: PlanRunnerOptions) {
  const svc = useService("limit")
  return usePlanRunner((orderId: string) => svc.planCancel(orderId), options)
}
