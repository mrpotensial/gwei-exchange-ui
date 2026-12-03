"use client"

/**
 * `AlertBell({ pair })`: the chart bell with the create panel (N-Alerts-Create, N-Alerts-Permission and their mobile boards).
 * Desktop: a 32px bell in the chart toolbar. It opens the panel in a 360px popover under the bell. The bell stays pressed while it is open.
 * Mobile: a 44px chip in the chart header. It opens the panel in a bottom sheet.
 * Logged out: the bell opens the login ("alert" reason). Alerts service off: nothing renders.
 */
import { useId, useState } from "react"

import { isEnabled, useIsLoggedIn, type PairRef } from "@/fusion/data"
import { cn } from "@/fusion/lib/cn"
import { useIsDesktop } from "@/fusion/lib/useIsDesktop"
import { openLogin } from "@/fusion/state/overlays"
import { IconBell, Popover, PopoverContent, PopoverTrigger, Sheet } from "@/fusion/ui"
import { GlyphToastBell } from "./glyphs"
import { COPY } from "./model"
import { AlertForm, AlertHeader } from "./panel"

const BELL_LABEL = COPY.create

function DesktopBell({ pair }: { pair: PairRef }) {
  const [open, setOpen] = useState(false)
  const loggedIn = useIsLoggedIn()
  const titleId = useId()
  return (
    <Popover open={open} onOpenChange={(next) => (next && !loggedIn ? openLogin({ reason: "alert" }) : setOpen(next))}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={BELL_LABEL}
          aria-haspopup="dialog"
          aria-expanded={open}
          className={cn(
            "flex h-8 w-8 flex-none items-center justify-center rounded-fu-pill border-0 p-0",
            open ? "bg-fu-hover text-fu-text" : "bg-transparent text-fu-text-2 hover:bg-fu-chip hover:text-fu-text"
          )}
        >
          <IconBell size={18} />
        </button>
      </PopoverTrigger>
      <PopoverContent width={360} padding={16} align="end" sideOffset={8} aria-labelledby={titleId} className="bg-fu-panel text-left">
        <div className="flex flex-col gap-3">
          <AlertHeader pair={pair} layout="desktop" titleId={titleId} onClose={() => setOpen(false)} />
          <AlertForm pair={pair} layout="desktop" onCreated={() => setOpen(false)} />
        </div>
      </PopoverContent>
    </Popover>
  )
}

function MobileBell({ pair }: { pair: PairRef }) {
  const [open, setOpen] = useState(false)
  const loggedIn = useIsLoggedIn()
  const titleId = useId()
  return (
    <>
      <button
        type="button"
        aria-label={BELL_LABEL}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => (loggedIn ? setOpen(true) : openLogin({ reason: "alert" }))}
        className="flex h-8 w-8 flex-none items-center justify-center rounded-fu-pill border-0 bg-transparent p-0 text-fu-text-2 hover:text-fu-text"
      >
        <GlyphToastBell size={18} />
      </button>
      <Sheet open={open} onOpenChange={setOpen} title={COPY.title} hideTitle header={<AlertHeader pair={pair} layout="mobile" titleId={titleId} onClose={() => setOpen(false)} />}>
        <div className="mt-1 min-h-0 flex-1 overflow-y-auto">
          <AlertForm pair={pair} layout="mobile" onCreated={() => setOpen(false)} />
        </div>
      </Sheet>
    </>
  )
}

export function AlertBell({ pair }: { pair: PairRef }) {
  const desktop = useIsDesktop()
  if (!isEnabled("alerts")) return null
  return desktop ? <DesktopBell pair={pair} /> : <MobileBell pair={pair} />
}
