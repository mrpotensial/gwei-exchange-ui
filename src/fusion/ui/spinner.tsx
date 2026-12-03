import * as React from "react"
import { cn } from "../lib/cn"

export interface SpinnerProps extends React.HTMLAttributes<HTMLSpanElement> {
  /** Diameter in px. Boards use 14 (switch knob, progress step), 16 (default), 20 (toast icon). */
  size?: number
  /** `light` is the default ring on dark surfaces. `ink` is for an amber surface. */
  tone?: "light" | "ink"
  /** Ring colour behind the moving arc. Default `var(--hover)`. */
  ring?: string
}

/**
 * Spinner (DESIGN-SYSTEM 3.10): 2px ring, top arc in the text colour, 0.8s linear.
 * It stops under `prefers-reduced-motion` and shows the static ring.
 */
export function Spinner({ size = 16, tone = "light", ring, className, style, ...rest }: SpinnerProps) {
  const isInk = tone === "ink"
  return (
    <span
      aria-hidden="true"
      className={cn("fu-spin box-border inline-block flex-none rounded-fu-round border-2", className)}
      style={{
        width: size,
        height: size,
        borderColor: ring ?? (isInk ? "rgba(8,8,14,0.2)" : "var(--hover)"),
        borderTopColor: isInk ? "var(--ink)" : "var(--text)",
        ...style,
      }}
      {...rest}
    />
  )
}
