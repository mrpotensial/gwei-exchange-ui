import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "../lib/cn"

// Panel ------------------------------------------------------------------------------------------

const panelVariants = cva("rounded-fu-panel bg-fu-panel", {
  variants: {
    /** Panel padding: 16 ticket, chart and account; 20 net worth and history; 24 Settings, Login, Lite card. */
    padding: { none: "", 2: "p-2", 3: "p-3", 4: "p-4", 5: "p-5", 6: "p-6" },
  },
  defaultVariants: { padding: 4 },
})

export interface PanelProps extends React.HTMLAttributes<HTMLElement>, VariantProps<typeof panelVariants> {
  asChild?: boolean
  /** Render as another element, for example `section` with an aria-label. Default `div`. */
  as?: "div" | "section" | "aside" | "article" | "header" | "footer" | "nav" | "main"
}

/** Floating panel: r20, `--panel` fill, no border, no shadow. Panels sit on the ground with an 8px gap. */
export const Panel = React.forwardRef<HTMLDivElement, PanelProps>(function Panel(
  { asChild, as: As = "div", padding, className, ...props },
  ref
) {
  const Comp: React.ElementType = asChild ? Slot : As
  return <Comp ref={ref} className={cn(panelVariants({ padding }), className)} {...props} />
})

// Card and Well ----------------------------------------------------------------------------------

const cardVariants = cva("rounded-fu-block bg-fu-panel", {
  variants: {
    padding: { none: "", sm: "px-4 py-3", md: "p-4", lg: "p-6" },
    /** Hover fill for a card that is a link or a button. */
    interactive: { true: "hover:bg-fu-hover", false: "" },
  },
  defaultVariants: { padding: "sm", interactive: false },
})

export interface CardProps extends React.HTMLAttributes<HTMLElement>, VariantProps<typeof cardVariants> {
  /** @deprecated Cards share the panel fill. */
  tone?: "raised" | "hover" | "panel" | null
  asChild?: boolean
  as?: "div" | "section" | "article" | "li" | "dl"
}

/** Card on the page: r14, `--panel` fill. */
export const Card = React.forwardRef<HTMLDivElement, CardProps>(function Card(
  { asChild, as: As = "div", padding, interactive, tone: _tone, className, ...props },
  ref
) {
  const Comp: React.ElementType = asChild ? Slot : As
  return <Comp ref={ref} className={cn(cardVariants({ padding, interactive }), className)} {...props} />
})

export interface WellProps extends React.HTMLAttributes<HTMLDivElement> {
  /** Draw the white inset ring when anything inside has focus. Default true: amount wells need it. */
  focusRing?: boolean
}

/** Amount well shell: r14, `--chip`, padding 8 16 16. The white inset ring shows on `:focus-within`. */
export const Well = React.forwardRef<HTMLDivElement, WellProps>(function Well(
  { focusRing = true, className, ...props },
  ref
) {
  return (
    <div
      ref={ref}
      className={cn("rounded-fu-block bg-fu-chip px-4 pb-4 pt-2", focusRing && "fu-well", className)}
      {...props}
    />
  )
})

// Divider, Kbd -----------------------------------------------------------------------------------

export interface DividerProps extends React.HTMLAttributes<HTMLDivElement> {
  orientation?: "horizontal" | "vertical"
  /** `strong` is the stat divider (`--line-strong`). Default is the card divider (`--line`). */
  strong?: boolean
}

/** 1px hairline. There is no divider between panels. */
export function Divider({ orientation = "horizontal", strong, className, ...props }: DividerProps) {
  return (
    <div
      role="separator"
      aria-orientation={orientation}
      className={cn(
        "flex-none",
        strong ? "bg-fu-line-strong" : "bg-fu-line",
        orientation === "horizontal" ? "h-px w-full" : "h-full w-px",
        className
      )}
      {...props}
    />
  )
}

/** Key hint: 24px circle on `--chip-faint`, 13/600 grey ("/" in the search field). */
export function Kbd({ className, children, ...props }: React.HTMLAttributes<HTMLElement>) {
  return (
    <kbd
      className={cn(
        "inline-flex h-6 min-w-6 flex-none items-center justify-center rounded-fu-pill bg-fu-hover px-1 font-[inherit] text-fu-13 font-semibold text-fu-text-2",
        className
      )}
      {...props}
    >
      {children}
    </kbd>
  )
}

// Details rows -----------------------------------------------------------------------------------

/** List of label and value rows (the quote details). Use `dl` semantics. */
export function DetailsList({ className, ...props }: React.HTMLAttributes<HTMLDListElement>) {
  return <dl className={cn("m-0 flex flex-col", className)} {...props} />
}

export interface DetailRowProps extends React.HTMLAttributes<HTMLDivElement> {
  label: React.ReactNode
  /** The value, weight 600. */
  children?: React.ReactNode
  /** Highlighted row (price impact above 1%): a divider, r8, bleeds 8px each side. */
  highlight?: boolean
}

/** Row: label grey on the left, value 600 on the right. h20 on desktop, h28 and 14px on mobile. */
export function DetailRow({ label, children, highlight, className, ...props }: DetailRowProps) {
  return (
    <div
      className={cn(
        "flex h-7 items-center justify-between gap-3 text-fu-14 lg:h-5 lg:text-fu-13",
        highlight && "-mx-2 rounded-fu-sm px-2 shadow-[inset_0_1px_var(--line-strong)]",
        className
      )}
      {...props}
    >
      <dt className="m-0 font-normal text-fu-text-2">{label}</dt>
      <dd className="m-0 text-right font-semibold text-fu-text">{children}</dd>
    </div>
  )
}
