"use client"

import * as React from "react"
import * as TooltipPrimitive from "@radix-ui/react-tooltip"
import { cn } from "../lib/cn"
import { layerClass } from "./layer"

export const TooltipProvider = TooltipPrimitive.Provider

export interface TooltipProps {
  /** The tooltip text: "Copied". */
  content: React.ReactNode
  children: React.ReactElement
  side?: "top" | "right" | "bottom" | "left"
  align?: "start" | "center" | "end"
  /** Open at once (the "Copied" confirmation). */
  open?: boolean
  /** Delay before it shows, in ms. Default 250. */
  delayDuration?: number
  className?: string
}

/**
 * Tooltip: h24, px8, r8, `--panel` fill, 12/600, shadow. The child is the trigger and keeps its own
 * accessible name: a tooltip adds a description, it never replaces the label of an icon button.
 */
export function Tooltip({ content, children, side = "top", align = "center", open, delayDuration = 250, className }: TooltipProps) {
  return (
    <TooltipPrimitive.Provider delayDuration={delayDuration}>
      <TooltipPrimitive.Root open={open}>
        <TooltipPrimitive.Trigger asChild>{children}</TooltipPrimitive.Trigger>
        <TooltipPrimitive.Portal>
          <TooltipPrimitive.Content
            side={side}
            align={align}
            sideOffset={6}
            collisionPadding={8}
            className={cn(
              layerClass,
              "fu-float z-fu-float max-w-[280px] rounded-fu-sm bg-fu-chip px-2 py-[3px] text-fu-12 font-semibold leading-[18px] text-fu-text shadow-fu-toast",
              className
            )}
          >
            {content}
          </TooltipPrimitive.Content>
        </TooltipPrimitive.Portal>
      </TooltipPrimitive.Root>
    </TooltipPrimitive.Provider>
  )
}
