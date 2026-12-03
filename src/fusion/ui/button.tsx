import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "../lib/cn"
import { Spinner } from "./spinner"

/**
 * Buttons (DESIGN-SYSTEM 3.1). One amber `primary` button in a view. A disabled or busy button
 * keeps focus (`aria-disabled`) and ignores clicks.
 *
 * Sizes by height: xs 28, sm 32, md 40, lg 44, xl 48, 2xl 52, 3xl 56. `cta` is the order ticket
 * button: 56 / 18 / 800 on mobile, 48 / 16 / 700 from 1024px.
 */
export const buttonVariants = cva(
  "inline-flex flex-none select-none items-center justify-center gap-2 whitespace-nowrap rounded-fu-pill border-0 text-center",
  {
    variants: {
      variant: {
        primary: "bg-fu-amber font-bold text-fu-ink hover:bg-fu-amber-hover",
        secondary: "bg-fu-chip font-semibold text-fu-text hover:bg-fu-hover",
        ghost: "bg-transparent font-semibold text-fu-text-2 hover:bg-fu-hover hover:text-fu-text",
        /** Chip fill with a bold label. */
        pill: "bg-fu-chip font-bold text-fu-text hover:bg-fu-hover",
        /** Light pill (`#F5F5F7` on ink): the confirm button of a small dialog. */
        light: "bg-fu-text font-bold text-fu-ink hover:bg-fu-brand-white-hover",
        /** White third-party brand button (Google, Apple). */
        brand: "bg-fu-brand-white font-semibold text-fu-brand-white-ink hover:bg-fu-brand-white-hover",
        /** Red label on no fill: remove, disconnect. Red is for errors and risk. */
        "danger-text": "bg-transparent font-semibold text-fu-down hover:bg-fu-hover",
        /** Circle with an icon. Use IconButton for the sized, labelled version. */
        icon: "aspect-square bg-transparent px-0 font-semibold text-fu-text-2 hover:bg-fu-hover hover:text-fu-text",
      },
      size: {
        xs: "h-7 px-3 text-fu-13",
        sm: "h-8 px-4 text-fu-13",
        md: "h-10 px-4 text-fu-14",
        lg: "h-11 px-5 text-fu-15",
        xl: "h-12 px-5 text-fu-16",
        "2xl": "h-[52px] px-6 text-fu-16",
        "3xl": "h-14 px-6 text-fu-18",
        cta: "h-14 px-6 text-fu-18 font-extrabold lg:h-12 lg:text-fu-16 lg:font-bold",
      },
      fullWidth: { true: "w-full", false: "" },
      inactive: { true: "", false: "" },
    },
    compoundVariants: [
      { size: ["2xl", "3xl"], className: "font-extrabold" },
      { variant: "primary", size: "md", className: "px-6" },
      // Disabled primary: the chip fill and the secondary text colour, same size and weight.
      {
        variant: "primary",
        inactive: true,
        className: "cursor-not-allowed bg-fu-chip text-fu-text-2 hover:bg-fu-chip",
      },
      {
        variant: ["secondary", "ghost", "pill", "light", "brand", "danger-text", "icon"],
        inactive: true,
        className: "cursor-default opacity-40",
      },
    ],
    defaultVariants: { variant: "secondary", size: "md", fullWidth: false, inactive: false },
  }
)

export interface ButtonProps
  extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "disabled">,
    Omit<VariantProps<typeof buttonVariants>, "inactive"> {
  /** Render the child element (a Link) with the button style. */
  asChild?: boolean
  /** Shows a spinner before the label and ignores clicks. */
  loading?: boolean
  /** Looks disabled, ignores clicks and stays focusable. */
  disabled?: boolean
  /** Icon before the label. */
  leadingIcon?: React.ReactNode
  /** Icon after the label. */
  trailingIcon?: React.ReactNode
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    asChild = false,
    variant,
    size,
    fullWidth,
    loading = false,
    disabled = false,
    leadingIcon,
    trailingIcon,
    className,
    children,
    onClick,
    type,
    ...props
  },
  ref
) {
  const inactive = disabled || loading
  const classes = cn(buttonVariants({ variant, size, fullWidth, inactive }), className)
  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (inactive) {
      e.preventDefault()
      e.stopPropagation()
      return
    }
    onClick?.(e)
  }
  const shared = {
    ref,
    className: classes,
    "aria-disabled": inactive || undefined,
    "aria-busy": loading || undefined,
    "data-disabled": inactive ? "" : undefined,
    onClick: handleClick,
    ...props,
  }

  if (asChild) {
    return (
      <Slot {...shared}>
        {children as React.ReactElement}
      </Slot>
    )
  }
  return (
    <button type={type ?? "button"} {...shared}>
      {loading ? <Spinner size={16} /> : leadingIcon}
      {children}
      {trailingIcon}
    </button>
  )
})

// IconButton -----------------------------------------------------------------------------------

export const iconButtonVariants = cva(
  "inline-flex flex-none items-center justify-center rounded-fu-pill border-0 p-0 hover:bg-fu-hover",
  {
    variants: {
      size: {
        24: "h-6 w-6",
        28: "h-7 w-7",
        32: "h-8 w-8",
        40: "h-10 w-10",
        44: "h-11 w-11",
        56: "h-14 w-14",
      },
      tone: {
        /** No fill: toolbar, close, copy. */
        ghost: "bg-transparent text-fu-text-2 hover:text-fu-text",
        /** Chip fill: page and mobile header buttons. */
        chip: "bg-fu-chip text-fu-text",
        /** Chip fill: the flip button, avatar buttons. */
        solid: "bg-fu-chip text-fu-text",
        /** Chip fill: the mobile flip button on the ground. */
        raised: "bg-fu-chip text-fu-text",
        /** Amber fill: the one primary action (Withdraw circle on a funded wallet). */
        amber: "bg-fu-amber text-fu-ink hover:bg-fu-amber-hover",
      },
      inactive: { true: "cursor-default opacity-40", false: "" },
    },
    defaultVariants: { size: 40, tone: "ghost", inactive: false },
  }
)

export interface IconButtonProps
  extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "disabled" | "aria-label">,
    Omit<VariantProps<typeof iconButtonVariants>, "inactive"> {
  /** Required: every icon button has a name. */
  "aria-label": string
  asChild?: boolean
  disabled?: boolean
  loading?: boolean
}

/**
 * Circle icon button. Sizes 24 (inline copy), 28 (tiny toolbar), 32 (panel toolbar), 40 (top bar),
 * 44 (mobile), 56 (mobile Portfolio action). Pass an icon of 14 to 20px as the child.
 */
export const IconButton = React.forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { asChild = false, size, tone, disabled = false, loading = false, className, children, onClick, type, ...props },
  ref
) {
  const inactive = disabled || loading
  const classes = cn(iconButtonVariants({ size, tone, inactive }), className)
  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (inactive) {
      e.preventDefault()
      e.stopPropagation()
      return
    }
    onClick?.(e)
  }
  const shared = {
    ref,
    className: classes,
    "aria-disabled": inactive || undefined,
    "aria-busy": loading || undefined,
    onClick: handleClick,
    ...props,
  }
  if (asChild) return <Slot {...shared}>{children as React.ReactElement}</Slot>
  return (
    <button type={type ?? "button"} {...shared}>
      {loading ? <Spinner size={14} /> : children}
    </button>
  )
})

// Link text ------------------------------------------------------------------------------------

export interface TextLinkProps extends React.AnchorHTMLAttributes<HTMLAnchorElement> {
  asChild?: boolean
  /** Underline colour. `muted` is the toast and impact link colour (`#6B6E80`). */
  tone?: "default" | "muted"
}

/** Underlined text link: 3px offset, hover turns the underline white (DESIGN-SYSTEM 3.1). */
export const TextLink = React.forwardRef<HTMLAnchorElement, TextLinkProps>(function TextLink(
  { asChild, tone = "default", className, ...props },
  ref
) {
  const Comp = asChild ? Slot : "a"
  return (
    <Comp
      ref={ref}
      className={cn(
        "font-semibold text-fu-text underline decoration-1 underline-offset-[3px] hover:decoration-fu-text",
        tone === "muted" ? "decoration-fu-bar-2" : "decoration-[rgba(245,245,247,0.4)]",
        className
      )}
      {...props}
    />
  )
})

/** Button that looks like a TextLink: "Use market rate", "Adjust", "Slippage". */
export const LinkButton = React.forwardRef<HTMLButtonElement, React.ButtonHTMLAttributes<HTMLButtonElement> & { tone?: "default" | "muted" }>(
  function LinkButton({ tone = "default", className, type, ...props }, ref) {
    return (
      <button
        ref={ref}
        type={type ?? "button"}
        className={cn(
          "inline p-0 font-semibold text-fu-text underline decoration-1 underline-offset-[3px] hover:decoration-fu-text",
          tone === "muted" ? "decoration-fu-bar-2" : "decoration-[rgba(245,245,247,0.4)]",
          className
        )}
        {...props}
      />
    )
  }
)
