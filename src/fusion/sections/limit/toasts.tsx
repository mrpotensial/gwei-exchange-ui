"use client"

/**
 * `LimitEventToasts`: mount ONCE in the shell. It watches the order events of the wallet (`useLimitEvents`) and raises the
 * fill toasts on every page. Place and cancel events that this device caused are not shown twice (`wasLocal`).
 * Hidden when the limit service is off. The toast calls themselves are in `notify.ts` (`limitToast`).
 */
import { usePathname } from "next/navigation"
import { useCallback, useRef } from "react"

import { isEnabled, useLimitEvents, type LimitEvent } from "@/fusion/data"
import { useIsDesktop } from "@/fusion/lib/useIsDesktop"

import { useExplorerHref } from "./hooks"
import { cancelId, limitToast, wasLocal } from "./notify"

export { limitToast } from "./notify"

/** Pages where the funds and the order are on screen: the fill line says "is in your wallet". */
const ORDER_PAGES = ["/trade", "/portfolio"]

/**
 * Mount once in the shell. Hidden when the limit service is off (production today).
 * A fill raises its toast on every page: the top-right spot on Trade and Portfolio, the centred card of N-Limit-Filled-Markets elsewhere.
 */
export function LimitEventToasts() {
  if (!isEnabled("limit")) return null
  return <EventWatcher />
}

function EventWatcher() {
  const pathname = usePathname() ?? ""
  const desktop = useIsDesktop()
  const explorerHref = useExplorerHref()
  const live = useRef({ pathname, desktop, explorerHref })
  live.current = { pathname, desktop, explorerHref }

  const onEvent = useCallback((event: LimitEvent) => {
    const { pathname: path, desktop: isDesktop, explorerHref: toHref } = live.current
    const tx = (event as LimitEvent & { txHash?: string | null }).txHash ?? event.order.cancelTx ?? event.order.placeTx
    const href = toHref(tx)
    if (event.kind === "partial" || event.kind === "filled") {
      limitToast.fill(event, ORDER_PAGES.some((p) => path.startsWith(p)) ? "trade" : "other", href)
      return
    }
    if (event.kind === "cancelled" && !wasLocal(event.order.id, "cancelled")) {
      limitToast.cancelled(event.order, href, cancelId(event.order.id))
      return
    }
    if (event.kind === "placed" && !wasLocal(event.order.id, "placed")) {
      limitToast.placed(event.order, href, `limit-placed-${event.order.id}`)
      return
    }
    if (event.kind === "failed") {
      limitToast.placeFailed({ layout: isDesktop ? "desktop" : "mobile" }, `limit-failed-${event.order.id}`)
    }
  }, [])

  useLimitEvents(onEvent)
  return null
}
