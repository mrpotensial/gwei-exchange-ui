"use client"

import * as React from "react"
import { cn } from "../lib/cn"
import { IconButton, type IconButtonProps } from "./button"
import { IconCheck, IconCopy } from "./icons"

/** Copy text to the clipboard. Falls back to a hidden textarea where the async API is missing. */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
    // fall through to the legacy path
  }
  try {
    const ta = document.createElement("textarea")
    ta.value = text
    ta.setAttribute("readonly", "")
    ta.style.position = "fixed"
    ta.style.opacity = "0"
    document.body.appendChild(ta)
    ta.select()
    const ok = document.execCommand("copy")
    document.body.removeChild(ta)
    return ok
  } catch {
    return false
  }
}

export interface CopyButtonProps extends Omit<IconButtonProps, "aria-label" | "onClick" | "children" | "size"> {
  /** The text to copy: an address. */
  value: string
  /** Accessible name. Default "Copy address". */
  label?: string
  /** Button size in px. Default 24 (inline copy). */
  size?: IconButtonProps["size"]
  /** Icon size. Default 14. */
  iconSize?: number
  /** How long the check and the "Copied" tooltip stay, in ms. Default 1500. */
  resetMs?: number
  onCopied?: () => void
}

/** Ghost icon button that copies, shows a check and a "Copied" tooltip (h24, px8, r8, `--panel`, 12/600). */
export function CopyButton({ value, label = "Copy address", size = 24, iconSize = 14, resetMs = 1500, onCopied, className, ...props }: CopyButtonProps) {
  const [copied, setCopied] = React.useState(false)
  const timer = React.useRef<ReturnType<typeof setTimeout> | null>(null)
  React.useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current)
    },
    []
  )
  const onClick = async () => {
    const ok = await copyText(value)
    if (!ok) return
    setCopied(true)
    onCopied?.()
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => setCopied(false), resetMs)
  }
  return (
    <span className="relative inline-flex flex-none">
      <IconButton aria-label={label} size={size} tone="ghost" onClick={onClick} className={className} {...props}>
        {copied ? <IconCheck size={iconSize} className="text-fu-text" /> : <IconCopy size={iconSize} />}
      </IconButton>
      <span
        role="status"
        className={cn(
          "pointer-events-none absolute bottom-full left-1/2 z-fu-float mb-1.5 -translate-x-1/2 whitespace-nowrap rounded-fu-sm bg-fu-chip px-2 text-fu-12 font-semibold leading-6 text-fu-text shadow-fu-toast",
          copied ? "block" : "hidden"
        )}
      >
        {copied ? "Copied" : ""}
      </span>
    </span>
  )
}
