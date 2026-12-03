"use client"

import { useCallback, useState } from "react"

import { useSetNetwork } from "../data"
import type { Network } from "../data/types"
import { CHAIN_ID, NETWORK_LABEL } from "../lib/constants"
import { cn } from "../lib/cn"
import { useAnyPlanRunning } from "../state/plans"
import { devHold } from "./devHold"
import { useDisplayNetwork } from "./hooks"
import { Menu, MenuContent, MenuRadioGroup, MenuRadioItem, MenuTrigger, Spinner, toast } from "../ui"

export const NETWORKS: readonly { id: Network; name: string; chain: string }[] = [
  { id: "mainnet", name: "Monad Mainnet", chain: `Chain ID ${CHAIN_ID.mainnet}` },
  { id: "testnet", name: "Monad Testnet", chain: `Chain ID ${CHAIN_ID.testnet}` },
]

/** Green on Mainnet, grey on Testnet (board script). */
export function NetworkDot({ network, className }: { network: Network; className?: string }) {
  return <span aria-hidden="true" className={cn("h-2 w-2 flex-none rounded-fu-round", network === "mainnet" ? "bg-fu-up" : "bg-fu-text-2", className)} />
}

/** The network switch. Switching writes the device store and reloads the page. */
export function useNetworkSwitch() {
  const network = useDisplayNetwork()
  const mutation = useSetNetwork()
  // Development hold `hold-network`: the row shows "Switching" for a while before the network is written (board `net: switching`).
  const [held, setHeld] = useState<Network | null>(null)
  const switchingTo: Network | null = mutation.isPending ? (mutation.variables ?? null) : held
  // A switch reloads the page. A plan that signs several transactions must not be cut in half by it.
  const locked = useAnyPlanRunning()
  const choose = useCallback(
    (next: Network) => {
      if (next === network || mutation.isPending || held || locked) return
      const run = () => {
        mutation.mutate(next, {
          onError: () => toast.error({ title: "Couldn’t switch network", line: "Nothing changed. Try again." }),
        })
        setHeld(null)
      }
      const hold = devHold("network")
      if (hold) {
        setHeld(next)
        setTimeout(run, hold)
      } else {
        run()
      }
    },
    [network, mutation, held, locked]
  )
  return { network, switchingTo, locked, choose }
}

/** Desktop network chip (h40) with the network menu under it. */
export function NetworkChip() {
  const { network, switchingTo, locked, choose } = useNetworkSwitch()
  return (
    <Menu>
      <MenuTrigger asChild>
        <button
          type="button"
          aria-label={`Network: ${NETWORK_LABEL[network]}`}
          className="flex h-10 flex-none items-center gap-2 rounded-fu-pill bg-fu-chip px-4 text-fu-14 font-semibold text-fu-text hover:bg-fu-hover data-[state=open]:bg-fu-hover"
        >
          <NetworkDot network={network} />
          {NETWORK_LABEL[network]}
        </button>
      </MenuTrigger>
      <MenuContent width={300} align="start" aria-label="Network" className="flex flex-col gap-1">
        <span className="px-3 pb-1 pt-2 text-fu-13 font-semibold text-fu-text-2">Network</span>
        <MenuRadioGroup value={network} onValueChange={(v) => choose(v as Network)} className="flex flex-col gap-1">
          {NETWORKS.map((n) => (
            <MenuRadioItem
              key={n.id}
              value={n.id}
              leading={<NetworkDot network={n.id} />}
              description={n.chain}
              className="h-14"
              data-no-ring=""
              disabled={locked && n.id !== network}
              onSelect={(e) => {
                // A switch reloads the page: keep the menu open and show "Switching" on the row.
                if (n.id !== network) e.preventDefault()
              }}
              busy={
                switchingTo === n.id ? (
                  // The check slot is 18px wide: this wrapper grows to the left, so "Switching" stays inside the row.
                  <span className="flex w-full justify-end">
                    <span className="flex flex-none items-center gap-2 whitespace-nowrap text-fu-13 font-semibold text-fu-text-2">
                      <Spinner size={16} />
                      Switching
                    </span>
                  </span>
                ) : undefined
              }
            >
              {n.name}
            </MenuRadioItem>
          ))}
        </MenuRadioGroup>
        <p className="m-0 px-3 pb-2 pt-1 text-fu-13 leading-5 text-fu-text-2">Switching reloads the page.</p>
      </MenuContent>
    </Menu>
  )
}

