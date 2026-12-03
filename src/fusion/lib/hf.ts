/**
 * Health factor tiers (owner scale, DESIGN-SYSTEM 1.4). A value of 1.00 and up rounds to 2 decimals first. A value below
 * 1.00 is liquidatable before any rounding, and its text floors, so 0.996 reads "0.99 Can be liquidated", never "1.00".
 *
 *   no debt (null, Infinity)  white   "No debt"
 *   2.00 and up               green   "Safe"
 *   1.20 to 1.99              yellow  "Caution"   #FFD60A
 *   1.00 to 1.19              red     "At risk"
 *   below 1.00                red     "Can be liquidated"
 */

export type HfTierKey = "none" | "safe" | "caution" | "risk" | "liquidatable"

export interface HfTier {
  tier: HfTierKey
  /** The word that the UI shows next to the value. */
  label: string
  /** CSS variable name, for example `--hf-safe`. */
  colorVar: string
  /** Ready for a style prop: `var(--hf-safe)`. */
  color: string
  /** True when a debt exists and the value is below 1.20 (the risk banner shows). */
  atRisk: boolean
}

const NONE: HfTier = { tier: "none", label: "No debt", colorVar: "--hf-none", color: "var(--hf-none)", atRisk: false }
const SAFE: HfTier = { tier: "safe", label: "Safe", colorVar: "--hf-safe", color: "var(--hf-safe)", atRisk: false }
const CAUTION: HfTier = {
  tier: "caution",
  label: "Caution",
  colorVar: "--hf-caution",
  color: "var(--hf-caution)",
  atRisk: false,
}
const RISK: HfTier = { tier: "risk", label: "At risk", colorVar: "--hf-risk", color: "var(--hf-risk)", atRisk: true }
const LIQUIDATABLE: HfTier = {
  tier: "liquidatable",
  label: "Can be liquidated",
  colorVar: "--hf-risk",
  color: "var(--hf-risk)",
  atRisk: true,
}

export type HfInput = number | string | null | undefined

/** Parse a health factor. Returns null for "no debt": null, undefined, Infinity or an empty value. */
export function parseHf(value: HfInput): number | null {
  if (value === null || value === undefined) return null
  const n = typeof value === "number" ? value : value.trim() === "" ? NaN : Number(value)
  if (Number.isNaN(n)) return null
  if (!Number.isFinite(n)) return n > 0 ? null : 0
  return n
}

/** Round to 2 decimals the way the boards do. */
export function roundHf(n: number): number {
  return Math.round(n * 100) / 100
}

export function hfTier(value: HfInput): HfTier {
  const n = parseHf(value)
  if (n === null) return NONE
  if (n < 1) return LIQUIDATABLE
  const v = roundHf(n)
  if (v >= 2) return SAFE
  if (v >= 1.2) return CAUTION
  if (v >= 1) return RISK
  return LIQUIDATABLE
}

/** The text of the value: "No debt", ">100" or two decimals. */
export function formatHf(value: HfInput): string {
  const n = parseHf(value)
  if (n === null) return "No debt"
  if (n > 100) return ">100"
  if (n < 1) return Math.min(0.99, Math.floor(Math.max(0, n) * 100 + 1e-9) / 100).toFixed(2)
  return roundHf(n).toFixed(2)
}

/**
 * "Collateral can fall about 50% before liquidation": the share 1 - 1/HF, floored. An account-level estimate: every
 * collateral falls by the same share and the debt price holds. `null` with no debt or below 1.00.
 */
export function liquidationDropText(value: HfInput): string | null {
  const n = parseHf(value)
  if (n === null || n < 1) return null
  const pct = Math.floor((1 - 1 / n) * 100 + 1e-9)
  return `Collateral can fall ${pct < 1 ? "less than 1%" : `about ${pct}%`} before liquidation`
}

/** Where 1.00 (liquidation) sits on the Lend card bar, in percent: the bar runs from 0 to 3.00. */
export const HF_SCALE_LIQUIDATION = 100 / 3

/**
 * Width of the Lend card bar in percent: the health factor on a 0 to 3.00 scale, so 1.00 (liquidation) is a third and 2.00 is two
 * thirds. 3.00 and up is full. No debt is full too: there is nothing to liquidate. A 2% minimum keeps a value near 0 visible.
 */
export function hfScale(value: HfInput): number {
  const n = parseHf(value)
  if (n === null) return 100
  return Math.min(100, Math.max(2, (roundHf(Math.max(0, n)) / 3) * 100))
}

/**
 * Width of the 6px health factor bar in percent. 1.00 is empty, 3.00 and up is full, with a
 * 3% minimum below 1.20 so a risky value never looks empty. No debt gives 0.
 */
export function hfFill(value: HfInput): number {
  const n = parseHf(value)
  if (n === null) return 0
  const v = roundHf(n)
  const pct = ((Math.min(v, 3) - 1) / 2) * 100
  return Math.min(100, Math.max(v < 1.2 ? 3 : 0, pct))
}
