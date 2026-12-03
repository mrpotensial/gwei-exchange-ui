"use client"

/**
 * Hooks of the limit section. They sit on the data hooks in `@/fusion/data` and add the parts that need React state:
 * the cancel action of one order, the merged history lists and the explorer link.
 */
import { useQueryClient } from "@tanstack/react-query"
import { usePathname, useRouter } from "next/navigation"
import { useCallback, useMemo, useRef, useState } from "react"

import {
  isEnabled,
  keys,
  useActiveAddress,
  useCancelLimit,
  useFills,
  useLimitFills,
  useLimitHistory,
  useNetwork,
  useOrderHistory,
  type FillRow,
  type LimitOrder,
  type OrderHistoryRow,
} from "@/fusion/data"
import { explorerAddressUrl, explorerTxUrl } from "@/fusion/lib/constants"
import { toast } from "@/fusion/ui"

import { fillToRow, mergeFills, mergeHistory, orderToHistoryRow, type LimitLayout } from "./model"
import { limitToast } from "./notify"

/**
 * `href(hash)` builds the explorer link for a transaction. A mock row has no hash yet, so the link goes to the wallet page
 * on the explorer. Without a wallet it returns `undefined` and the toast leaves the link out.
 */
export function useExplorerHref(): (hash?: string | null) => string | undefined {
  const network = useNetwork()
  const address = useActiveAddress()
  return useCallback(
    (hash) => (hash ? explorerTxUrl(network, hash) : address ? explorerAddressUrl(network, address) : undefined),
    [network, address],
  )
}

/** Open Trade on the History tab (mobile "Check History", "Orders" list). Closes the toast when `toastId` is set. */
export function useCheckHistory(): (toastId?: string) => void {
  const router = useRouter()
  const pathname = usePathname() ?? ""
  return useCallback(
    (toastId) => {
      const params = new URLSearchParams(typeof window === "undefined" ? "" : window.location.search)
      params.set("tab", "history")
      params.set("hsub", "orders")
      router.push(`${pathname.startsWith("/trade/") ? pathname : "/trade"}?${params.toString()}`)
      if (toastId) toast.dismiss(toastId)
    },
    [router, pathname],
  )
}

export interface CancelOrder {
  /** Start the cancel. One select, no confirm step. */
  cancel: () => void
  /** The cancel is in progress: the row shows "Cancelling". */
  cancelling: boolean
  /** The cancel went through: the row can leave the list before the next read. */
  done: boolean
}

/**
 * The cancel action of one open order, with its toasts:
 * progress "Cancelling order", then "Order cancelled" with the funds back (success) or "Couldn't cancel order" with
 * "Retry" (error). A cancelled signature closes the progress toast and says nothing more.
 */
export function useCancelOrder(order: LimitOrder, layout: LimitLayout, onDone?: (orderId: string) => void): CancelOrder {
  const explorerHref = useExplorerHref()
  const checkHistory = useCheckHistory()
  const id = limitToast.cancelId(order.id)
  const [starting, setStarting] = useState(false)
  const [done, setDone] = useState(false)

  const live = useRef({ order, layout, explorerHref, checkHistory, onDone })
  live.current = { order, layout, explorerHref, checkHistory, onDone }
  const retryRef = useRef<() => void>(() => undefined)

  const fail = useCallback(() => {
    limitToast.cancelFailed({ layout: live.current.layout, onRetry: () => retryRef.current(), onCheckHistory: () => live.current.checkHistory(id) }, id)
  }, [id])

  const runner = useCancelLimit({
    onSettled: (outcome) => {
      setStarting(false)
      if (outcome.kind === "success") {
        setDone(true)
        live.current.onDone?.(live.current.order.id)
        limitToast.cancelled(live.current.order, live.current.explorerHref(outcome.txHashes[0]), id)
      } else if (outcome.kind === "rejected") {
        toast.dismiss(id)
      } else if (outcome.kind === "pending") {
        toast.update(id, { title: "Cancelling order", line: "Still confirming" })
      } else {
        fail()
      }
    },
  })

  const runnerRef = useRef(runner)
  runnerRef.current = runner
  retryRef.current = () => {
    limitToast.cancelling(id)
    setStarting(true)
    void runnerRef.current.retry()
  }

  const cancel = useCallback(() => {
    if (starting || runnerRef.current.isRunning) return
    setStarting(true)
    limitToast.cancelling(id)
    void runnerRef.current.start(live.current.order.id).then((outcome) => {
      // `null`: the plan could not be built (no such order, service off). Nothing was sent.
      if (outcome === null) {
        setStarting(false)
        fail()
      }
    })
  }, [id, starting, fail])

  return { cancel, cancelling: starting || runner.isRunning, done }
}

export interface ListState<T> {
  rows: T[]
  /** First read still pending. */
  loading: boolean
  /** The read failed. */
  error: boolean
  refetch: () => void
  refreshing: boolean
}

/** Past orders of the wallet: limit rows from the limit service plus market rows from the portfolio service, newest first. */
export function useHistoryRows(): ListState<OrderHistoryRow> {
  const limitOn = isEnabled("limit")
  const limit = useLimitHistory()
  const portfolio = useOrderHistory()
  const rows = useMemo(
    () => mergeHistory((limit.data ?? []).map(orderToHistoryRow), portfolio.data ?? [], limitOn),
    [limit.data, portfolio.data, limitOn],
  )
  const loading = (limitOn && limit.isPending && limit.fetchStatus !== "idle") || (portfolio.isPending && portfolio.fetchStatus !== "idle")
  return {
    rows,
    loading,
    error: (limitOn && limit.isError) || portfolio.isError,
    refetch: () => {
      void limit.refetch()
      void portfolio.refetch()
    },
    refreshing: limit.isFetching || portfolio.isFetching,
  }
}

/** Fills of the wallet: limit fills plus market fills, newest first. */
export function useFillRows(): ListState<FillRow> {
  const limitOn = isEnabled("limit")
  const limit = useLimitFills()
  const portfolio = useFills()
  const rows = useMemo(() => mergeFills(limitOn ? (limit.data ?? []).map(fillToRow) : [], portfolio.data ?? []), [limit.data, portfolio.data, limitOn])
  const loading = (limitOn && limit.isPending && limit.fetchStatus !== "idle") || (portfolio.isPending && portfolio.fetchStatus !== "idle")
  return {
    rows,
    loading,
    error: (limitOn && limit.isError) || portfolio.isError,
    refetch: () => {
      void limit.refetch()
      void portfolio.refetch()
    },
    refreshing: limit.isFetching || portfolio.isFetching,
  }
}

/** Reload the order lists (the refresh button of the panel). */
export function useRefreshOrders(): () => void {
  const queryClient = useQueryClient()
  return useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: keys.limit.all })
    void queryClient.invalidateQueries({ queryKey: keys.portfolio.all })
  }, [queryClient])
}
