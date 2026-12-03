"use client"

import * as React from "react"
import * as PopoverPrimitive from "@radix-ui/react-popover"
import { cn } from "../lib/cn"
import { layerClass } from "./layer"

export const Popover = PopoverPrimitive.Root
export const PopoverTrigger = PopoverPrimitive.Trigger
export const PopoverAnchor = PopoverPrimitive.Anchor
export const PopoverClose = PopoverPrimitive.Close

export interface PopoverContentProps extends React.ComponentPropsWithoutRef<typeof PopoverPrimitive.Content> {
  /** Width in px or any CSS length. */
  width?: number | string
  /** Shadow: `menu` (account menu) or `pop` (market picker). Default `pop`. */
  elevation?: "menu" | "pop"
  /** Padding in px. Default 8. Slippage uses 20. */
  padding?: number
}

/** Popover surface: r20, `--panel`, padding 8, shadow. Esc and outside click close it. */
export const PopoverContent = React.forwardRef<React.ElementRef<typeof PopoverPrimitive.Content>, PopoverContentProps>(
  function PopoverContent({ className, width, elevation = "pop", padding = 8, sideOffset = 8, align = "end", style, ...props }, ref) {
    return (
      <PopoverPrimitive.Portal>
        <PopoverPrimitive.Content
          ref={ref}
          sideOffset={sideOffset}
          align={align}
          collisionPadding={8}
          className={cn(
            layerClass,
            "fu-float z-fu-float max-w-[calc(100vw-16px)] rounded-fu-panel bg-fu-panel text-fu-text outline-none",
            elevation === "menu" ? "shadow-fu-menu" : "shadow-fu-pop",
            className
          )}
          style={{ width, padding, ...style }}
          {...props}
        />
      </PopoverPrimitive.Portal>
    )
  }
)
