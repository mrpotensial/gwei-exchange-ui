"use client"

import * as React from "react"
import { cn } from "../lib/cn"
import { IconArrowDown, IconArrowUp } from "./icons"

/**
 * Table parts (DESIGN-SYSTEM 3.7). Rows are CSS grids that share one column template, so the
 * header and the rows line up and nothing depends on `<table>` layout.
 *
 *   <TableScroll cols="minmax(240px,2.2fr) 1fr 120px" minWidth={1152} aria-label="Tokens">
 *     <THead><Th>Token</Th><Th align="right" sort="desc" onSort={...}>Price</Th></THead>
 *     <Tr><Td>...</Td><Td align="right">...</Td></Tr>
 *   </TableScroll>
 */

export interface TableScrollProps extends React.HTMLAttributes<HTMLDivElement> {
  /** Value of `grid-template-columns` for the header and every row. */
  cols: string
  /** Minimum table width in px. Narrower containers scroll sideways inside the panel. */
  minWidth?: number
  /** Accessible name of the table. */
  "aria-label": string
  /** Override the surrounding page or card surface. `raised` is an alias for `panel`. */
  headerTone?: "ground" | "panel" | "raised"
  /** Number of data rows, for `aria-rowcount` on long lists. */
  rowCount?: number
}

/** The scroll area of a data list: it fills its panel, scrolls inside, and keeps the header sticky. */
export const TableScroll = React.forwardRef<HTMLDivElement, TableScrollProps>(function TableScroll(
  { cols, minWidth, headerTone, rowCount, className, children, style, ...props },
  ref
) {
  return (
    <div ref={ref} className={cn("min-h-0 flex-1 overflow-auto overscroll-none", className)} {...props} role="region" tabIndex={0}>
      <div
        role="table"
        aria-label={props["aria-label"]}
        aria-rowcount={rowCount}
        className={cn(
          headerTone === "ground" && "[--fu-table-background:var(--ground)] [--fu-table-head:var(--panel)] [--fu-table-row-hover:var(--panel)]",
          (headerTone === "panel" || headerTone === "raised") && "[--fu-table-background:var(--panel)] [--fu-table-head:var(--chip-faint)] [--fu-table-row-hover:var(--chip)]"
        )}
        style={{ ["--fu-cols" as string]: cols, minWidth, ...style }}
      >
        {children}
      </div>
    </div>
  )
})

/** Sticky header row. Put `Th` cells inside. The column names sit in one rounded bar one step above the surface. */
export function THead({ className, children, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      role="rowgroup"
      className={cn(
        "sticky top-0 z-fu-sticky bg-[color:var(--fu-table-background,var(--ground))]",
        className
      )}
      {...props}
    >
      <div role="row" className="grid h-9 grid-cols-[var(--fu-cols)] items-center gap-x-4 rounded-[10px] bg-[color:var(--fu-table-head,var(--panel))] px-4">
        {children}
      </div>
    </div>
  )
}

export type SortDirection = "asc" | "desc"

export interface ThProps extends Omit<React.HTMLAttributes<HTMLDivElement>, "onClick"> {
  align?: "left" | "right" | "center"
  /** Current sort direction when this column is sorted, otherwise null. */
  sort?: SortDirection | null
  /** Makes the header a sort button. */
  onSort?: () => void
  /** Accessible name of the sort button: "Sort by price" or "Sorted by price, highest first". */
  sortLabel?: string
}

/** Column header: 13/500 grey. A sorted column is 600 white with a 14px arrow. */
export function Th({ align = "left", sort = null, onSort, sortLabel, className, children, ...props }: ThProps) {
  const sorted = sort !== null
  const alignCls = align === "right" ? "justify-end text-right" : align === "center" ? "justify-center text-center" : "justify-start text-left"
  return (
    <div
      role="columnheader"
      aria-sort={onSort ? (sort === "asc" ? "ascending" : sort === "desc" ? "descending" : "none") : undefined}
      className={cn("flex min-w-0 items-center text-fu-13", alignCls, sorted ? "font-semibold text-fu-text" : "font-medium text-fu-text-2", className)}
      {...props}
    >
      {onSort ? (
        <button
          type="button"
          onClick={onSort}
          aria-label={sortLabel}
          className={cn(
            "inline-flex items-center gap-1 whitespace-nowrap border-0 bg-transparent p-0 hover:text-fu-text",
            sorted ? "font-semibold text-fu-text" : "font-medium text-fu-text-2"
          )}
        >
          {children}
          {sorted && (sort === "asc" ? <IconArrowUp size={14} /> : <IconArrowDown size={14} />)}
        </button>
      ) : (
        <span className="truncate">{children}</span>
      )}
    </div>
  )
}

export interface TrProps extends React.HTMLAttributes<HTMLDivElement> {
  /** Row height in px. Markets 56, Lend 72 desktop and 64 mobile, balances 40. */
  height?: number
  /** Corner radius: `row` r12 (Markets), `block` r14 (Lend), `sm` r8 (balances). */
  radius?: "row" | "block" | "sm" | "none"
  /** Use the hover fill of the surrounding page or card, or disable it with `none`. */
  hoverTone?: "raised" | "panel" | "hover" | "none"
  /** Makes the whole row a link: an inset anchor under the cells. Other controls in the row must use `Td interactive`. */
  href?: string
  /** Accessible name of the row link. */
  linkLabel?: string
  /** Inner padding in px. Default 16. */
  px?: number
  /** Gap between columns in px. Default 16. */
  gap?: number
}

const RADIUS_CLASS = { row: "rounded-fu-row", block: "rounded-fu-block", sm: "rounded-fu-sm", none: "" } as const

/** Data row. A row with `href` is a link; a row with `onClick` is a button. */
export function Tr({
  height = 56,
  radius = "row",
  hoverTone,
  href,
  linkLabel,
  px = 16,
  gap = 16,
  className,
  style,
  children,
  ...props
}: TrProps) {
  return (
    <div
      role="row"
      className={cn(
        "relative grid grid-cols-[var(--fu-cols)] items-center",
        RADIUS_CLASS[radius],
        hoverTone !== "none" && "hover:bg-[color:var(--fu-table-row-hover,var(--panel))]",
        props.onClick && "cursor-pointer",
        className
      )}
      style={{ height, paddingLeft: px, paddingRight: px, columnGap: gap, ...style }}
      {...props}
    >
      {href && <a href={href} aria-label={linkLabel} className="absolute inset-0 z-0 rounded-[inherit]" />}
      {children}
    </div>
  )
}

export interface TdProps extends React.HTMLAttributes<HTMLDivElement> {
  align?: "left" | "right" | "center"
  /** Grey text. */
  muted?: boolean
  /** Lift the cell above the row link so buttons inside it stay clickable. */
  interactive?: boolean
  /** Keep text on one line with an ellipsis. Default true. */
  truncate?: boolean
}

/** Cell. Right aligned for numbers. */
export function Td({ align = "left", muted, interactive, truncate = true, className, ...props }: TdProps) {
  return (
    <div
      role="cell"
      className={cn(
        "flex min-w-0 items-center",
        align === "right" ? "justify-end text-right" : align === "center" ? "justify-center text-center" : "justify-start text-left",
        muted ? "text-fu-text-2" : "text-fu-text",
        truncate && "whitespace-nowrap",
        interactive && "relative z-[1]",
        className
      )}
      {...props}
    />
  )
}

/** Footer row under a list: "Showing 25 of 52", "Load more". Height 40, 13px grey, centred. */
export function TableFooter({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn("flex h-10 flex-none items-center justify-center gap-3 text-fu-13 text-fu-text-2", className)} {...props} />
  )
}
