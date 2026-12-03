/**
 * The alert toasts: "Alert set", "Alert removed" (with Undo), a failed remove or Undo, and the fired alert (with "Trade").
 *
 * They are kit toasts (`toast` from `@/fusion/ui`): the bell in the circle is the `icon` option, the second row for the link is the
 * `stacked` layout, "Alert removed" is the `compact` layout. They share the shell stack with the trade, swap and lend toasts. All four use one
 * id, so one alert toast shows at a time: a new one replaces the old one. The store lives outside React, so the panel, the list and the
 * service listener raise toasts the same way. `useAlertToastRestore` (in `toast-view.tsx`) wires Undo.
 */
import { createElement } from "react"

import { tradePath } from "@/fusion/shell/routes"
import { IconAlertTriangle, toast, type ToastIcon } from "@/fusion/ui"
import type { PriceAlert } from "@/fusion/data"
import { GlyphToastBell } from "./glyphs"
import { COPY, SETTINGS_HREF, TOAST_MS, displayPrice, firedTitle } from "./model"

const ID = "alert-toast"

const triangle: ToastIcon = (size, strokeWidth) => createElement(IconAlertTriangle, { size, strokeWidth })
const bell: ToastIcon = (size, strokeWidth) => createElement(GlyphToastBell, { size, strokeWidth })

/** Undo needs the restore mutation, a hook. The runtime registers it once. */
let restore: ((alert: PriceAlert) => void) | null = null
export function setAlertRestore(fn: ((alert: PriceAlert) => void) | null): void {
  restore = fn
}

export const alertToasts = {
  /** "Alert set": `line` is "WMON above 0.036053 USDC". */
  set: (line: string): void => {
    toast.success({
      id: ID,
      title: COPY.toastSet,
      line,
      icon: bell,
      layout: "stacked",
      actions: [{ label: COPY.viewAlerts, href: SETTINGS_HREF, variant: "link", onClick: () => toast.dismiss(ID) }],
      dismissible: true,
      countdown: false,
      duration: TOAST_MS,
    })
  },
  /** "Alert removed" with Undo for 5 seconds. */
  removed: (alert: PriceAlert): void => {
    toast.success({
      id: ID,
      title: COPY.toastRemoved,
      layout: "compact",
      actions: [
        {
          label: COPY.undo,
          variant: "button",
          onClick: () => {
            toast.dismiss(ID)
            restore?.(alert)
          },
        },
      ],
      countdown: false,
      duration: TOAST_MS,
    })
  },
  /** A failed remove or Undo: one line, same tone as the other copy. */
  failed: (title: string): void => {
    toast.error({ id: ID, title, icon: triangle, dismissible: true, duration: TOAST_MS })
  },
  /**
   * A fired alert: title "WMON is above 0.036053 USDC", line "Now 0.036110. Tap to trade.". It stays until the user closes it or taps Trade:
   * a missed price alert is worse than a toast that waits.
   */
  fired: (alert: PriceAlert, price: string): void => {
    toast.success({
      id: ID,
      title: firedTitle(alert),
      line: COPY.firedLine(displayPrice(price) || price),
      icon: bell,
      layout: "stacked",
      actions: [
        {
          label: COPY.trade,
          variant: "link",
          href: tradePath(alert.pair.base, { quote: alert.pair.quote }),
          onClick: () => toast.dismiss(ID),
        },
      ],
      dismissible: true,
      countdown: false,
      duration: null,
    })
  },
  dismiss: (): void => toast.dismiss(ID),
}
