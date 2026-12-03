import * as React from "react"
import { cva } from "class-variance-authority"
import { cn } from "../lib/cn"

export interface SegmentedOption<T extends string = string> {
  value: T
  label: React.ReactNode
  icon?: React.ReactNode
  disabled?: boolean
  /** Accessible name when the label is an icon. */
  ariaLabel?: string
  /** Selected colour. `up` is the Buy tab, `down` is the Sell tab. Default neutral. */
  tone?: "up" | "down"
}

const trackVariants = cva("inline-flex flex-none items-center rounded-fu-pill bg-fu-chip", {
  variants: {
    size: {
      /** Track h32, 2px inset, items h28. Lite / Pro, 4H / 1D, MON / USD. */
      sm: "h-8 gap-0.5 p-0.5",
      /** Track h40, 4px inset, items h32. Buy / Sell side tabs. */
      md: "h-10 gap-0.5 p-1",
      /** Mobile track h44, no inset, items h44. Mode switches in a header row (Lite / Pro). */
      mobile: "h-11 gap-0 p-0",
      /** Mobile track h40, 4px inset, items h32 with a 44px tap area. Toggles inside a form, card or sheet (Buy / Sell). */
      "mobile-sm": "h-10 gap-0.5 p-1",
    },
    stretch: { true: "flex w-full", false: "" },
  },
  defaultVariants: { size: "sm", stretch: false },
})

const itemVariants = cva(
  "inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-fu-pill border-0 font-semibold disabled:cursor-default disabled:opacity-40",
  {
    variants: {
      size: {
        sm: "h-7 px-3 text-fu-14",
        md: "h-8 px-3 text-fu-14 font-bold",
        mobile: "h-11 px-3.5 text-fu-15",
        // The ::before box reaches 6px above and below the 32px item, so the tap area is 44px.
        "mobile-sm": "relative h-8 px-3 text-fu-14 before:absolute before:inset-x-0 before:-inset-y-1.5 before:content-['']",
      },
      stretch: { true: "flex-1", false: "" },
    },
    defaultVariants: { size: "sm", stretch: false },
  }
)

export interface SegmentedProps<T extends string = string> {
  value: T
  onValueChange: (value: T) => void
  options: ReadonlyArray<SegmentedOption<T>>
  /** Accessible name of the group. */
  "aria-label": string
  size?: "sm" | "md" | "mobile" | "mobile-sm"
  /** Items share the width equally. */
  stretch?: boolean
  /** `group` gives buttons with aria-pressed. `tablist` gives role tab with aria-selected. */
  semantics?: "group" | "tablist"
  /** Locked controls (quote locked while an order submits). */
  disabled?: boolean
  className?: string
  itemClassName?: string
}

/**
 * Segmented control (DESIGN-SYSTEM 3.3). Selected: `--hover` fill and `--text`. Unselected: grey,
 * hover uses the hover fill. Buy and Sell options take `tone` for the green and red fills.
 */
export function Segmented<T extends string = string>({
  value,
  onValueChange,
  options,
  size = "sm",
  stretch = false,
  semantics = "group",
  disabled = false,
  className,
  itemClassName,
  ...aria
}: SegmentedProps<T>) {
  const isTabs = semantics === "tablist"
  const refs = React.useRef<Array<HTMLButtonElement | null>>([])

  const onKeyDown = (e: React.KeyboardEvent, index: number) => {
    if (!isTabs) return
    const enabled = options.map((o, i) => (o.disabled ? -1 : i)).filter((i) => i >= 0)
    const pos = enabled.indexOf(index)
    let next = -1
    if (e.key === "ArrowRight" || e.key === "ArrowDown") next = enabled[(pos + 1) % enabled.length]
    else if (e.key === "ArrowLeft" || e.key === "ArrowUp") next = enabled[(pos - 1 + enabled.length) % enabled.length]
    else if (e.key === "Home") next = enabled[0]
    else if (e.key === "End") next = enabled[enabled.length - 1]
    if (next >= 0) {
      e.preventDefault()
      refs.current[next]?.focus()
      onValueChange(options[next].value)
    }
  }

  return (
    <div
      role={isTabs ? "tablist" : "group"}
      aria-label={aria["aria-label"]}
      className={cn(trackVariants({ size, stretch }), className)}
    >
      {options.map((o, i) => {
        const selected = o.value === value
        return (
          <button
            key={o.value}
            ref={(el) => {
              refs.current[i] = el
            }}
            type="button"
            role={isTabs ? "tab" : undefined}
            aria-selected={isTabs ? selected : undefined}
            aria-pressed={isTabs ? undefined : selected}
            aria-label={o.ariaLabel}
            tabIndex={isTabs && !selected ? -1 : undefined}
            disabled={disabled || o.disabled}
            onClick={() => onValueChange(o.value)}
            onKeyDown={(e) => onKeyDown(e, i)}
            className={cn(
              itemVariants({ size, stretch }),
              selected
                ? o.tone === "up"
                  ? "bg-fu-up-fill text-fu-up"
                  : o.tone === "down"
                    ? "bg-fu-down-fill text-fu-down"
                    : "bg-fu-hover text-fu-text"
                : "bg-transparent text-fu-text-2 hover:text-fu-text",
              selected && "font-bold",
              itemClassName
            )}
          >
            {o.icon}
            {o.label}
          </button>
        )
      })}
    </div>
  )
}
