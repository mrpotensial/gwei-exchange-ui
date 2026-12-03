"use client"

/**
 * Small stores that let other parts of the app talk to the ticket without props.
 *
 *   useTicketLocked()       true while an order submits. The Trade section locks its Lite/Pro switch and pair switch with it.
 *   openSlippagePopover()   opens the slippage popover of the desktop ticket (toast links and "Adjust" call it).
 */
import { create } from "zustand"

interface LockState {
  locked: boolean
  setLocked: (locked: boolean) => void
}

export const useTicketLockStore = create<LockState>((set) => ({ locked: false, setLocked: (locked) => set({ locked }) }))

/** True while a market order or a limit order submits (the ticket shows "Quote locked" or the placing strip). */
export function useTicketLocked(): boolean {
  return useTicketLockStore((s) => s.locked)
}

interface BridgeState {
  slippageOpen: boolean
  /** The popover opened from "Adjust": the "Max price impact" field gets the ring. */
  slippageFocusImpact: boolean
  setSlippageOpen: (open: boolean) => void
}

export const useTicketBridge = create<BridgeState>((set) => ({
  slippageOpen: false,
  slippageFocusImpact: false,
  setSlippageOpen: (slippageOpen) => set({ slippageOpen }),
}))

export function openSlippagePopover(focusImpact = false): void {
  useTicketBridge.setState({ slippageOpen: true, slippageFocusImpact: focusImpact })
}
