"use client"

/** Small pieces shared by the limit tables: side pill, fill bar, explorer link, empty line, skeleton rows. */
import type { ReactNode } from "react"

import { useActiveAddress, useNetwork } from "@/fusion/data"
import { explorerAddressUrl, explorerTxUrl } from "@/fusion/lib/constants"
import { cn } from "@/fusion/lib/cn"
import { shortAddress } from "@/fusion/lib/format"
import { IconArrowDown, IconArrowUp, IconExternal, IconInbox, Skeleton, Spinner } from "@/fusion/ui"

import { TX_PLACEHOLDER } from "./model"

/**
 * Desktop side pill: "Buy" green, "Sell" red (the only green and red here are side and direction). `icon={false}` drops the
 * arrow (the narrow tables); the word and the colour still say the side.
 */
export function SidePill({ side, icon = true }: { side: "buy" | "sell"; icon?: boolean }) {
  const buy = side === "buy"
  return (
    <span className={cn("inline-flex h-6 flex-none items-center gap-1 rounded-fu-pill px-2 text-fu-13 font-semibold", buy ? "bg-fu-up-fill text-fu-up" : "bg-fu-down-fill text-fu-down")}>
      {icon && (buy ? <IconArrowUp size={12} strokeWidth={2.5} /> : <IconArrowDown size={12} strokeWidth={2.5} />)}
      {buy ? "Buy" : "Sell"}
    </span>
  )
}

/** Mobile pill: neutral chip with text, for example "Buy · Limit". */
export function TextPill({ children }: { children: ReactNode }) {
  return <span className="flex h-7 flex-none items-center whitespace-nowrap rounded-fu-pill bg-fu-chip px-3 text-fu-13 font-semibold text-fu-text">{children}</span>
}

/**
 * Filled share: bar and percent on one line at 0%. A part filled order shows "1,212.12 / 3,030.30" and the percent above the
 * bar, as on the Trade boards. `inline` keeps the bar and the text on one line at every fill (the Portfolio board). `narrow` (the compact tables) puts the percent at the end of the bar line, so the cell needs only
 * the width of the amounts.
 */
export function FillCell({ percent, partText, narrow, inline }: { percent: number; partText: string | null; narrow?: boolean; inline?: boolean }) {
  const pct = Math.max(0, Math.min(100, Math.round(percent)))
  const track = (
    <div role="progressbar" aria-label={`Filled ${pct}%`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} className="h-1 min-w-0 flex-1 rounded-fu-pill bg-fu-chip group-hover/row:bg-fu-hover">
      {partText !== null && <div className="h-1 rounded-fu-pill bg-fu-text" style={{ width: `${pct}%` }} />}
    </div>
  )
  if (partText === null || inline) {
    // `inline` is the Portfolio board (N-Portfolio-Tables): the bar and one grey line, "1,212.12 / 3,030.30 · 40%", on one row.
    return (
      <div className="flex min-w-0 items-center gap-2">
        {track}
        <span className="flex-none whitespace-nowrap text-fu-13 text-fu-text-2">{partText === null ? `${pct}%` : `${partText} · ${pct}%`}</span>
      </div>
    )
  }
  if (narrow) {
    return (
      <div className="flex min-w-0 flex-col gap-1">
        <span className="h-4 whitespace-nowrap text-fu-13 leading-4 tabular-nums">{partText}</span>
        <div className="flex h-4 items-center gap-2">
          {track}
          <span className="flex-none text-fu-13 leading-4 text-fu-text-2">{pct}%</span>
        </div>
      </div>
    )
  }
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <div className="flex h-4 items-center justify-between gap-2 whitespace-nowrap text-fu-13 tabular-nums">
        <span>{partText}</span>
        <span className="text-fu-text-2">{pct}%</span>
      </div>
      {track}
    </div>
  )
}

/** Mobile filled block: label and value above a 6px bar. */
export function FillBlock({ percent, partText }: { percent: number; partText: string | null }) {
  const pct = Math.max(0, Math.min(100, Math.round(percent)))
  return (
    <div className="flex flex-col gap-1">
      <div className="flex h-4 items-center justify-between text-fu-13 text-fu-text-2">
        <span>Filled</span>
        <span className="font-semibold tabular-nums text-fu-text">{partText ? `${partText} · ${pct}%` : `${pct}%`}</span>
      </div>
      <div role="progressbar" aria-label={`Filled ${pct}%`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} className="h-1.5 rounded-fu-pill bg-fu-chip">
        <div className="h-1.5 rounded-fu-pill bg-fu-text" style={{ width: `${pct}%` }} />
      </div>
    </div>
  )
}

/** "Cancelling" with a spinner: the row action while a cancel runs. It does not respond. */
export function CancellingButton({ layout, tall }: { layout: "desktop" | "mobile"; tall?: boolean }) {
  return layout === "desktop" ? (
    <button type="button" disabled aria-busy="true" className={cn("flex cursor-progress items-center gap-2 rounded-fu-pill border-0 bg-fu-chip group-hover/row:bg-fu-hover pl-2.5 pr-3 text-fu-13 font-semibold text-fu-text", tall ? "h-8" : "h-7")}>
      <Spinner size={14} ring="var(--hover)" />
      Cancelling
    </button>
  ) : (
    <button type="button" disabled aria-busy="true" className="flex h-11 cursor-progress items-center justify-center gap-2 rounded-fu-pill border-0 bg-fu-chip text-fu-15 font-semibold text-fu-text">
      <Spinner size={16} ring="color-mix(in srgb, var(--text) 25%, transparent)" />
      Cancelling
    </button>
  )
}

/**
 * The transaction link. Desktop: "0x7c1e…a94b" and an icon. A row without a hash keeps the placeholder "[0x…]" and is not a link
 * (there is nothing to open yet): it is a span that tells a screen reader "Transaction not available yet".
 */
export type TxVariant = "desktop" | "mobile" | "icon" | "chip" | "inline" | "plain"

export function TxLink({ hash, variant }: { hash: string | null; variant: TxVariant }) {
  const network = useNetwork()
  const address = useActiveAddress()
  if (!hash) {
    // The mobile card says "View on explorer" on every row (N-Limit-History-Mobile). Until the order has a hash that link opens the wallet page,
    // where the transaction will show. The desktop "[0x…]" text names a hash, so it stays a plain note.
    if ((variant === "mobile" || variant === "plain") && address) {
      const wallet = { href: explorerAddressUrl(network, address), target: "_blank", rel: "noopener noreferrer" }
      return variant === "mobile" ? (
        <a aria-label="View wallet on explorer" {...wallet} className="flex h-11 items-center whitespace-nowrap text-fu-14 font-semibold text-fu-text underline decoration-fu-bar-1 decoration-1 underline-offset-[3px]">
          View on explorer
        </a>
      ) : (
        <a aria-label="View wallet on explorer" {...wallet} className="-my-3 flex min-h-11 items-center whitespace-nowrap font-semibold text-fu-text underline">
          View on explorer
        </a>
      )
    }
    return <TxPending variant={variant} />
  }
  const text = shortAddress(hash, 6, 4)
  const href = explorerTxUrl(network, hash)
  const label = `View transaction ${text} on explorer`
  const linkProps = { href, target: "_blank", rel: "noopener noreferrer" }

  if (variant === "icon") {
    return (
      <a aria-label={label} {...linkProps} className="flex h-7 w-7 items-center justify-center rounded-fu-pill text-fu-text-2 hover:bg-fu-hover hover:text-fu-text">
        <IconExternal size={14} />
      </a>
    )
  }
  if (variant === "mobile") {
    return (
      <a aria-label={label} {...linkProps} className="flex h-11 items-center whitespace-nowrap text-fu-14 font-semibold text-fu-text underline decoration-fu-bar-1 decoration-1 underline-offset-[3px]">
        View on explorer
      </a>
    )
  }
  // Portfolio boards. `chip`: the 32 px explorer icon of a fill row. `inline`: "0x7c1e…a94b" and the icon, no pill. `plain`: the mobile card link.
  if (variant === "chip") {
    return (
      <a aria-label={label} {...linkProps} className="flex h-8 w-8 items-center justify-center rounded-fu-pill text-fu-text-2 hover:bg-fu-hover hover:text-fu-text">
        <IconExternal size={16} />
      </a>
    )
  }
  if (variant === "inline") {
    return (
      <a aria-label={label} {...linkProps} className="flex items-center justify-end gap-1 whitespace-nowrap text-fu-13 font-semibold text-fu-text">
        {text}
        <span className="flex text-fu-text-2">
          <IconExternal size={14} />
        </span>
      </a>
    )
  }
  if (variant === "plain") {
    return (
      <a aria-label={label} {...linkProps} className="-my-3 flex min-h-11 items-center whitespace-nowrap font-semibold text-fu-text underline">
        View on explorer
      </a>
    )
  }
  return (
    <a aria-label={label} {...linkProps} className="-mr-1.5 inline-flex h-7 items-center gap-1 whitespace-nowrap rounded-fu-pill px-1.5 text-fu-13 text-fu-text hover:bg-fu-hover">
      {text}
      <IconExternal size={14} />
    </a>
  )
}

/** The row without a hash: the same look as the link, in the muted style, with no link role and no focus stop. */
function TxPending({ variant }: { variant: TxVariant }) {
  const note = <span className="sr-only">Transaction not available yet</span>
  if (variant === "icon" || variant === "chip") {
    return (
      <span title="Transaction not available yet" className={cn("flex items-center justify-center rounded-fu-pill text-fu-text-2", variant === "chip" ? "h-8 w-8" : "h-7 w-7")}>
        <IconExternal size={variant === "chip" ? 16 : 14} />
        {note}
      </span>
    )
  }
  if (variant === "plain") {
    return (
      <span title="Transaction not available yet" className="-my-3 flex min-h-11 items-center whitespace-nowrap font-semibold text-fu-text-2">
        <span aria-hidden="true">View on explorer</span>
        {note}
      </span>
    )
  }
  if (variant === "inline") {
    return (
      <span title="Transaction not available yet" className="flex items-center justify-end gap-1 whitespace-nowrap text-fu-13 font-semibold text-fu-text-2">
        <span aria-hidden="true">{TX_PLACEHOLDER}</span>
        <IconExternal size={14} />
        {note}
      </span>
    )
  }
  if (variant === "mobile") {
    return (
      <span title="Transaction not available yet" className="flex h-11 items-center whitespace-nowrap text-fu-14 font-semibold text-fu-text-2">
        <span aria-hidden="true">View on explorer</span>
        {note}
      </span>
    )
  }
  return (
    <span title="Transaction not available yet" className="-mr-1.5 inline-flex h-7 items-center gap-1 whitespace-nowrap rounded-fu-pill px-1.5 text-fu-13 text-fu-text-2">
      <span aria-hidden="true">{TX_PLACEHOLDER}</span>
      <IconExternal size={14} />
      {note}
    </span>
  )
}

/** Desktop empty line: bold title, a dot and the sentence, centred below the tab row (12 px up, as on the boards). */
export function EmptyLine({ title, body }: { title: string; body: string }) {
  return (
    <div role="status" className="flex min-h-0 flex-1 items-center justify-center gap-2 whitespace-nowrap pb-3 text-fu-14 text-fu-text-2">
      <span className="font-semibold text-fu-text">{title}</span>
      <span aria-hidden="true">·</span>
      <span>{body}</span>
    </div>
  )
}

/** Mobile empty block: inbox icon, title and sentence. */
export function EmptyBlock({ title, body, className }: { title: string; body: string; className?: string }) {
  return (
    <div role="status" className={cn("flex flex-col items-center gap-1 pt-5 text-center", className)}>
      <span className="flex text-fu-text-2">
        <IconInbox size={24} />
      </span>
      <span className="text-fu-16 font-semibold text-fu-text">{title}</span>
      <span className="text-fu-14 text-fu-text-2">{body}</span>
    </div>
  )
}

/**
 * Desktop skeleton row: the same 40 px as a data row. `widths` are the pill widths for each column, `gap` is the column gap of
 * the table, so the pills sit under their header. A pill never grows past its column.
 */
export function SkeletonLine({ cols, gap, widths, align }: { cols: string; gap: number; widths: number[]; align: Array<"start" | "end"> }) {
  return (
    <div aria-hidden="true" className="grid h-10 flex-none items-center px-2 fu-pulse" style={{ gridTemplateColumns: cols, columnGap: gap }}>
      {widths.map((w, i) => (
        <Skeleton key={i} w={w} h={12} className={cn("max-w-full", align[i] === "end" && "justify-self-end")} />
      ))}
    </div>
  )
}

/** Mobile skeleton card. */
export function SkeletonCard() {
  return (
    <div aria-hidden="true" className="fu-pulse flex flex-col gap-3 border-t border-solid border-fu-line pb-5 pt-4">
      <div className="flex items-center justify-between">
        <Skeleton w={180} h={16} />
        <Skeleton w={64} h={12} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Skeleton w={120} h={12} />
        <Skeleton w={104} h={12} />
      </div>
      <Skeleton w={88} h={12} />
    </div>
  )
}
