"use client"

import * as React from "react"
import Jazzicon, { jsNumberForAddress } from "react-jazzicon"
import { cn } from "../lib/cn"
import { monogram } from "../lib/format"
import { IconChevronDown, IconLock } from "./icons"

// TokenIcon --------------------------------------------------------------------------------------

export interface TokenIconProps extends Omit<React.HTMLAttributes<HTMLSpanElement>, "children"> {
  /** Logo URL from the data layer. Without a URL, or when it fails to load, the monogram shows. */
  src?: string | null
  /** Symbol (or name) for the monogram: "WMON" gives "WM". */
  symbol: string
  /** Diameter: 20, 24, 28, 32, 36, 40, 44 on the boards. Default 32. */
  size?: number
  /** Monogram text colour. `strong` is the Markets desktop row. Default grey. */
  monogramTone?: "muted" | "strong"
}

/** Circular token logo with a monogram fallback (1 to 2 letters). */
export function TokenIcon({ src, symbol, size = 32, monogramTone = "muted", className, style, ...rest }: TokenIconProps) {
  const [failed, setFailed] = React.useState<string | null>(null)
  const show = Boolean(src) && failed !== src
  const box: React.CSSProperties = { width: size, height: size, ...style }
  if (show) {
    return (
      <span className={cn("block flex-none overflow-hidden rounded-fu-round bg-fu-hover", className)} style={box} {...rest}>
        {/* A plain img: logos come from many hosts and are not optimised. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={src as string}
          alt=""
          width={size}
          height={size}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          className="block h-full w-full object-cover"
          onError={() => setFailed(src as string)}
        />
      </span>
    )
  }
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex flex-none select-none items-center justify-center rounded-fu-round bg-fu-hover font-bold",
        monogramTone === "strong" ? "text-fu-text" : "text-fu-text-2",
        className
      )}
      style={{ ...box, fontSize: Math.max(9, Math.round(size * 0.4)) }}
      {...rest}
    >
      {monogram(symbol)}
    </span>
  )
}

// PairIcon ---------------------------------------------------------------------------------------

export interface PairIconProps {
  base: { symbol: string; src?: string | null }
  quote?: { symbol: string; src?: string | null }
  size?: number
  /**
   * Draw the quote logo overlapped behind the base logo. No board draws this, so it is off by
   * default: the pair icon is the base token logo only.
   */
  overlap?: boolean
  className?: string
}

/** The icon of a trading pair: the base token logo (36 in the pair header). */
export function PairIcon({ base, quote, size = 36, overlap = false, className }: PairIconProps) {
  if (!overlap || !quote) return <TokenIcon src={base.src} symbol={base.symbol} size={size} className={className} />
  const small = Math.round(size * 0.72)
  return (
    <span className={cn("relative flex-none", className)} style={{ width: size + small / 2, height: size }}>
      <TokenIcon src={base.src} symbol={base.symbol} size={size} className="absolute left-0 top-0" />
      <TokenIcon
        src={quote.src}
        symbol={quote.symbol}
        size={small}
        className="absolute bottom-0 right-0 ring-2 ring-[var(--panel)]"
      />
    </span>
  )
}

// TokenChip --------------------------------------------------------------------------------------

export interface TokenChipProps extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "children"> {
  symbol: string
  src?: string | null
  /** `sm`: h36, logo 24 (desktop ticket). `lg`: h44, logo 28 (mobile). */
  size?: "sm" | "lg"
  /** @deprecated Both token chip tones use the chip fill. */
  tone?: "hover" | "chip"
  /** Locked to this token: a lock replaces the chevron and the chip is not a button. */
  locked?: boolean
}

/** Token chooser pill: logo, symbol, chevron. Opens token select. Required: the symbol is the name. */
export const TokenChip = React.forwardRef<HTMLButtonElement, TokenChipProps>(function TokenChip(
  { symbol, src, size = "sm", tone: _tone, locked = false, className, ...props },
  ref
) {
  return (
    <button
      ref={ref}
      type="button"
      disabled={locked || props.disabled}
      aria-label={props["aria-label"] ?? (locked ? `Locked to ${symbol}` : `Choose ${symbol}`)}
      className={cn(
        "inline-flex flex-none items-center gap-2 rounded-fu-pill border-0 bg-fu-hover font-bold text-fu-text",
        size === "sm" ? "h-9 pl-1.5 pr-3 text-fu-14" : "h-11 pl-2 pr-3 text-fu-16",
        locked ? "cursor-default" : "hover:bg-fu-press",
        className
      )}
      {...props}
    >
      <TokenIcon src={src} symbol={symbol} size={size === "sm" ? 24 : 28} />
      {symbol}
      <span className="flex text-fu-text-2">
        {locked ? <IconLock size={14} /> : <IconChevronDown size={16} />}
      </span>
    </button>
  )
})

// Avatar -----------------------------------------------------------------------------------------

export interface AvatarProps extends React.HTMLAttributes<HTMLSpanElement> {
  /** Diameter in px: 24, 32 (top bar chip), 36, 40 (menu), 44, 48 (sheet). Default 32. */
  size?: number
  /** Initials in the disc: "8F". Without it the first two hex characters of the address show. */
  label?: string
  /** Wallet address. Used for the initials and, with `identicon`, for the Jazzicon. */
  address?: string
  /** Draw a Jazzicon from the address instead of initials. */
  identicon?: boolean
}

/** Account or wallet avatar: initials on `--hover` (boards) or a Jazzicon (react-jazzicon). */
export function Avatar({ size = 32, label, address, identicon = false, className, ...rest }: AvatarProps) {
  // Jazzicon does float math that differs between server and client in the last digit, so the
  // identicon draws after mount. Until then the initials show.
  const [mounted, setMounted] = React.useState(false)
  React.useEffect(() => setMounted(true), [])
  if (identicon && address && mounted) {
    return (
      <span
        aria-hidden="true"
        className={cn("block flex-none overflow-hidden rounded-fu-round", className)}
        style={{ width: size, height: size }}
        {...rest}
      >
        <Jazzicon diameter={size} seed={jsNumberForAddress(address)} />
      </span>
    )
  }
  const text = (label ?? (address ? address.replace(/^0x/i, "").slice(0, 2) : "")).toUpperCase().slice(0, 2)
  return (
    <span
      aria-hidden="true"
      className={cn("flex flex-none select-none items-center justify-center rounded-fu-round bg-fu-hover font-bold text-fu-text", className)}
      style={{ width: size, height: size, fontSize: size >= 44 ? 14 : size >= 36 ? 13 : 12 }}
      {...rest}
    >
      {text || "?"}
    </span>
  )
}
