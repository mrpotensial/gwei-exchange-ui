"use client"

import * as React from "react"
import { Drawer } from "vaul"
import * as VisuallyHidden from "@radix-ui/react-visually-hidden"
import { cn } from "../lib/cn"
import { layerClass } from "./layer"
import { IconButton } from "./button"
import { IconClose } from "./icons"

export interface SheetProps {
  open?: boolean
  onOpenChange?: (open: boolean) => void
  /** Required name: the title of the sheet (20/28/700). Hidden visually when `hideTitle` is set. */
  title: React.ReactNode
  hideTitle?: boolean
  /** Sub line, 14px grey. */
  description?: React.ReactNode
  /** Close button in the header row (44px chip circle). Default true. */
  showClose?: boolean
  /** Replace the default title row. The grabber stays. */
  header?: React.ReactNode
  /** Drag down or tap the scrim to close. Default true. Set false while an order submits. */
  dismissible?: boolean
  /** Fill the screen height up to 94% (token select). Default false: the sheet is as tall as its content. */
  tall?: boolean
  /** Space between grabber, title row and body: 8 (default, 36 boards) or 16 (32 boards, for example the Network sheet). */
  gap?: 8 | 16
  trigger?: React.ReactNode
  /** Runs when focus moves into the sheet on open. Call `event.preventDefault()` to place focus yourself. */
  onOpenAutoFocus?: (event: Event) => void
  /** Runs when the sheet closes and focus returns to the trigger. Call `event.preventDefault()` to place focus yourself. */
  onCloseAutoFocus?: (event: Event) => void
  className?: string
  children?: React.ReactNode
}

/**
 * Mobile bottom sheet (DESIGN-SYSTEM 3.8): scrim `--scrim-sheet`, r28 top corners, `--panel` fill,
 * 36 x 5 grabber, padding `8 16 34` (the 34 is the home indicator: `max(34px, safe-area)`).
 * Built on vaul: drag to close, focus trap, Esc.
 */
export function Sheet({
  open,
  onOpenChange,
  title,
  hideTitle,
  description,
  showClose = true,
  header,
  dismissible = true,
  tall = false,
  gap = 8,
  trigger,
  onOpenAutoFocus,
  onCloseAutoFocus,
  className,
  children,
}: SheetProps) {
  // `autoFocus` makes vaul let Radix move focus into the sheet on open (the first control, the Close button). Without it
  // focus stays on the trigger behind the scrim and Tab walks the page.
  return (
    <Drawer.Root open={open} onOpenChange={onOpenChange} dismissible={dismissible} autoFocus>
      {trigger && <Drawer.Trigger asChild>{trigger}</Drawer.Trigger>}
      <Drawer.Portal>
        <Drawer.Overlay className={cn(layerClass, "fixed inset-0 z-fu-scrim bg-fu-scrim-sheet")} />
        <Drawer.Content
          onOpenAutoFocus={onOpenAutoFocus}
          onCloseAutoFocus={onCloseAutoFocus}
          className={cn(
            layerClass,
            "fixed inset-x-0 bottom-0 z-fu-sheet flex flex-col rounded-t-[28px] bg-fu-panel px-4 pt-2 text-fu-text outline-none",
            tall ? "h-[94dvh]" : "max-h-[94dvh]",
            className
          )}
          style={{ paddingBottom: "max(34px, env(safe-area-inset-bottom))" }}
        >
          <div aria-hidden="true" className={cn("mx-auto h-[5px] w-9 flex-none rounded-[3px] bg-fu-text opacity-30", gap === 16 ? "mb-4" : "mb-2")} />
          {header ?? (
            <div className="flex h-11 flex-none items-center justify-between gap-3">
              <div className="min-w-0">
                {hideTitle ? (
                  <VisuallyHidden.Root>
                    <Drawer.Title>{title}</Drawer.Title>
                  </VisuallyHidden.Root>
                ) : (
                  <Drawer.Title className="m-0 truncate text-fu-20 font-bold text-fu-text">{title}</Drawer.Title>
                )}
              </div>
              {showClose && (
                <Drawer.Close asChild>
                  <IconButton aria-label="Close" size={44} tone="chip">
                    <IconClose size={20} />
                  </IconButton>
                </Drawer.Close>
              )}
            </div>
          )}
          {header && (
            <VisuallyHidden.Root>
              <Drawer.Title>{title}</Drawer.Title>
            </VisuallyHidden.Root>
          )}
          {description ? (
            <Drawer.Description className="m-0 text-fu-14 text-fu-text-2">{description}</Drawer.Description>
          ) : (
            <VisuallyHidden.Root>
              <Drawer.Description>{typeof title === "string" ? title : "Sheet"}</Drawer.Description>
            </VisuallyHidden.Root>
          )}
          <div className={cn("flex min-h-0 flex-1 flex-col gap-2", gap === 16 ? "pt-4" : "pt-2")}>{children}</div>
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  )
}

export const SheetClose = Drawer.Close
