"use client"

/**
 * The dialog (desktop) and the bottom sheet (mobile) of the Settings overlays: Export wallet, Import wallet, Remove passkey,
 * Disconnect. The boards give each their own title row, so the kit `Dialog` and `Sheet` (fixed title row) are not used.
 * Portaled content carries `layerClass` for the tokens (contract section 11, fact 6).
 */
import * as DialogPrimitive from "@radix-ui/react-dialog"
import { useRef, type ReactNode } from "react"
import { Drawer } from "vaul"

import { cn } from "@/fusion/lib/cn"
import { IconChevronLeft, IconClose, layerClass } from "@/fusion/ui"
import type { Layout } from "./model"

export interface ModalFrameProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  layout: Layout
  /** Dialog width in px (440 for Export and Import, 400 for a confirm). */
  width: number
  /** `alertdialog` for a confirm (Remove passkey, Disconnect). */
  role?: "dialog" | "alertdialog"
  /** `false` while the action runs: Esc, the scrim and a drag do not close it. */
  dismissible?: boolean
  /** Mobile: the sheet fills the screen below 56px (the seed phrase reveal). */
  fullHeight?: boolean
  children: ReactNode
}

/** The scrim, the focus trap and Esc come from Radix (desktop) and vaul (mobile). The title is a `ModalTitle` in `children`. */
export function ModalFrame({ open, onOpenChange, layout, width, role = "dialog", dismissible = true, fullHeight = false, children }: ModalFrameProps) {
  const contentRef = useRef<HTMLDivElement>(null)
  /** The element that had focus when the overlay opened. Radix and vaul have no Trigger here, so we give focus back to it. */
  const openerRef = useRef<HTMLElement | null>(null)
  const onOpenAutoFocus = (e: Event) => {
    // Focus the dialog itself, so no ring shows on the close button when it opens. This also starts the focus trap
    // (vaul turns the open focus off, and Radix traps only after focus has entered the content).
    e.preventDefault()
    const a = document.activeElement
    openerRef.current = a instanceof HTMLElement && a !== document.body ? a : null
    contentRef.current?.focus({ preventScroll: true })
  }
  const onCloseAutoFocus = (e: Event) => {
    const opener = openerRef.current
    openerRef.current = null
    if (opener?.isConnected) {
      e.preventDefault()
      opener.focus({ preventScroll: true })
    }
  }
  // A confirm has a body line that names what happens: let Radix link it. The other overlays have no description.
  const describedBy = role === "alertdialog" ? {} : { "aria-describedby": undefined }
  if (layout === "mobile") {
    return (
      <Drawer.Root open={open} onOpenChange={onOpenChange} dismissible={dismissible}>
        <Drawer.Portal>
          <Drawer.Overlay className={cn(layerClass, "fixed inset-0 z-fu-scrim bg-fu-scrim-sheet")} />
          <Drawer.Content
            ref={contentRef}
            role={role}
            aria-modal="true"
            onOpenAutoFocus={onOpenAutoFocus}
            onCloseAutoFocus={onCloseAutoFocus}
            {...describedBy}
            data-no-ring=""
            className={cn(
              layerClass,
              "fixed inset-x-0 bottom-0 z-fu-sheet flex flex-col gap-4 rounded-t-[28px] bg-fu-panel px-4 pt-2 text-fu-text outline-none",
              fullHeight ? "top-14" : "max-h-[94dvh]"
            )}
            style={{ paddingBottom: "max(34px, env(safe-area-inset-bottom))" }}
          >
            <div aria-hidden="true" className="mx-auto h-[5px] w-9 flex-none rounded-[3px] [background-color:color-mix(in_srgb,var(--text)_30%,transparent)]" />
            {children}
          </Drawer.Content>
        </Drawer.Portal>
      </Drawer.Root>
    )
  }
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className={cn(layerClass, "fu-overlay fixed inset-0 z-fu-top bg-fu-scrim-dialog")} />
        <div className={cn(layerClass, "pointer-events-none fixed inset-0 z-fu-top-2 flex items-center justify-center p-4")}>
          <DialogPrimitive.Content
            ref={contentRef}
            role={role}
            {...describedBy}
            data-no-ring=""
            aria-modal="true"
            onOpenAutoFocus={onOpenAutoFocus}
            onCloseAutoFocus={onCloseAutoFocus}
            onEscapeKeyDown={dismissible ? undefined : (e) => e.preventDefault()}
            onPointerDownOutside={dismissible ? undefined : (e) => e.preventDefault()}
            onInteractOutside={dismissible ? undefined : (e) => e.preventDefault()}
            className="fu-dialog pointer-events-auto box-border flex max-h-full max-w-full flex-col gap-4 overflow-y-auto rounded-fu-panel bg-fu-panel p-6 text-fu-text shadow-fu-dialog outline-none"
            style={{ width }}
          >
            {children}
          </DialogPrimitive.Content>
        </div>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}

/** The title of an overlay. It names the dialog for screen readers. */
export function ModalTitle({ layout, size, children, id }: { layout: Layout; size: "row" | "confirm"; children: ReactNode; id?: string }) {
  const Title = layout === "mobile" ? Drawer.Title : DialogPrimitive.Title
  const cls =
    layout === "mobile"
      ? size === "row"
        ? "m-0 text-[24px] font-bold leading-8 tracking-[-0.01em]"
        : "m-0 text-fu-22 font-bold"
      : "m-0 text-fu-20 font-bold tracking-normal"
  return (
    // Never pass `id={undefined}`: it would replace the id that Radix links to `aria-labelledby`.
    <Title {...(id ? { id } : {})} className={cls}>
      {children}
    </Title>
  )
}

/** The grey line under the title of a confirm (Remove passkey, Disconnect). */
export function ModalBody({ layout, children }: { layout: Layout; children: ReactNode }) {
  const Body = layout === "mobile" ? Drawer.Description : DialogPrimitive.Description
  return <Body className={cn("m-0 text-fu-text-2", layout === "mobile" ? "text-fu-15 leading-[22px]" : "text-fu-14")}>{children}</Body>
}

/** Title row with a close circle (40px desktop, 44px mobile) and an optional back circle before the title (Export reveal on desktop). */
export function ModalHeader({ layout, title, onClose, onBack }: { layout: Layout; title: string; onClose: () => void; onBack?: () => void }) {
  const size = layout === "mobile" ? "h-11 w-11" : "h-10 w-10"
  return (
    <div className={cn("flex flex-none items-center justify-between gap-2", layout === "mobile" ? "min-h-11 gap-4" : "h-10")}>
      <div className="flex min-w-0 items-center gap-2">
        {onBack && (
          <button type="button" aria-label="Back" onClick={onBack} className={cn("flex flex-none cursor-pointer items-center justify-center rounded-fu-round border-0 bg-fu-chip text-fu-text hover:bg-fu-hover", size)}>
            <IconChevronLeft size={20} />
          </button>
        )}
        <ModalTitle layout={layout} size="row">
          {title}
        </ModalTitle>
      </div>
      <button type="button" aria-label="Close" onClick={onClose} className={cn("flex flex-none cursor-pointer items-center justify-center rounded-fu-round border-0 bg-fu-chip text-fu-text hover:bg-fu-hover", size)}>
        <IconClose size={20} />
      </button>
    </div>
  )
}
