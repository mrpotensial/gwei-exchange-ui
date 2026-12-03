"use client"

/**
 * Small parts that several Settings blocks share. They follow G-Settings (desktop) and G-Settings-Mobile.
 */
import { useEffect, useRef, useState, type ReactNode } from "react"

import { cn } from "@/fusion/lib/cn"
import { IconCheck, Spinner, copyText } from "@/fusion/ui"
import { GlyphAlertCircle, GlyphCopy, GlyphLock } from "./glyphs"
import { COPIED_LABEL, COPIED_MS, COPY_LABEL, type Layout } from "./model"

/** The ring behind a moving spinner arc (the boards use 25% of the text colour). */
export const RING = "color-mix(in srgb, var(--text) 25%, transparent)"

/** A section with a heading (18/24 bold) and one grey line (13/20). Padding 24 on desktop, 16 on mobile. */
export function SectionPanel({
  id,
  title,
  subtitle,
  layout,
  className,
  children,
}: {
  id: string
  title: string
  subtitle?: ReactNode
  layout: Layout
  className?: string
  children: ReactNode
}) {
  return (
    <section id={`settings-${id}`} aria-labelledby={`h-${id}`} className={cn("box-border flex min-h-0 flex-col gap-4 rounded-fu-panel", layout === "desktop" ? "p-6" : "flex-none p-4", className)}>
      <div className="flex flex-none flex-col gap-1">
        <h2 id={`h-${id}`} className="m-0 text-fu-18 font-bold text-fu-text">
          {title}
        </h2>
        {subtitle ? <p className="m-0 text-fu-13 leading-5 text-fu-text-2">{subtitle}</p> : null}
      </div>
      {children}
    </section>
  )
}

/**
 * Scrolls the nearest scrolling ancestor of `el` just enough to show it in full. It never scrolls the page or a hidden-overflow
 * shell (`scrollIntoView` would), so a form that opens at the bottom of a panel comes into reach.
 */
export function revealInScroller(el: HTMLElement | null) {
  if (!el) return
  let box: HTMLElement | null = el.parentElement
  while (box && !/(auto|scroll)/.test(getComputedStyle(box).overflowY)) box = box.parentElement
  if (!box) return
  const a = el.getBoundingClientRect()
  const b = box.getBoundingClientRect()
  if (a.bottom > b.bottom) box.scrollTop += Math.min(a.bottom - b.bottom, Math.max(0, a.top - b.top))
  else if (a.top < b.top) box.scrollTop -= b.top - a.top
}

/** An inline error: red text with a circle icon (14/20). The text is the board copy. */
export function ErrorLine({ children, id, className }: { children: ReactNode; id?: string; className?: string }) {
  return (
    <div id={id} role="alert" className={cn("flex items-start gap-2 text-fu-14 text-fu-down", className)}>
      <span className="flex flex-none pt-px">
        <GlyphAlertCircle size={18} />
      </span>
      <span>{children}</span>
    </div>
  )
}

/** The radio mark of the tiles: a white disc with a check when selected, a 2px ring when not. A spinner while it switches. */
export function RadioMark({ checked, busy = false }: { checked: boolean; busy?: boolean }) {
  if (busy) {
    return (
      <span className="flex h-6 w-6 flex-none items-center justify-center text-fu-text">
        <Spinner size={18} ring={RING} />
      </span>
    )
  }
  return checked ? (
    <span aria-hidden="true" className="flex h-6 w-6 flex-none items-center justify-center rounded-fu-round bg-fu-text text-fu-ink">
      <IconCheck size={16} strokeWidth={2.25} />
    </span>
  ) : (
    <span aria-hidden="true" className="box-border h-6 w-6 flex-none rounded-fu-round border-2 border-solid border-fu-radio-ring" />
  )
}

/** The "Copy" chip. The label reads "Copied" for 1.6 s after a copy. `size` md is 44px (profile card), sm is 32px (Active wallet). */
export function CopyChip({ value, label, size = "md" }: { value: string; label: string; size?: "md" | "sm" }) {
  const [copied, setCopied] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current)
    },
    []
  )
  const onClick = async () => {
    if (!value) return
    const ok = await copyText(value)
    if (!ok) return
    setCopied(true)
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => setCopied(false), COPIED_MS)
  }
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className={cn(
        "flex flex-none cursor-pointer items-center gap-2 rounded-fu-pill border-0 bg-fu-chip font-semibold text-fu-text hover:bg-fu-hover",
        size === "md" ? "h-11 pl-3 pr-4 text-fu-14" : "h-8 pl-2 pr-3 text-fu-13"
      )}
    >
      {copied ? <IconCheck size={18} strokeWidth={1.75} /> : <GlyphCopy size={18} />}
      <span aria-live="polite">{copied ? COPIED_LABEL : COPY_LABEL}</span>
    </button>
  )
}

/** The Turnkey secure field's lock icon and caption while the frame loads. */
export function SecureFramePlaceholder({ caption }: { caption: string }) {
  return (
    <div className="pointer-events-none absolute inset-0.5 flex flex-col items-center justify-center gap-2 px-4 text-center text-fu-text-2">
      <GlyphLock size={28} />
      <span className="text-fu-14 font-semibold">{caption}</span>
    </div>
  )
}

/**
 * The area of the Turnkey secure frame. The adapter mounts the frame in `containerRef` (a live iframe, or the mock frame).
 * The secret shows only inside it: it never reaches React state. `ready` turns off the placeholder.
 */
export function SecureFrame({
  mode,
  height,
  ready,
  containerRef,
  className,
}: {
  mode: "paste" | "show"
  height: number | string
  ready: boolean
  containerRef: React.RefObject<HTMLDivElement | null>
  className?: string
}) {
  const caption = mode === "paste" ? "Turnkey secure frame: paste here" : "Turnkey secure frame: shown here"
  return (
    <div
      role="group"
      aria-label={caption}
      className={cn("relative box-border flex-none overflow-hidden rounded-fu-block bg-fu-chip", className)}
      style={{ height }}
    >
      {!ready && <SecureFramePlaceholder caption={caption} />}
      <div ref={containerRef} data-secure-frame={mode} className="absolute inset-0.5 [&>iframe]:h-full [&>iframe]:w-full [&>iframe]:border-0" />
    </div>
  )
}

/** A pill button for the dialogs: `secondary` is the chip fill, `light` the white confirm, `amber` the one primary. */
export const PILL = "flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-fu-pill border-0 whitespace-nowrap"

/** The in-progress pill of a busy dialog ("Importing", "Removing", "Disconnecting"). */
export function BusyPill({ children, size }: { children: ReactNode; size: 48 | 52 }) {
  return (
    <div role="status" aria-live="polite" className={cn("flex flex-1 items-center justify-center gap-2 rounded-fu-pill bg-fu-chip text-fu-16 font-bold text-fu-text", size === 48 ? "h-12" : "h-[52px]")}>
      <Spinner size={18} ring={RING} />
      {children}
    </div>
  )
}
