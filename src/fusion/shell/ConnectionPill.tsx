"use client"

import { useConnection, useReconnect } from "../data"

/**
 * Mobile connection pill above the tab bar: "Reconnecting", or "Offline. Prices paused." with "Reconnect".
 * It disappears when the connection is live. Hidden from 1024px.
 */
export function ConnectionPill() {
  const state = useConnection().data
  const reconnect = useReconnect()
  if (!state || state.status === "live") return null
  const offline = state.status === "offline"
  return (
    <div
      role="status"
      className="absolute left-1/2 z-[3] box-border flex h-11 -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-[22px] bg-fu-panel pl-4 text-fu-14 font-semibold text-fu-text lg:hidden"
      style={{ bottom: "calc(90px + env(safe-area-inset-bottom))", paddingRight: offline ? 0 : 16 }}
    >
      {offline ? (
        <>
          <span aria-hidden="true" className="box-border h-2 w-2 flex-none rounded-fu-round border-[1.5px] border-fu-text-2" />
          Offline. Prices paused.
          <button
            type="button"
            onClick={() => reconnect.mutate()}
            className="h-11 rounded-fu-pill bg-transparent pl-2 pr-4 text-fu-14 font-bold text-fu-text underline underline-offset-[3px] motion-safe:transition-transform motion-safe:duration-[160ms] motion-safe:ease-[cubic-bezier(0.2,0.8,0.2,1)] motion-safe:active:scale-[0.94]"
          >
            Reconnect
          </button>
        </>
      ) : (
        <>
          <span aria-hidden="true" className="fu-spin box-border h-3.5 w-3.5 flex-none rounded-fu-round border-2 border-fu-outline" style={{ borderTopColor: "var(--text)" }} />
          Reconnecting
        </>
      )}
    </div>
  )
}
