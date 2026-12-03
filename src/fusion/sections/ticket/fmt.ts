/**
 * Number text for the ticket. Pure. Relative imports only, so the check script compiles this file alone.
 * The three label formats of the boards (APP-MAP-03-05 section 0.4):
 *   Buy:          receive amount, 2 decimals ("Buy 2,903.70 WMON")
 *   Sell, Lite:   pay amount as typed ("Sell 1,000 WMON", "Swap 2,479.99 MON")
 *   Wrap, unwrap: 2 decimals ("Wrap 100.00 MON")
 */
import { formatAmount, formatFixed, MISSING } from "../../lib/format"
import { cmpDecimal, divDecimal, mulDecimal, truncateDecimal } from "../../data/live/swap.math"

/** A typed amount made safe for decimal math: "" and "." give "0", "12." gives "12". */
export function cleanAmount(value: string | null | undefined): string {
  const v = (value ?? "").trim()
  if (!v || v === ".") return "0"
  const out = v.endsWith(".") ? v.slice(0, -1) : v
  return /^\d+(\.\d+)?$/.test(out) ? out : "0"
}

export function isPositive(value: string | null | undefined): boolean {
  return cmpDecimal(cleanAmount(value), "0") > 0
}

/**
 * An output amount: 2 decimals from 1 up, up to 6 below 1 ("2,903.70", "34.23", "0.00021").
 * It rounds DOWN, never half up: "Min. received", "You receive" and the Buy label are amounts the wallet can count on, so the
 * text must not show more than the quote says (1.235 reads "1.23", not "1.24").
 */
export function fmtOut(value: string | null | undefined): string {
  if (!value) return MISSING
  const clean = cleanAmount(value)
  const big = cmpDecimal(clean, "1") >= 0
  const dp = big ? 2 : 6
  const floored = truncateDecimal(clean, dp)
  // A non-zero amount below the last place keeps the "<0.000001" text.
  if (cmpDecimal(floored, "0") === 0 && cmpDecimal(clean, "0") > 0) return formatAmount(clean, { minDecimals: 2, maxDecimals: dp })
  return formatAmount(floored, { minDecimals: 2, maxDecimals: dp })
}

/** An amount as typed, grouped: "1000" gives "1,000", "2479.99" gives "2,479.99". */
export function fmtTyped(value: string): string {
  return formatAmount(cleanAmount(value), { maxDecimals: 8 })
}

export function fmtFixed2(value: string): string {
  return formatFixed(cleanAmount(value), 2)
}

/** A balance: "312.40", "2,480.00", "0.00". Two decimals from 1 up, so a balance after a fee reads "1,480.00"; up to 6 below 1. */
export function fmtBalance(value: string | null | undefined): string {
  if (value === null || value === undefined) return MISSING
  return fmtOut(value)
}

/** A rate with 4 significant digits at least: "0.03434", "1.1190", "29.037". */
export function fmtRate(value: string | null | undefined): string {
  if (!value) return MISSING
  const c = cleanAmount(value)
  if (cmpDecimal(c, "0") <= 0) return MISSING
  let dp = 2
  if (cmpDecimal(c, "1000") >= 0) dp = 2
  else if (cmpDecimal(c, "1") >= 0) dp = 4
  else {
    // Count the leading zeros after the point, then keep 4 digits.
    const frac = c.split(".")[1] ?? ""
    const zeros = frac.length - frac.replace(/^0+/, "").length
    dp = Math.min(12, zeros + 4)
  }
  // Display only: round half away from zero (the amount math never uses this text).
  return formatAmount(c, { minDecimals: Math.min(dp, 5), maxDecimals: dp })
}

/** The limit rate field value: 6 decimals ("0.033000"). */
export function fmtLimitRate(value: string): string {
  return formatAmount(cleanAmount(value), { minDecimals: 6, maxDecimals: 6, group: false })
}

/** Price impact text: "< 0.01%" below 1 basis point, else 2 decimals ("0.02%", "2.84%", "6.40%"). */
export function fmtImpact(bps: number): string {
  if (bps < 1) return "< 0.01%"
  return `${(bps / 100).toFixed(2)}%`
}

/** Slippage percent text from basis points: 50 gives "0.5", 100 gives "1", 10 gives "0.1". */
export function fmtPercentFromBps(bps: number): string {
  return String(Number((bps / 100).toFixed(2)))
}

/** The inverse of a rate, 18 decimals. `null` for zero. */
export function invert(rate: string): string | null {
  return divDecimal("1", cleanAmount(rate), 18)
}

/** Percent difference text for the limit rate note: "3.9" for a rate 3.9% from the market. One decimal. */
export function pctFrom(rate: string, market: string): string | null {
  const m = cleanAmount(market)
  if (cmpDecimal(m, "0") <= 0) return null
  const diff = mulDecimal(divDecimal(cleanAmount(rate), m, 8) ?? "0", "100")
  // |diff - 100| with one decimal, as numbers: this is display text only.
  const n = Math.abs(Number(diff) - 100)
  return n.toFixed(1)
}

/** 25, 50 and 75 percent of a balance, floored to `decimals`. */
export function portionOf(balance: string, percent: number, decimals: number): string {
  const part = mulDecimal(cleanAmount(balance), (percent / 100).toFixed(2))
  return truncateDecimal(part, Math.min(decimals, 18))
}
