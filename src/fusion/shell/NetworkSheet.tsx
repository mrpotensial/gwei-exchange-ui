"use client"

import { cn } from "../lib/cn"
import { overlays, useOverlayOpen } from "../state/overlays"
import { IconButton, IconClose, Sheet, Spinner } from "../ui"
import { NETWORKS, NetworkDot, useNetworkSwitch } from "./network"

/**
 * Mobile network sheet: Monad Mainnet and Monad Testnet. It opens from the "Testnet" chip and from the Network row of the
 * account sheet (`overlays.open("network")`). A switch reloads the page.
 */
export function NetworkSheet() {
  const open = useOverlayOpen("network")
  const { network, switchingTo, locked, choose } = useNetworkSwitch()
  const switching = switchingTo !== null
  // While a switch runs (board `sheet: switching`) the rows and Close do not respond, and a drag or Esc does not close the sheet.
  const close = () => {
    if (!switching) overlays.close("network")
  }
  return (
    <Sheet
      open={open}
      onOpenChange={(o) => !o && close()}
      dismissible={!switching}
      title="Network"
      gap={16}
      header={
        <div className="flex h-11 flex-none items-center justify-between gap-3">
          <h2 className="m-0 min-w-0 truncate text-fu-20 font-bold text-fu-text">Network</h2>
          <IconButton aria-label="Close" size={44} tone="chip" aria-disabled={switching || undefined} onClick={close}>
            <IconClose size={20} />
          </IconButton>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <div role="radiogroup" aria-label="Network" className="flex flex-col overflow-hidden rounded-fu-panel">
          {NETWORKS.map((n, i) => {
            const checked = n.id === network
            const target = switchingTo === n.id
            return (
              <button
                key={n.id}
                type="button"
                role="radio"
                aria-checked={checked}
                aria-disabled={(switchingTo && !target) || (locked && !checked) ? true : undefined}
                onClick={() => (checked ? close() : choose(n.id))}
                className={cn(
                  "flex h-16 w-full items-center gap-3 border-0 bg-transparent px-4 text-left text-fu-text hover:bg-fu-chip",
                  locked && !checked && "opacity-40",
                  i > 0 && "border-t border-solid border-t-fu-line"
                )}
              >
                <NetworkDot network={n.id} />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="text-fu-16 font-semibold leading-[22px]">{n.name}</span>
                  <span className="text-fu-14 leading-5 text-fu-text-2">{n.chain}</span>
                </span>
                {target ? (
                  <span className="flex items-center gap-2 text-fu-14 font-semibold text-fu-text-2">
                    <Spinner size={18} />
                    Switching
                  </span>
                ) : checked ? (
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M5 12.5l4.5 4.5L19 7.5" />
                  </svg>
                ) : null}
              </button>
            )
          })}
        </div>
        <p className="m-0 px-1 text-fu-14 leading-5 text-fu-text-2">Switching reloads the page.</p>
      </div>
    </Sheet>
  )
}
