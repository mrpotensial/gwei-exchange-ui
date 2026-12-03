"use client"

/**
 * Containers for the global overlays. The kit `Dialog` and `Sheet` fix the title row and the paddings; the global boards
 * (presets, slippage, install, update) have their own, so these two frames take the same Radix and vaul parts with the
 * board values. Portaled content carries `layerClass` for the tokens (contract section 11, fact 6).
 */
import * as DialogPrimitive from "@radix-ui/react-dialog"
import * as VisuallyHidden from "@radix-ui/react-visually-hidden"
import { useRef, useState, type CSSProperties, type ReactNode } from "react"
import { Drawer } from "vaul"

import { cn } from "@/fusion/lib/cn"
import { IconClose, layerClass } from "@/fusion/ui"

/**
 * Focus goes back to the control that opened the overlay. The status-bar preset chip is not a Radix trigger, so Radix has nothing
 * to return to. The frames mount when the overlay opens, so the focused element at first render is the opener.
 */
function useReturnFocus() {
  const [opener] = useState<Element | null>(() => (typeof document === "undefined" ? null : document.activeElement))
  return (event: Event) => {
    if (opener instanceof HTMLElement && opener !== document.body && opener.isConnected) {
      event.preventDefault()
      opener.focus({ preventScroll: true })
    }
  }
}

export interface DialogFrameProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Accessible name. Always set. The visible heading is part of `children`. */
  label: string
  width: number
  /** `center` or `bottom`: the install dialog sits 56px above the bottom edge (N-Global-PWA). */
  placement?: "center" | "bottom"
  padding?: number
  className?: string
  style?: CSSProperties
  elevated?: boolean
  children: ReactNode
  /** `children` holds a `FrameTitle` that names the dialog. Then `label` is not repeated as a hidden title. */
  hasTitle?: boolean
}

/** A modal dialog: scrim `--scrim-dialog`, radius 20, panel fill, focus trap, Esc and outside click close it. */
export function DialogFrame({ open, onOpenChange, label, width, placement = "center", padding = 24, className, style, elevated = false, children, hasTitle = false }: DialogFrameProps) {
  const contentRef = useRef<HTMLDivElement>(null)
  const returnFocus = useReturnFocus()
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className={cn(layerClass, "fu-overlay fixed inset-0 z-fu-top bg-fu-scrim-dialog")} />
        <div className={cn(layerClass, "pointer-events-none fixed inset-0 z-fu-top-2 flex justify-center p-4", placement === "bottom" ? "items-end pb-14" : "items-center")}>
          <DialogPrimitive.Content
            aria-describedby={undefined}
            // Focus the dialog itself, not the first control: no ring on the close button when the dialog opens.
            ref={contentRef}
            data-no-ring=""
            onOpenAutoFocus={(e) => {
              e.preventDefault()
              contentRef.current?.focus({ preventScroll: true })
            }}
            onCloseAutoFocus={returnFocus}
            className={cn("fu-dialog pointer-events-auto relative box-border flex outline-none max-h-full max-w-full flex-col overflow-y-auto rounded-fu-panel bg-fu-panel text-fu-text", elevated && "shadow-fu-dialog", className)}
            style={{ width, padding, ...style }}
          >
            {!hasTitle && (
              <VisuallyHidden.Root>
                <DialogPrimitive.Title>{label}</DialogPrimitive.Title>
              </VisuallyHidden.Root>
            )}
            {children}
          </DialogPrimitive.Content>
        </div>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}

/** The title of a `DialogFrame` with `hasTitle`. Style it with the board type. */
export const FrameTitle = DialogPrimitive.Title

export interface SheetFrameProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  label: string
  /** Space between the grabber, the header and the blocks, in px. */
  gap?: number
  /** Horizontal padding in px (16 for slippage, 24 for install). */
  padX?: number
  className?: string
  children: ReactNode
  /** The sheet renders its own Radix title inside `children` (`Drawer.Title`). Then `label` is not repeated. */
  hasTitle?: boolean
}

/**
 * Mobile bottom sheet with the board values: scrim `--scrim-sheet`, radius 28 on top, panel fill, 36 x 5 grabber, padding
 * `8 X 34` (the 34 is the home indicator). vaul gives drag to close, the focus trap and Esc.
 */
export function SheetFrame({ open, onOpenChange, label, gap = 20, padX = 16, className, children, hasTitle = false }: SheetFrameProps) {
  const returnFocus = useReturnFocus()
  return (
    <Drawer.Root open={open} onOpenChange={onOpenChange} autoFocus>
      <Drawer.Portal>
        <Drawer.Overlay className={cn(layerClass, "fixed inset-0 z-fu-scrim bg-fu-scrim-sheet")} />
        <Drawer.Content
          aria-describedby={undefined}
          data-no-ring=""
          onCloseAutoFocus={returnFocus}
          className={cn(layerClass, "fixed inset-x-0 bottom-0 z-fu-sheet flex max-h-[94dvh] flex-col rounded-t-[28px] bg-fu-panel pt-2 text-fu-text outline-none", className)}
          style={{ paddingLeft: padX, paddingRight: padX, paddingBottom: "max(34px, env(safe-area-inset-bottom))", rowGap: gap }}
        >
          <div aria-hidden="true" className="mx-auto h-[5px] w-9 flex-none rounded-[3px] bg-fu-text opacity-30" />
          {!hasTitle && (
            <VisuallyHidden.Root>
              <Drawer.Title>{label}</Drawer.Title>
            </VisuallyHidden.Root>
          )}
          {children}
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  )
}

export const SheetTitle = Drawer.Title
export const SheetCloseTrigger = Drawer.Close

/** Round close button of a frame. 32px (desktop dialogs) or 40, 44 (mobile). Closes the dialog or sheet it sits in. */
export function CloseCircle({ size, sheet = false, className, onClick }: { size: 32 | 40 | 44; sheet?: boolean; className?: string; onClick?: () => void }) {
  const Close = sheet ? Drawer.Close : DialogPrimitive.Close
  return (
    <Close asChild>
      <button
        type="button"
        aria-label="Close"
        onClick={onClick}
        className={cn(
          "flex flex-none cursor-pointer items-center justify-center rounded-fu-round border-0 bg-fu-chip text-fu-text-2 hover:bg-fu-hover",
          size === 32 ? "h-8 w-8" : size === 40 ? "h-10 w-10" : "h-11 w-11",
          className
        )}
      >
        <IconClose size={size === 44 ? 20 : 18} />
      </button>
    </Close>
  )
}
