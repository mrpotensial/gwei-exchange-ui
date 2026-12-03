/**
 * The toast calls for one limit order action (place, cancel, fill). The ticket and the open orders table call them, so the
 * copy lives in one place (copy: N-Order-Toasts-Limit in 05-order-states.md). Every call takes a stable `id`, so a progress
 * toast turns into its success or error toast in place.
 *
 * Rules: a success toast closes after 5 s (kit) and has a close button on desktop too (04-limit-order.md: "a success toast has a
 * check icon, a 5 second timer and a dismiss icon"). A progress toast has no close button. An error toast has "Retry" and,
 * on mobile for a cancel, "Check History". The success toast always has "View on explorer".
 */
import { toast, type ToastAction, type ToastInput } from "@/fusion/ui"
import type { LimitEvent, LimitOrder } from "@/fusion/data"

import { COPY, cancelFailedCopy, cancelledCopy, fillCopy, placeFailedCopy, placedCopy, type LimitLayout, type ToastCopy } from "./model"

/** Toast ids for the actions on one order. The ticket uses `limitToast.PLACE_ID`. */
const PLACE_ID = "limit-place"
export const cancelId = (orderId: string) => `limit-cancel-${orderId}`

/** Orders whose place or cancel toast this device already showed: the matching event is not shown again. */
const handledLocally = new Map<string, number>()
const LOCAL_WINDOW_MS = 60_000
function markLocal(orderId: string, kind: "placed" | "cancelled"): void {
  handledLocally.set(`${orderId}:${kind}`, Date.now())
}
export function wasLocal(orderId: string, kind: "placed" | "cancelled"): boolean {
  const at = handledLocally.get(`${orderId}:${kind}`)
  return at !== undefined && Date.now() - at < LOCAL_WINDOW_MS
}

const explorerAction = (href: string | undefined): ToastAction[] => (href ? [{ label: "View on explorer", href, external: true, variant: "link" }] : [])

export const limitToast = {
  PLACE_ID,
  cancelId,

  /** Progress: "Placing limit order" / "Waiting for confirmation". No close button. */
  placing(id: string = PLACE_ID): string {
    return toast.progress({ id, ...COPY.placing, dismissible: false })
  },

  /** Success: "Limit order placed" / "Buy 3,030.30 WMON at 0.033000" / "View on explorer". */
  placed(order: Pick<LimitOrder, "id" | "side" | "size" | "rate" | "pairLabel">, href?: string, id: string = PLACE_ID): string {
    markLocal(order.id, "placed")
    return toast.success({ id, ...placedCopy(order), actions: explorerAction(href), dismissible: true })
  },

  /** Error from a failed place: "Limit order failed" and a reason. `onRetry` sends the same transaction again. */
  placeFailed(
    input: { code?: string; layout: LimitLayout; max?: string | null; min?: string | null; base?: string; onRetry?: () => void },
    id: string = PLACE_ID,
  ): string {
    const copy = placeFailedCopy(input.code, input.layout, input.max, input.base, input.min)
    return toast.error({ id, ...copy, actions: input.onRetry ? [{ label: "Retry", onClick: input.onRetry, variant: "button" }] : [] })
  },

  /** Progress: "Cancelling order" / "Waiting for confirmation". */
  cancelling(id: string): string {
    return toast.progress({ id, ...COPY.cancelling, dismissible: false })
  },

  /**
   * Success: "Order cancelled" / "100.00 USDC is back in your wallet". After a part fill the title carries the share:
   * "Order cancelled, 40% filled" and the line shows the funds that were left (60.00 USDC).
   */
  cancelled(order: Pick<LimitOrder, "id" | "reserved" | "filledPercent">, href: string | undefined, id: string): string {
    markLocal(order.id, "cancelled")
    return toast.success({ id, ...cancelledCopy(order), actions: explorerAction(href), dismissible: true })
  },

  /** Error: "Couldn't cancel order" / "It may have filled first" with "Retry" (and "Check History" on mobile). */
  cancelFailed(input: { layout: LimitLayout; onRetry: () => void; onCheckHistory?: () => void }, id: string): string {
    const actions: ToastAction[] = [{ label: "Retry", onClick: input.onRetry, variant: "button" }]
    if (input.layout === "mobile" && input.onCheckHistory) actions.push({ label: "Check History", onClick: input.onCheckHistory, variant: "link" })
    return toast.error({ id, ...cancelFailedCopy(input.layout), actions })
  },

  /**
   * Part fill and full fill. `where` is `other` on any page except Trade and Portfolio. On other pages the toast is the centred
   * stacked card of N-Limit-Filled-Markets: 360 px at the top centre, the link and the detail ("WMON / USDC · 0.033000") on one row,
   * a close icon and the countdown bar.
   */
  fill(event: Pick<LimitEvent, "kind" | "order" | "received">, where: "trade" | "other", href: string | undefined): string {
    const copy: ToastCopy = fillCopy(event, where)
    const input: ToastInput = {
      id: `limit-fill-${event.order.id}-${Math.round(event.order.filledPercent)}`,
      title: copy.title,
      line: copy.line,
      actions: explorerAction(href),
      dismissible: true,
    }
    if (copy.detail) {
      input.detail = copy.detail
      input.layout = "stacked"
      input.placement = "top-centre"
    }
    return toast.success(input)
  },
}
