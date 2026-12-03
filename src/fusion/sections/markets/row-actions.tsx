"use client"

/**
 * Mobile Markets row actions (owner pick 28 Nov 2026): no star column. A watched token shows a small amber star after
 * its symbol, and a long press on a row opens a sheet to add or remove it from the watchlist, open it, or quick buy.
 * The star on the token's Trade page still adds and removes too (same watchlist store).
 */
import { useRouter } from "next/navigation"
import { useCallback, useRef, useState, type PointerEvent as ReactPointerEvent } from "react"

import { useIsWatched, useToggleWatch, type MarketToken } from "@/fusion/data"
import { IconLightning, IconStar, Sheet } from "@/fusion/ui"

import { amountLabel, canQuickBuy, tradeHref } from "./helpers"
import { useQuickBuy } from "./quick-buy"

const HOLD_MS = 450
const MOVE_PX = 8

/** Small amber star after the symbol, centred on the capital letters. Renders nothing when the token is not watched. */
export function WatchedStar({ token }: { token: MarketToken }) {
  const on = useIsWatched({ kind: "spot", address: token.address })
  if (!on) return null
  return (
    <span role="img" aria-label="In watchlist" className="flex flex-none text-fu-amber">
      <IconStar size={12} filled />
    </span>
  )
}

/**
 * Long press on touch (450ms without moving more than 8px). Returns pointer handlers for the row and `consumeClick`,
 * which the row's link calls to cancel the tap that ends a long press.
 */
export function useLongPress(onLongPress: () => void) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const start = useRef<{ x: number; y: number } | null>(null)
  const fired = useRef(false)

  const clear = useCallback(() => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = null
    start.current = null
  }, [])

  const onPointerDown = useCallback(
    (e: ReactPointerEvent) => {
      // Mouse too (only the main button), so a press-and-hold works in desktop Chrome and its device mode.
      if (e.pointerType === "mouse" && e.button !== 0) return
      fired.current = false
      start.current = { x: e.clientX, y: e.clientY }
      timer.current = setTimeout(() => {
        fired.current = true
        timer.current = null
        onLongPress()
      }, HOLD_MS)
    },
    [onLongPress]
  )

  const onPointerMove = useCallback(
    (e: ReactPointerEvent) => {
      const s = start.current
      if (s && Math.hypot(e.clientX - s.x, e.clientY - s.y) > MOVE_PX) clear()
    },
    [clear]
  )

  const consumeClick = useCallback((e: { preventDefault: () => void }) => {
    if (fired.current) {
      e.preventDefault()
      fired.current = false
    }
  }, [])

  // iOS Safari sends pointercancel when its own link preview starts. Keep the timer running unless the finger moved,
  // so the hold still opens the sheet; movement is handled by onPointerMove.
  const onPointerCancel = useCallback(() => {
    if (!start.current) clear()
  }, [clear])

  return {
    handlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp: clear,
      onPointerLeave: clear,
      onPointerCancel,
      onTouchEnd: clear,
      // Touch moves keep arriving during a scroll even after iOS cancels the pointer, so a scroll never opens the sheet.
      onTouchMove: (e: { touches: ArrayLike<{ clientX: number; clientY: number }> }) => {
        const s = start.current
        const t = e.touches[0]
        if (s && t && Math.hypot(t.clientX - s.x, t.clientY - s.y) > MOVE_PX) clear()
      },
      onContextMenu: (e: { preventDefault: () => void }) => e.preventDefault(),
    },
    consumeClick,
  }
}

const ITEM = "flex h-12 w-full cursor-pointer items-center gap-3 rounded-fu-block border-0 bg-transparent px-3 text-left text-fu-15 font-semibold text-fu-text hover:bg-fu-chip"

/** The long-press sheet: watchlist, open, quick buy. */
export function RowActionsSheet({ token, open, onOpenChange }: { token: MarketToken; open: boolean; onOpenChange: (open: boolean) => void }) {
  const router = useRouter()
  const item = { kind: "spot", address: token.address } as const
  const on = useIsWatched(item)
  const toggle = useToggleWatch()
  const qb = useQuickBuy()
  const close = () => onOpenChange(false)
  return (
    <Sheet open={open} onOpenChange={onOpenChange} title={token.symbol} showClose={false}>
      <div className="flex flex-col gap-1 pb-1">
        <button
          type="button"
          className={ITEM}
          onClick={() => {
            toggle.mutate(item)
            close()
          }}
        >
          <span className="flex w-5 justify-center text-fu-amber">
            <IconStar size={18} filled={on} />
          </span>
          {on ? `Remove ${token.symbol} from Watchlist` : `Add ${token.symbol} to Watchlist`}
        </button>
        <button
          type="button"
          className={ITEM}
          onClick={() => {
            close()
            router.push(tradeHref(token))
          }}
        >
          <span className="flex w-5 justify-center text-fu-text-2" aria-hidden="true">
            ↗
          </span>
          {`Open ${token.symbol}`}
        </button>
        {canQuickBuy(token) && (
          <button
            type="button"
            className={ITEM}
            aria-disabled={qb.busy !== null || undefined}
            onClick={() => {
              close()
              if (qb.loggedIn && qb.low) qb.openLow(token)
              else qb.buy(token)
            }}
          >
            <span className="flex w-5 justify-center">
              <IconLightning size={18} />
            </span>
            {`Quick buy ${amountLabel(qb.amount)} MON`}
          </button>
        )}
      </div>
    </Sheet>
  )
}

/** State for one row's long-press sheet. */
export function useRowActions() {
  const [open, setOpen] = useState(false)
  const press = useLongPress(() => setOpen(true))
  return { open, setOpen, ...press }
}
