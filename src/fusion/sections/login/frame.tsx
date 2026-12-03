"use client"

/**
 * One frame for every overlay of the login family: a 440px dialog from 1024px and a bottom sheet below it (boards G-Login,
 * G-Login-Mobile, N-Account-Welcome, N-Global-LoggedOut). The header is the same in both: title, optional line, close.
 */
import { useLayoutEffect, useRef, type ReactNode } from "react"

import { useIsDesktop } from "../../lib/useIsDesktop"
import { cn } from "../../lib/cn"
import { Dialog, IconButton, IconClose, Sheet } from "../../ui"

/** Focus the overlay itself, not its first button: the boards show no focus ring when a dialog opens. */
function focusFrame(event: Event) {
  event.preventDefault()
  const el = (event.currentTarget ?? event.target) as HTMLElement | null
  if (!el || typeof el.focus !== "function") return
  el.setAttribute("data-no-ring", "")
  el.style.outline = "none"
  el.focus({ preventScroll: true })
}

/**
 * The mobile sheet (vaul) does not move focus into itself, so the page behind keeps it and Tab leaves the sheet.
 * This mark sits inside the sheet body; on mount it focuses the sheet like `focusFrame` does for the dialog.
 * (Remove it when the shared Sheet takes an `onOpenAutoFocus` option.)
 */
function SheetFocus() {
  const ref = useRef<HTMLSpanElement>(null)
  useLayoutEffect(() => {
    const sheet = ref.current?.closest<HTMLElement>('[role="dialog"]')
    if (!sheet) return
    if (sheet.contains(document.activeElement) && document.activeElement !== sheet) return
    sheet.setAttribute("data-no-ring", "")
    sheet.style.outline = "none"
    if (!sheet.hasAttribute("tabindex")) sheet.tabIndex = -1
    sheet.focus({ preventScroll: true })
  }, [])
  return <span ref={ref} hidden aria-hidden="true" />
}

export interface OverlayFrameProps {
  title: string
  /** The grey line under the title. */
  sub?: ReactNode
  onClose: () => void
  /** Space between the blocks on desktop: 16 (login) or 20 (welcome, session ended). */
  gap?: 16 | 20
  /** Mobile title size: 22 (login) or 24 (welcome, session ended). The close button is 40 or 44 with it. */
  mobileTitle?: 22 | 24
  /** Esc, a tap outside and a drag down close the overlay. Default true. */
  dismissible?: boolean
  children: ReactNode
}

/**
 * The kit always renders a description for the dialog and the sheet. With none given it repeats the title, so a screen
 * reader says the same words twice. This line is read in its place when the header has no visible line. It differs from the title.
 */
const SR_HINTS: Record<string, string> = {
  "Log in or sign up": "Choose a way to log in or sign up to Gwei Exchange.",
  "Welcome back": "Choose how to log back in to Gwei Exchange.",
  "Check your email": "Enter the 6-digit code from your email.",
  "Setting up your account": "Your account is being created. This takes a few seconds.",
  "Your account is ready": "Your account and wallet are ready.",
}

export function OverlayFrame({ title, sub, onClose, gap = 16, mobileTitle = 22, dismissible = true, children }: OverlayFrameProps) {
  const desktop = useIsDesktop()
  const hint = SR_HINTS[title] ?? "Dialog"
  const description = sub ? sub : <span className="sr-only">{hint}</span>
  if (desktop) {
    return (
      <Dialog open onOpenChange={(open) => !open && onClose()} title={title} description={description} width={440} dismissible={dismissible} onOpenAutoFocus={focusFrame} className={cn(gap === 20 ? "gap-5" : "gap-4")}>
        {children}
      </Dialog>
    )
  }
  const big = mobileTitle === 24
  return (
    <Sheet
      open
      onOpenChange={(open) => !open && onClose()}
      title={title}
      description={<span className="sr-only">{typeof sub === "string" && sub ? `${hint} ${sub}` : hint}</span>}
      gap={16}
      dismissible={dismissible}
      header={
        <div className="flex flex-none items-start justify-between gap-4">
          <div className="flex min-w-0 flex-col gap-1">
            <h2 aria-hidden="true" className={cn("m-0 font-bold tracking-[-0.01em] text-fu-text", big ? "text-fu-24 leading-8" : "text-fu-22")}>
              {title}
            </h2>
            {sub ? <p aria-hidden="true" className="m-0 text-fu-14 text-fu-text-2">{sub}</p> : null}
          </div>
          <IconButton aria-label="Close" size={big ? 44 : 40} tone="chip" onClick={onClose}>
            <IconClose size={20} />
          </IconButton>
        </div>
      }
    >
      <SheetFocus />
      <div className="-mx-4 flex min-h-0 flex-col gap-4 overflow-y-auto overflow-x-hidden px-4">{children}</div>
    </Sheet>
  )
}
