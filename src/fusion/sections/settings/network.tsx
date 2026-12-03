"use client"

/**
 * Network: Monad Mainnet (Chain ID 143) and Monad Testnet (Chain ID 10143), two radio tiles (G-Settings).
 * A switch writes the device store and reloads the page. The tile shows a spinner while it switches.
 */
import { useNetworkSwitch } from "@/fusion/shell"
import { cn } from "@/fusion/lib/cn"
import { NETWORK_CHOICES, NETWORK_NOTE, NETWORK_STRIP_NOTE, type Layout } from "./model"
import { RadioMark, SectionPanel } from "./parts"

export function NetworkPanel({ layout, className }: { layout: Layout; className?: string }) {
  const { network, switchingTo, locked, choose } = useNetworkSwitch()
  return (
    <SectionPanel id="network" title="Network" subtitle={NETWORK_NOTE} layout={layout} className={className}>
      <div role="radiogroup" aria-label="Network" className={cn("grid gap-2", layout === "desktop" ? "grid-cols-1 min-[1320px]:grid-cols-2" : "grid-cols-1")}>
        {NETWORK_CHOICES.map((n) => {
          const selected = n.id === network
          return (
            <button
              key={n.id}
              type="button"
              role="radio"
              aria-checked={selected}
              aria-disabled={locked && !selected ? true : undefined}
              onClick={() => choose(n.id)}
              className={cn(
                "box-border flex min-h-[88px] cursor-pointer items-center gap-3 rounded-fu-block border-0 px-4 py-3 text-left text-fu-text hover:bg-fu-hover",
                selected ? "bg-fu-hover" : "bg-fu-panel",
                locked && !selected && "opacity-40"
              )}
            >
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="truncate text-fu-16 font-bold leading-5">{n.name}</span>
                <span className="text-fu-13 text-fu-text-2">Chain ID {n.chain}</span>
              </span>
              <RadioMark checked={selected} busy={switchingTo === n.id} />
            </button>
          )
        })}
      </div>
    </SectionPanel>
  )
}

/**
 * The compact network control when the Price alerts section shows (N-Alerts-List): a label, a two-option pill group
 * and "Switching reloads the page." Desktop only. The radio tiles of the Network panel are not on the page then.
 */
export function NetworkStrip() {
  const { network, locked, choose } = useNetworkSwitch()
  return (
    <div className="flex flex-none flex-wrap items-center gap-2 px-6">
      <span id="h-network-strip" className="text-fu-13 font-semibold leading-5 text-fu-text">
        Network
      </span>
      <div role="radiogroup" aria-labelledby="h-network-strip" className="box-border flex h-10 gap-1 rounded-fu-pill bg-fu-chip p-1">
        {NETWORK_CHOICES.map((n) => {
          const selected = n.id === network
          return (
            <button
              key={n.id}
              type="button"
              role="radio"
              aria-checked={selected}
              title={`Chain ID ${n.chain}`}
              aria-disabled={locked && !selected ? true : undefined}
              onClick={() => choose(n.id)}
              className={cn(
                "h-8 cursor-pointer rounded-fu-pill border-0 px-4 text-fu-13 font-semibold",
                selected ? "bg-fu-hover text-fu-text" : "bg-transparent text-fu-text-2 hover:text-fu-text",
                locked && !selected && "opacity-40"
              )}
            >
              {n.name}
            </button>
          )
        })}
      </div>
      <span className="text-fu-13 leading-5 text-fu-text-2">{NETWORK_STRIP_NOTE}</span>
    </div>
  )
}
