/**
 * Small decimal helpers for the lend, portfolio, faucet and system adapters.
 *
 * Amounts are decimal strings in the contracts. Token amounts come from the chain as `bigint`. These helpers keep money
 * away from floats: a balance times a price runs in `bigint` with 18 fractional digits.
 * Display rounding is not here. Use `src/fusion/lib/format.ts` for that.
 */
import { formatUnits, parseUnits } from "viem"

import type { Decimal } from "./types"

const TEN = BigInt(10)
const ZERO = BigInt(0)
const SCALE = 18

/** Turn a finite number into a plain decimal string without an exponent. */
export function numToDec(value: number): Decimal {
  if (!Number.isFinite(value)) throw new RangeError("numToDec: value is not finite")
  const plain = String(value)
  if (!/e/i.test(plain)) return plain
  // 1e-7 and 1e21 forms: toFixed handles up to 1e21 with 18 digits, which is enough for prices.
  const fixed = Math.abs(value) < 1e21 ? value.toFixed(SCALE) : BigInt(Math.trunc(value)).toString()
  return trimDec(fixed)
}

/** Remove trailing zeros and a trailing dot: "1.500" gives "1.5", "2.000" gives "2". */
export function trimDec(value: string): Decimal {
  if (!value.includes(".")) return value
  return value.replace(/0+$/, "").replace(/\.$/, "") || "0"
}

/** `bigint` token units to a decimal string: (1500000n, 6) gives "1.5". */
export function unitsToDec(raw: bigint, decimals: number): Decimal {
  return formatUnits(raw, decimals)
}

/** Decimal string to token units. Digits past `decimals` are cut off (no rounding up). */
export function decToUnits(value: Decimal, decimals: number): bigint {
  const clean = value.trim()
  const m = /^(-?)(\d*)(?:\.(\d*))?$/.exec(clean)
  if (!m || (m[2] === "" && (m[3] ?? "") === "")) throw new RangeError(`decToUnits: bad decimal "${value}"`)
  const cut = (m[3] ?? "").slice(0, decimals)
  const normalised = `${m[1]}${m[2] === "" ? "0" : m[2]}${cut ? "." + cut : ""}`
  return parseUnits(normalised, decimals)
}

/** `raw / 10^decimals * price`, in decimal digits. `price` is a decimal string. Result has up to 18 decimals, trimmed. */
export function usdOf(raw: bigint, decimals: number, price: Decimal): Decimal {
  const p = decToUnits(price, SCALE)
  const scaled = (raw * p) / TEN ** BigInt(decimals)
  return trimDec(formatUnits(scaled, SCALE))
}

/** Same as `usdOf` for an amount that is already a decimal string. */
export function mulDec(amount: Decimal, price: Decimal): Decimal {
  const a = decToUnits(amount, SCALE)
  const p = decToUnits(price, SCALE)
  return trimDec(formatUnits((a * p) / TEN ** BigInt(SCALE), SCALE))
}

export function addDec(a: Decimal, b: Decimal): Decimal {
  return trimDec(formatUnits(decToUnits(a, SCALE) + decToUnits(b, SCALE), SCALE))
}

export function subDec(a: Decimal, b: Decimal): Decimal {
  return trimDec(formatUnits(decToUnits(a, SCALE) - decToUnits(b, SCALE), SCALE))
}

export function sumDec(values: readonly Decimal[]): Decimal {
  let total = ZERO
  for (const v of values) total += decToUnits(v, SCALE)
  return trimDec(formatUnits(total, SCALE))
}

/** -1, 0 or 1. */
export function cmpDec(a: Decimal, b: Decimal): -1 | 0 | 1 {
  const x = decToUnits(a, SCALE)
  const y = decToUnits(b, SCALE)
  return x < y ? -1 : x > y ? 1 : 0
}

export function isPositiveDec(value: Decimal): boolean {
  return decToUnits(value, SCALE) > ZERO
}

/** Round down to `dp` decimals. "2479.99999" with 4 gives "2479.9999". */
export function floorDec(value: Decimal, dp: number): Decimal {
  const [int, frac = ""] = value.split(".")
  const cut = frac.slice(0, dp)
  return trimDec(cut ? `${int}.${cut}` : int)
}

/** Round down and keep exactly `dp` decimals: "1.5" with 4 gives "1.5000". */
export function floorFixed(value: Decimal, dp: number): Decimal {
  const [int, frac = ""] = value.split(".")
  const cut = frac.slice(0, dp).padEnd(dp, "0")
  return dp > 0 ? `${int}.${cut}` : int
}

/** `part / total * 100` as a number. `null` when total is not positive. */
export function percentOf(part: Decimal, total: Decimal): number | null {
  const t = decToUnits(total, SCALE)
  if (t <= ZERO) return null
  const p = decToUnits(part, SCALE)
  // Keep 4 digits of the percentage in integer math, then convert.
  return Number((p * BigInt(1_000_000)) / t) / 10_000
}

/** Decimal string to a number, for ratios and chart values only. */
export function decToNumber(value: Decimal): number {
  return Number(value)
}
