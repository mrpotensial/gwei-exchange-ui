import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "../lib/cn"
import { formatPct, signOf, MISSING, MINUS, type NumLike } from "../lib/format"

// Chip -------------------------------------------------------------------------------------------

const chipVariants = cva(
  "inline-flex flex-none items-center justify-center gap-1.5 whitespace-nowrap rounded-fu-pill text-fu-13 font-semibold",
  {
    variants: {
      variant: {
        /** Info chip: grey fill, h28 ("Test tokens"). */
        info: "h-7 bg-fu-chip px-3 text-fu-text",
        /** Compact chip: h24, muted text ("Example data", "Testnet"). */
        outline: "h-6 bg-fu-chip px-[13px] text-fu-text-2",
        /** Selected chip. */
        solid: "h-7 bg-fu-hover px-3 text-fu-text",
      },
      interactive: { true: "cursor-pointer", false: "" },
    },
    compoundVariants: [
      { variant: ["info", "outline"], interactive: true, className: "hover:bg-fu-hover" },
    ],
    defaultVariants: { variant: "info", interactive: false },
  }
)

export interface ChipProps
  extends React.HTMLAttributes<HTMLElement>,
    Omit<VariantProps<typeof chipVariants>, "interactive"> {
  /** Use the child (a button or a link) as the chip. */
  asChild?: boolean
}

/** Small rounded label. With `asChild` and a button or link it gets the hover fill. */
export const Chip = React.forwardRef<HTMLElement, ChipProps>(function Chip(
  { asChild, variant, className, ...props },
  ref
) {
  const Comp: React.ElementType = asChild ? Slot : "span"
  return <Comp ref={ref} className={cn(chipVariants({ variant, interactive: !!asChild }), className)} {...props} />
})

// Badge ------------------------------------------------------------------------------------------

const SHIELD = "M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6z"

export type TokenBadgeKind = "verified" | "known" | "unknown"

const TOKEN_BADGES: Record<TokenBadgeKind, { label: string; path: string; className: string }> = {
  verified: { label: "Verified", path: SHIELD + "M9 12l2 2 4-4", className: "bg-fu-chip text-fu-text" },
  known: { label: "Known", path: SHIELD, className: "bg-fu-chip text-fu-text-2" },
  unknown: { label: "Unknown", path: SHIELD + "M12 8.5v4M12 15.5h.01", className: "bg-transparent text-fu-text-2" },
}

export type BadgeProps = React.HTMLAttributes<HTMLSpanElement> &
  (
    | {
        /** The "Verified", "Known" or "Unknown" label on a token row. */
        kind: TokenBadgeKind
        count?: never
      }
    | {
        kind?: undefined
        /** Filter count badge: white 16px pill on a 44px button (`top-0 right-0`). */
        count: number | string
      }
  )

export function Badge({ kind, count, className, children, ...rest }: BadgeProps) {
  if (kind) {
    const b = TOKEN_BADGES[kind]
    return (
      <span
        className={cn("inline-flex h-[22px] items-center gap-1 rounded-fu-pill pl-1.5 pr-2 text-fu-13 font-semibold", b.className, className)}
        {...rest}
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d={b.path} />
        </svg>
        {children ?? b.label}
      </span>
    )
  }
  return (
    <span
      className={cn(
        "inline-flex h-4 min-w-4 items-center justify-center rounded-fu-pill bg-fu-text px-1 text-fu-13 font-bold leading-4 text-fu-ink",
        className
      )}
      {...rest}
    >
      {count}
    </span>
  )
}

// ChangeBadge and ChangeText ---------------------------------------------------------------------

export type Direction = "up" | "down" | "flat" | "none"

/** Direction of a percent value. A value that rounds to 0.00 is flat. A missing value is none. */
export function directionOf(value: NumLike, decimals = 2): Direction {
  const txt = formatPct(value, { decimals })
  if (txt === MISSING) return "none"
  // formatPct writes no sign when the value rounds to zero.
  if (!txt.startsWith("+") && !txt.startsWith(MINUS)) return "flat"
  return signOf(value) > 0 ? "up" : "down"
}

const ARROW_UP = "M12 19V5M6 11l6-6 6 6"
const ARROW_DOWN = "M12 5v14M6 13l6 6 6-6"
const DASH = "M6 12h12"

const changeBadgeVariants = cva("inline-flex flex-none items-center whitespace-nowrap rounded-fu-pill font-semibold", {
  variants: {
    size: {
      /** Mobile row badge: h20, px8, gap 2. */
      sm: "h-5 gap-0.5 px-2 text-fu-13",
      /** Desktop badge: h24, px8, gap 4. */
      md: "h-6 gap-1 px-2 text-fu-13",
      /** Mobile pair header badge: h24, 14/600. */
      lg: "h-6 gap-1 px-2 text-fu-14",
    },
    dir: {
      up: "bg-fu-up-fill text-fu-up",
      down: "bg-fu-down-fill text-fu-down",
      flat: "bg-fu-chip text-fu-text-2",
      none: "text-fu-text-2",
    },
  },
  defaultVariants: { size: "md", dir: "flat" },
})

export interface ChangeBadgeProps extends Omit<React.HTMLAttributes<HTMLSpanElement>, "children"> {
  /** Percent value: 1.64 means +1.64%. */
  value: NumLike
  size?: "sm" | "md" | "lg"
  /** Force the neutral look (stablecoins show a flat "0.00%"). */
  neutral?: boolean
  decimals?: number
}

/**
 * Tinted 24h change badge: 12% fill, direction colour, 12px arrow, sign. Flat is neutral with a
 * dash. A missing value shows U+2013 in grey with no fill.
 */
export function ChangeBadge({ value, size = "md", neutral, decimals = 2, className, ...rest }: ChangeBadgeProps) {
  const dir = neutral && directionOf(value, decimals) !== "none" ? "flat" : directionOf(value, decimals)
  const text = formatPct(value, { decimals })
  return (
    <span className={cn(changeBadgeVariants({ size, dir }), className)} {...rest}>
      {dir !== "none" && (
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d={dir === "up" ? ARROW_UP : dir === "down" ? ARROW_DOWN : DASH} />
        </svg>
      )}
      {text}
    </span>
  )
}

export interface ChangeTextProps extends Omit<React.HTMLAttributes<HTMLSpanElement>, "children"> {
  value: NumLike
  decimals?: number
  /** Show a 12px arrow before the text (recent trades, order book). */
  arrow?: boolean
}

/** Percent change as plain text in the direction colour: "+1.64%" green, "−2.82%" red, "0.00%" grey. */
export function ChangeText({ value, decimals = 2, arrow = false, className, ...rest }: ChangeTextProps) {
  const dir = directionOf(value, decimals)
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 font-semibold",
        dir === "up" && "text-fu-up",
        dir === "down" && "text-fu-down",
        (dir === "flat" || dir === "none") && "text-fu-text-2",
        className
      )}
      {...rest}
    >
      {arrow && dir !== "none" && dir !== "flat" && (
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d={dir === "up" ? ARROW_UP : ARROW_DOWN} />
        </svg>
      )}
      {formatPct(value, { decimals })}
    </span>
  )
}
