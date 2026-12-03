"use client"

import * as React from "react"
import * as DialogPrimitive from "@radix-ui/react-dialog"
import * as VisuallyHidden from "@radix-ui/react-visually-hidden"
import { cn } from "../lib/cn"
import { layerClass } from "./layer"
import { IconButton } from "./button"
import { IconClose } from "./icons"

export const DialogTrigger = DialogPrimitive.Trigger
export const DialogClose = DialogPrimitive.Close

export interface DialogProps {
  open?: boolean
  onOpenChange?: (open: boolean) => void
  defaultOpen?: boolean
  /** Required name. Hidden visually when `hideTitle` is set (the search dialog has no title). */
  title: React.ReactNode
  hideTitle?: boolean
  /** Sub line under the title: 14/20 grey. */
  description?: React.ReactNode
  /** Width in px. Login 440, search 520, pair select 560. Default 440. */
  width?: number
  /** `center` (default) or `top`: 44px from the top edge (search). */
  placement?: "center" | "top"
  /** @deprecated Both dialog tones use the panel fill. */
  tone?: "panel" | "raised"
  /** Padding in px. Default 24. */
  padding?: number
  /** Close button at the top right. Default true. */
  showClose?: boolean
  /** Shadow of the dialog. Search uses `dialog`. Default none (flat). */
  elevated?: boolean
  /** The trigger element, if the dialog opens from a button. */
  trigger?: React.ReactNode
  className?: string
  children?: React.ReactNode
  onOpenAutoFocus?: (event: Event) => void
  onCloseAutoFocus?: (event: Event) => void
  /** Return false from this to block Esc and outside clicks (an order is submitting). */
  dismissible?: boolean
}

/**
 * Desktop dialog (DESIGN-SYSTEM 3.8): scrim `--scrim-dialog`, r20 panel, padding 24, title 22/28/700.
 * Radix traps focus, closes on Esc and outside click, and returns focus to the trigger.
 * On mobile use `Sheet`, or `ResponsiveModal` to get both.
 */
export function Dialog({
  open,
  onOpenChange,
  defaultOpen,
  title,
  hideTitle,
  description,
  width = 440,
  placement = "center",
  padding = 24,
  showClose = true,
  elevated = false,
  trigger,
  className,
  children,
  onOpenAutoFocus,
  onCloseAutoFocus,
  dismissible = true,
}: DialogProps) {
  const titleNode = (
    <DialogPrimitive.Title className="m-0 text-fu-22 font-bold text-fu-text">{title}</DialogPrimitive.Title>
  )
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange} defaultOpen={defaultOpen}>
      {trigger && <DialogPrimitive.Trigger asChild>{trigger}</DialogPrimitive.Trigger>}
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className={cn(layerClass, "fu-overlay fixed inset-0 z-fu-top bg-fu-scrim-dialog")} />
        <div
          className={cn(
            layerClass,
            "pointer-events-none fixed inset-0 z-fu-top-2 flex justify-center p-4",
            placement === "top" ? "items-start pt-11" : "items-center"
          )}
        >
          <DialogPrimitive.Content
            onOpenAutoFocus={onOpenAutoFocus}
            onCloseAutoFocus={onCloseAutoFocus}
            onEscapeKeyDown={dismissible ? undefined : (e) => e.preventDefault()}
            onPointerDownOutside={dismissible ? undefined : (e) => e.preventDefault()}
            onInteractOutside={dismissible ? undefined : (e) => e.preventDefault()}
            className={cn(
              "fu-dialog pointer-events-auto flex max-h-full max-w-full flex-col gap-4 overflow-y-auto rounded-fu-panel bg-fu-panel text-fu-text",
              elevated && "shadow-fu-dialog",
              className
            )}
            style={{ width, padding }}
          >
            {!hideTitle || showClose ? (
              <div className="flex items-start justify-between gap-4">
                <div className="flex min-w-0 flex-col gap-1">
                  {hideTitle ? <VisuallyHidden.Root>{titleNode}</VisuallyHidden.Root> : titleNode}
                  {description ? (
                    <DialogPrimitive.Description className="m-0 text-fu-14 text-fu-text-2">{description}</DialogPrimitive.Description>
                  ) : (
                    <VisuallyHidden.Root>
                      <DialogPrimitive.Description>{typeof title === "string" ? title : "Dialog"}</DialogPrimitive.Description>
                    </VisuallyHidden.Root>
                  )}
                </div>
                {showClose && (
                  <DialogPrimitive.Close asChild>
                    <IconButton aria-label="Close" size={40} tone="chip">
                      <IconClose size={20} />
                    </IconButton>
                  </DialogPrimitive.Close>
                )}
              </div>
            ) : null}
            {children}
          </DialogPrimitive.Content>
        </div>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}
