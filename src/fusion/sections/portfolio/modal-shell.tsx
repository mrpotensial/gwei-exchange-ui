"use client"

/**
 * The shell of the wallet dialogs: a desktop dialog (520px) and a mobile bottom sheet. Both draw the header the boards draw:
 * an optional back button, the title and the close button. The body is the same on both.
 */
import * as DialogPrimitive from "@radix-ui/react-dialog"
import * as VisuallyHidden from "@radix-ui/react-visually-hidden"
import { useEffect, useRef, type ReactNode } from "react"

import { cn } from "@/fusion/lib/cn"
import { useIsDesktop } from "@/fusion/lib/useIsDesktop"
import { IconButton, IconChevronLeft, IconClose, Sheet, layerClass } from "@/fusion/ui"

export interface ModalShellProps {
  /** Heading text. */
  title: string
  /** Line under the title (Deposit). Desktop and mobile show it under the title row. */
  description?: string
  /** Shows the back button before the title (the review step). */
  onBack?: () => void
  backLabel?: string
  onClose: () => void
  closeLabel?: string
  /** Called with the dialog content when it opens, so a field can take the focus on desktop. */
  onOpenAutoFocus?: (event: Event) => void
  children: ReactNode
}

function Header({ title, onBack, backLabel = "Back to amount", onClose, closeLabel = "Close", size, titleClass, asDialogTitle }: ModalShellProps & { size: 40 | 44; titleClass: string; asDialogTitle?: boolean }) {
  return (
    <div className="flex flex-none items-center justify-between gap-2">
      <div className="flex min-w-0 items-center gap-2">
        {onBack && (
          <IconButton aria-label={backLabel} size={size} tone="chip" onClick={onBack}>
            <IconChevronLeft size={20} />
          </IconButton>
        )}
        {asDialogTitle ? (
          <DialogPrimitive.Title className={cn("m-0 truncate font-bold", titleClass)}>{title}</DialogPrimitive.Title>
        ) : (
          <span className={cn("m-0 truncate font-bold", titleClass)}>{title}</span>
        )}
      </div>
      <IconButton aria-label={closeLabel} size={size} tone="chip" onClick={onClose}>
        <IconClose size={20} />
      </IconButton>
    </div>
  )
}

/**
 * Remembers the control that was focused when the dialog mounted (the Deposit or Withdraw button) and gives the focus back
 * when it unmounts. The shell host mounts the dialog without a trigger, so Radix and vaul have nothing to return to.
 */
function useRestoreFocus() {
  const opener = useRef<HTMLElement | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  if (opener.current === null && typeof document !== "undefined") {
    const active = document.activeElement
    if (active instanceof HTMLElement && active !== document.body) opener.current = active
  }
  useEffect(() => {
    // A development remount runs the cleanup once and the effect again at once: the timer is cancelled then.
    if (timer.current) clearTimeout(timer.current)
    return () => {
      const el = opener.current
      timer.current = setTimeout(() => {
        if (el && el.isConnected) el.focus({ preventScroll: true })
      }, 0)
    }
  }, [])
  return () => opener.current
}

/** The dialog (from 1024px) or the sheet (below). It is open while it is mounted. */
export function ModalShell(props: ModalShellProps) {
  const desktop = useIsDesktop()
  const getOpener = useRestoreFocus()
  const { title, description, onClose, children, onOpenAutoFocus } = props
  if (!desktop) {
    return (
      <Sheet
        open
        onOpenChange={(open) => !open && onClose()}
        title={title}
        description={description}
        showClose={false}
        header={
          <div className="-mt-2 flex h-14 flex-none items-center">
            <div className="min-w-0 flex-1">
              <Header {...props} size={44} titleClass="text-fu-22 leading-7" />
            </div>
          </div>
        }
      >
        <div className="-mt-2 flex flex-col gap-2">{children}</div>
      </Sheet>
    )
  }
  return (
    <DialogPrimitive.Root open onOpenChange={(open) => !open && onClose()}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className={cn(layerClass, "fu-overlay fixed inset-0 z-fu-top bg-fu-scrim-dialog")} />
        <div className={cn(layerClass, "pointer-events-none fixed inset-0 z-fu-top-2 flex items-center justify-center p-4")}>
          <DialogPrimitive.Content
            onOpenAutoFocus={onOpenAutoFocus}
            onCloseAutoFocus={(event) => {
              event.preventDefault()
              getOpener()?.focus({ preventScroll: true })
            }}
            className="fu-dialog pointer-events-auto flex max-h-full w-[520px] max-w-full flex-col gap-4 overflow-y-auto rounded-fu-panel bg-fu-panel p-6 text-fu-text shadow-fu-dialog"
          >
            <div className="flex flex-none flex-col gap-1">
              <Header {...props} size={40} titleClass="text-fu-20 leading-7" asDialogTitle />
              {description ? (
                <DialogPrimitive.Description className="m-0 text-fu-14 leading-5 text-fu-text-2">{description}</DialogPrimitive.Description>
              ) : (
                <VisuallyHidden.Root>
                  <DialogPrimitive.Description>{title}</DialogPrimitive.Description>
                </VisuallyHidden.Root>
              )}
            </div>
            {children}
          </DialogPrimitive.Content>
        </div>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}
