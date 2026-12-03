import * as React from "react"
import { cn } from "../lib/cn"
import { formatPrice, splitDim, type NumLike, type PriceOptions } from "../lib/format"

// PriceText --------------------------------------------------------------------------------------

export interface PriceTextProps extends Omit<React.HTMLAttributes<HTMLSpanElement>, "children"> {
  value: NumLike
  /** Currency prefix. Default "$". Pass "" for a bare number. */
  currency?: string
  /** Fixed decimals for a price of 0.01 and up (hero price: 6). */
  decimals?: number
  /** Keep trailing zeros for prices of 1 and up ("$1.1190" in the footer ticker). */
  keepZeros?: boolean
  /**
   * Dimmed end of the number. Hero numbers only: pair price dims 2 characters, balances and net
   * worth dim "decimals", swap amounts dim 3. Tables stay uniform: leave it off.
   */
  dim?: PriceOptions["dim"]
}

/**
 * Price with the board rules: subscript zero count below $0.01 ($0.0₄15), more decimals for small
 * prices, and an optional dimmed tail. Ported from `src/utils/numberFormat.ts` (see `formatPrice`).
 */
export function PriceText({ value, currency, decimals, keepZeros, dim = "none", className, ...rest }: PriceTextProps) {
  const p = formatPrice(value, { currency, decimals, keepZeros, dim })
  return (
    <span className={cn("tabular-nums", className)} {...rest}>
      {p.prefix}
      {p.head}
      {p.tail && <span className="text-fu-text-2">{p.tail}</span>}
    </span>
  )
}

export interface DimNumberProps extends Omit<React.HTMLAttributes<HTMLSpanElement>, "children"> {
  /** Already formatted text, for example from formatAmount. */
  text: string
  dim?: number | "decimals"
}

/** Formatted text with a dimmed tail ("2,903" and ".70"): swap amounts, balances, net worth. */
export function DimNumber({ text, dim = "decimals", className, ...rest }: DimNumberProps) {
  const { head, tail } = splitDim(text, dim)
  return (
    <span className={cn("tabular-nums", className)} {...rest}>
      {head}
      {tail && <span className="text-fu-text-2">{tail}</span>}
    </span>
  )
}

// Spark ------------------------------------------------------------------------------------------

export interface SparkProps extends Omit<React.SVGProps<SVGSVGElement>, "points" | "values" | "direction"> {
  /** Series values, oldest first. */
  series: ReadonlyArray<number>
  /** Direction colour. `auto` uses last versus first. `flat` is the neutral line (stablecoins). */
  trend?: "auto" | "up" | "down" | "flat"
  width?: number
  height?: number
  /** Vertical padding in viewBox units (of 40). Default 4. */
  pad?: number
  /** Draw the filled area under the line. Default true. */
  area?: boolean
}

/** Points for the viewBox 0 0 100 40: x = i / (n - 1) * 100, y = pad + (1 - (v - min) / range) * (40 - 2 * pad). */
export function sparkPoints(values: ReadonlyArray<number>, pad = 4): Array<[number, number]> {
  const n = values.length
  if (n === 0) return []
  const min = Math.min(...values)
  const max = Math.max(...values)
  const range = max - min
  return values.map((v, i) => {
    const x = n === 1 ? 50 : (i / (n - 1)) * 100
    const y = range === 0 ? 20 : pad + (1 - (v - min) / range) * (40 - 2 * pad)
    return [Math.round(x * 100) / 100, Math.round(y * 100) / 100]
  })
}

/** Sparkline: one polygon area and one polyline, coloured by direction (DESIGN-SYSTEM 3.6). */
export function Spark({ series, trend = "auto", width = 104, height = 32, pad = 4, area = true, className, ...rest }: SparkProps) {
  const pts = sparkPoints(series, pad)
  const first = series[0]
  const last = series[series.length - 1]
  const dir = trend === "auto" ? (last > first ? "up" : last < first ? "down" : "flat") : trend
  const stroke = dir === "up" ? "var(--up)" : dir === "down" ? "var(--down)" : "var(--flat)"
  const fill = dir === "up" ? "var(--up-area)" : dir === "down" ? "var(--down-area)" : "var(--chip)"
  const line = pts.map(([x, y]) => `${x},${y}`).join(" ")
  const poly = pts.length ? `${line} 100,40 0,40` : ""
  return (
    <svg
      viewBox="0 0 100 40"
      preserveAspectRatio="none"
      width={width}
      height={height}
      aria-hidden="true"
      focusable="false"
      className={cn("block flex-none", className)}
      {...rest}
    >
      {area && pts.length > 1 && <polygon points={poly} fill={fill} stroke="none" />}
      {pts.length > 1 && (
        <polyline
          points={line}
          fill="none"
          stroke={stroke}
          strokeWidth={1.75}
          strokeLinejoin="round"
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
        />
      )}
    </svg>
  )
}
