/**
 * Decimal strings to bigint and back. Contracts use decimal strings in the UI and bigint at the chain edge.
 */
import { formatUnits, parseUnits } from "viem"

import { ServiceError, type Decimal } from "../types"

/** Parse a decimal string. Throws `invalid_input` for a bad, empty or negative value. Extra decimals past the token precision are cut. */
export function toUnits(amount: Decimal, decimals: number): bigint {
  const text = String(amount ?? "").trim()
  if (!/^\d+(\.\d+)?$/.test(text)) throw new ServiceError("invalid_input", "Enter a valid amount.")
  const [whole, frac = ""] = text.split(".")
  // Extra digits past the token precision are cut, not rounded: the wallet never spends more than the user typed.
  const cut = frac.slice(0, decimals)
  return parseUnits(cut ? `${whole}.${cut}` : whole, decimals)
}

export function fromUnits(value: bigint, decimals: number): Decimal {
  return formatUnits(value, decimals)
}

export function minBigInt(a: bigint, b: bigint): bigint {
  return a < b ? a : b
}
