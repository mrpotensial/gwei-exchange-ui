"use client"

import * as React from "react"
import * as SwitchPrimitive from "@radix-ui/react-switch"
import { cn } from "../lib/cn"
import { Spinner } from "./spinner"

export interface SwitchProps
  extends Omit<React.ComponentPropsWithoutRef<typeof SwitchPrimitive.Root>, "children"> {
  /** The knob holds a 14px spinner and the switch ignores input (a transaction is running). */
  busy?: boolean
  /** Opacity 0.4 and not-allowed cursor (collateral backs a loan). */
  locked?: boolean
}

/**
 * Switch (DESIGN-SYSTEM 3.3): 44 x 28, knob 24. On: `--bar-1` track, ink knob. Off: chip track,
 * grey knob. Pass `aria-labelledby` or `aria-label`.
 */
export const Switch = React.forwardRef<React.ElementRef<typeof SwitchPrimitive.Root>, SwitchProps>(function Switch(
  { busy = false, locked = false, disabled, className, ...props },
  ref
) {
  return (
    <SwitchPrimitive.Root
      ref={ref}
      disabled={disabled || locked || busy}
      aria-busy={busy || undefined}
      className={cn(
        "inline-flex h-7 w-11 flex-none items-center rounded-fu-pill border-0 p-0.5",
        "bg-fu-chip data-[state=checked]:bg-fu-bar-1",
        locked && "cursor-not-allowed opacity-40",
        className
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb
        className={cn(
          "fu-switch-knob pointer-events-none flex h-6 w-6 items-center justify-center rounded-fu-round",
          "bg-fu-text-2 data-[state=checked]:bg-fu-ink",
          "translate-x-0 transition-transform duration-150 ease-out data-[state=checked]:translate-x-4"
        )}
      >
        {busy && <Spinner size={14} ring="var(--line-strong)" />}
      </SwitchPrimitive.Thumb>
    </SwitchPrimitive.Root>
  )
})
