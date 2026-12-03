/**
 * Display formatting for Fusion. Pure functions, no float arithmetic on amounts.
 *
 * Amounts arrive as decimal strings (or numbers, or bigint at the chain edge). The code parses a
 * value into a BigInt plus a scale, rounds half away from zero on the decimal digits and then
 * builds the string. A value such as "0.1" + "0.2" never passes through a float.
 *
 * Rules (DESIGN-SYSTEM 3.17 and 6): tabular numbers everywhere, compact `$3.11M`, subscript zeros
 * for tiny prices, U+2212 minus on negatives, U+2013 for a missing value.
 */

/** U+2013: the glyph for a missing value. It is UI data, not punctuation. */
export const MISSING = "–"
/** U+2212: the minus sign for negative numbers. */
export const MINUS = "−"

export type NumLike = string | number | bigint | null | undefined

// ---------------------------------------------------------------------------------------------
// Decimal core

interface Dec {
  neg: boolean
  /** Absolute value times 10^scale. */
  n: bigint
  scale: number
}

const TEN = BigInt(10)
const ZERO = BigInt(0)
const pow10 = (k: number): bigint => TEN ** BigInt(k)

/** Parse a decimal string, a finite number or a bigint. Returns null when it is not a number. */
export function parseDec(value: NumLike): Dec | null {
  if (value === null || value === undefined) return null
  if (typeof value === "bigint") return { neg: value < ZERO, n: value < ZERO ? -value : value, scale: 0 }
  let str: string
  if (typeof value === "number") {
    if (!Number.isFinite(value)) return null
    str = String(value)
  } else {
    str = value.trim().replace(/,/g, "")
  }
  const m = /^([+-]?)(\d*)(?:\.(\d*))?(?:[eE]([+-]?\d+))?$/.exec(str)
  if (!m) return null
  const [, sign, intPart = "", fracPart = "", expPart] = m
  if (intPart === "" && fracPart === "") return null
  let digits = (intPart + fracPart).replace(/^0+(?=\d)/, "")
  let scale = fracPart.length
  if (expPart) {
    const e = parseInt(expPart, 10)
    if (Math.abs(e) > 400) return null
    scale -= e
  }
  if (scale < 0) {
    digits += "0".repeat(-scale)
    scale = 0
  }
  const n = BigInt(digits === "" ? "0" : digits)
  return { neg: sign === "-" && n !== ZERO, n, scale }
}

/** Round to `dp` decimals, half away from zero. Returns the integer (value times 10^dp). */
function roundTo(d: Dec, dp: number): bigint {
  if (dp >= d.scale) return d.n * pow10(dp - d.scale)
  const div = pow10(d.scale - dp)
  const q = d.n / div
  const r = d.n % div
  return r * BigInt(2) >= div ? q + BigInt(1) : q
}

/** Move the decimal point: multiply by 10^k (k can be negative). */
function shift(d: Dec, k: number): Dec {
  return { neg: d.neg, n: d.n, scale: d.scale - k }
}

/** Format a non-negative integer `n` that has `dp` decimals into "int" and "frac" strings. */
function split(n: bigint, dp: number): { int: string; frac: string } {
  let s = n.toString()
  if (dp === 0) return { int: s, frac: "" }
  if (s.length <= dp) s = "0".repeat(dp - s.length + 1) + s
  return { int: s.slice(0, s.length - dp), frac: s.slice(s.length - dp) }
}

/** Add thousands separators to an integer string. */
export function group(int: string): string {
  return int.replace(/\B(?=(\d{3})+(?!\d))/g, ",")
}

function trimZeros(frac: string, minDp: number): string {
  let end = frac.length
  while (end > minDp && frac[end - 1] === "0") end--
  return frac.slice(0, end)
}

export function isZero(value: NumLike): boolean {
  const d = parseDec(value)
  return d !== null && d.n === ZERO
}

/** Sign of a decimal value: -1, 0 or 1. Returns 0 for a missing value. */
export function signOf(value: NumLike): -1 | 0 | 1 {
  const d = parseDec(value)
  if (!d || d.n === ZERO) return 0
  return d.neg ? -1 : 1
}

// ---------------------------------------------------------------------------------------------
// Amounts

export interface AmountOptions {
  /** Round to this many decimals. Default 6. */
  maxDecimals?: number
  /** Keep at least this many decimals (pads with zeros). Default 0. */
  minDecimals?: number
  /** Thousands separators. Default true. */
  group?: boolean
  /** Show "<0.000001" instead of 0 when a non-zero value rounds to zero. Default true. */
  showTiny?: boolean
}

/**
 * Format a token amount. "2480" with `{ minDecimals: 2 }` gives "2,480.00". Trailing zeros past
 * `minDecimals` are removed, so "0.00210000" gives "0.0021".
 */
export function formatAmount(value: NumLike, opts: AmountOptions = {}): string {
  const { maxDecimals = 6, minDecimals = 0, group: useGroup = true, showTiny = true } = opts
  const d = parseDec(value)
  if (!d) return MISSING
  const rounded = roundTo(d, maxDecimals)
  if (rounded === ZERO && d.n !== ZERO && showTiny) {
    const min = maxDecimals === 0 ? "1" : `0.${"0".repeat(maxDecimals - 1)}1`
    return `<${min}`
  }
  const { int, frac } = split(rounded, maxDecimals)
  const fr = trimZeros(frac, Math.min(minDecimals, maxDecimals))
  const neg = d.neg && rounded !== ZERO
  const i = useGroup ? group(int) : int
  return `${neg ? MINUS : ""}${i}${fr ? "." + fr : ""}`
}

/** Fixed decimals: "100" with dp 2 gives "100.00". */
export function formatFixed(value: NumLike, dp: number, useGroup = true): string {
  return formatAmount(value, { maxDecimals: dp, minDecimals: dp, group: useGroup, showTiny: false })
}

// ---------------------------------------------------------------------------------------------
// USD, percent, compact

export interface UsdOptions {
  /** Decimals. Default 2. */
  decimals?: number
  /** Show "<$0.01" for a non-zero value that rounds to zero. Default true. */
  showTiny?: boolean
}

/** "$85.15", "$1,234.50", "$0.00". A negative value gives "−$12.00". */
export function formatUsd(value: NumLike, opts: UsdOptions = {}): string {
  const { decimals = 2, showTiny = true } = opts
  const d = parseDec(value)
  if (!d) return MISSING
  const rounded = roundTo(d, decimals)
  if (rounded === ZERO && d.n !== ZERO && showTiny) {
    return `<$${decimals === 0 ? "1" : "0." + "0".repeat(decimals - 1) + "1"}`
  }
  const { int, frac } = split(rounded, decimals)
  const neg = d.neg && rounded !== ZERO
  return `${neg ? MINUS : ""}$${group(int)}${frac ? "." + frac : ""}`
}

export interface PctOptions {
  /** Decimals. Default 2. */
  decimals?: number
  /** Put "+" before a positive value. Default true. */
  sign?: boolean
}

/**
 * Percent from a percent value: 1.64 gives "+1.64%", -2.82 gives "−2.82%", 0 gives "0.00%".
 * A value that rounds to zero shows no sign.
 */
export function formatPct(value: NumLike, opts: PctOptions = {}): string {
  const { decimals = 2, sign = true } = opts
  const d = parseDec(value)
  if (!d) return MISSING
  const rounded = roundTo(d, decimals)
  const { int, frac } = split(rounded, decimals)
  const body = `${group(int)}${frac ? "." + frac : ""}%`
  if (rounded === ZERO) return body
  if (d.neg) return `${MINUS}${body}`
  return sign ? `+${body}` : body
}

export interface CompactOptions {
  /** Currency prefix. Default "$". Pass "" for a plain count. */
  prefix?: string
  /** Two decimals for K as well (stat tiles: "$25.63K"). Default false: lists use "$586.1K". */
  precise?: boolean
}

const COMPACT_UNITS: Array<{ exp: number; suffix: string; dp: number }> = [
  { exp: 12, suffix: "T", dp: 2 },
  { exp: 9, suffix: "B", dp: 2 },
  { exp: 6, suffix: "M", dp: 2 },
  { exp: 3, suffix: "K", dp: 1 },
]

/** "$3.11M", "$586.1K", "$12.34". Missing gives U+2013. */
export function formatCompact(value: NumLike, opts: CompactOptions = {}): string {
  const { prefix = "$", precise = false } = opts
  const d = parseDec(value)
  if (!d) return MISSING
  const abs: Dec = { ...d, neg: false }
  const out = (s: string) => `${d.neg && d.n !== ZERO ? MINUS : ""}${prefix}${s}`
  const unitText = (i: number): string => {
    const u = COMPACT_UNITS[i]
    const dp = precise && u.suffix === "K" ? 2 : u.dp
    const { int, frac } = split(roundTo(shift(abs, -u.exp), dp), dp)
    return `${int}.${frac}${u.suffix}`
  }
  for (let i = 0; i < COMPACT_UNITS.length; i++) {
    const u = COMPACT_UNITS[i]
    if (!cmpAtLeast(abs, `1e${u.exp}`)) continue
    // Rounding can reach 1000 of this unit (999.96K): move up one unit.
    const dp = precise && u.suffix === "K" ? 2 : u.dp
    if (i > 0 && roundTo(shift(abs, -u.exp), dp) >= pow10(dp) * BigInt(1000)) return out(unitText(i - 1))
    return out(unitText(i))
  }
  const r = roundTo(abs, 2)
  if (r >= BigInt(100000)) return out(unitText(COMPACT_UNITS.length - 1))
  const { int, frac } = split(r, 2)
  return out(`${group(int)}.${frac}`)
}

// ---------------------------------------------------------------------------------------------
// Price with subscript zeros

const SUBSCRIPT = ["₀", "₁", "₂", "₃", "₄", "₅", "₆", "₇", "₈", "₉"]
const toSubscript = (n: number): string =>
  String(n)
    .split("")
    .map((c) => SUBSCRIPT[Number(c)])
    .join("")

/**
 * Collapse 3 or more zeros after the point into a subscript count, keeping every digit after them:
 * "0.00078465" gives "0.0₃78465". Other text comes back unchanged. The chart price scale uses it.
 */
export function collapseZeros(text: string): string {
  const m = /^0\.(0{3,})(\d+)$/.exec(text)
  return m ? `0.0${toSubscript(m[1].length)}${m[2]}` : text
}

export interface PriceOptions {
  /** Currency prefix. Default "$". Pass "" for a bare number. */
  currency?: string
  /** Fixed number of decimals for a price of 0.01 and up. Overrides the auto rule. */
  decimals?: number
  /** Keep trailing zeros for a price of 1 and up in auto mode (footer ticker: "$1.1190"). Default false. */
  keepZeros?: boolean
  /**
   * Which end of the number is dimmed (hero numbers only).
   * A number dims that many characters from the end. "decimals" dims the point and the decimals.
   */
  dim?: number | "decimals" | "none"
}

export interface PriceParts {
  /** Currency prefix and sign, for example "$" or "−$". Never dimmed. */
  prefix: string
  /** The strong part. */
  head: string
  /** The dimmed part. Empty when nothing is dimmed. */
  tail: string
  /** prefix + head + tail */
  text: string
}

/**
 * Price text with the subscript rule from the boards:
 *   1000 and up        2 decimals                     $2,903.70
 *   1 to 999.99        up to 4 decimals, 2 minimum    $1.119  $1.00
 *   0.1 to 0.99        4 decimals                     $0.1369
 *   0.01 to 0.0999     5 decimals                     $0.03434
 *   below 0.01         2 significant digits           $0.0025  and  $0.0₄4 15 style: $0.0₄15
 * With 3 or more zeros after the point the zeros collapse into a subscript count: 0.000015 gives
 * "$0.0₄15".
 */
export function formatPrice(value: NumLike, opts: PriceOptions = {}): PriceParts {
  const { currency = "$", decimals, keepZeros = false, dim = "none" } = opts
  const d = parseDec(value)
  if (!d) return { prefix: "", head: MISSING, tail: "", text: MISSING }
  const prefix = `${d.neg && d.n !== ZERO ? MINUS : ""}${currency}`
  const abs: Dec = { ...d, neg: false }
  let body: string

  if (d.n === ZERO) {
    body = decimals !== undefined ? formatFixed("0", decimals, true) : "0.00"
  } else if (decimals !== undefined && cmpAtLeast(abs, "0.01")) {
    const { int, frac } = split(roundTo(abs, decimals), decimals)
    body = `${group(int)}${frac ? "." + frac : ""}`
  } else if (cmpAtLeast(abs, "1000")) {
    const { int, frac } = split(roundTo(abs, 2), 2)
    body = `${group(int)}.${frac}`
  } else if (cmpAtLeast(abs, "1")) {
    const { int, frac } = split(roundTo(abs, 4), 4)
    body = `${group(int)}.${keepZeros ? frac : trimZeros(frac, 2)}`
  } else if (cmpAtLeast(abs, "0.1")) {
    const { int, frac } = split(roundTo(abs, 4), 4)
    body = `${int}.${frac}`
  } else if (cmpAtLeast(abs, "0.01")) {
    const { int, frac } = split(roundTo(abs, 5), 5)
    body = `${int}.${frac}`
  } else {
    body = tinyPrice(abs)
  }

  // A price that rounds up to the next band (0.099996 -> 0.10000) stays as computed; the digits are right.
  let head = body
  let tail = ""
  if (dim === "decimals") {
    const dot = body.indexOf(".")
    if (dot >= 0) {
      head = body.slice(0, dot)
      tail = body.slice(dot)
    }
  } else if (typeof dim === "number" && dim > 0) {
    const k = Math.min(dim, body.length)
    head = body.slice(0, body.length - k)
    tail = body.slice(body.length - k)
  }
  return { prefix, head, tail, text: prefix + head + tail }
}

function cmpAtLeast(abs: Dec, threshold: string): boolean {
  const t = parseDec(threshold) as Dec
  const s = Math.max(abs.scale, t.scale)
  return abs.n * pow10(s - abs.scale) >= t.n * pow10(s - t.scale)
}

/** Two significant digits below 0.01, with a subscript zero count from 3 zeros. */
function tinyPrice(abs: Dec): string {
  const len = abs.n.toString().length
  // Zeros between the point and the first significant digit: -floor(log10 p) - 1.
  let zeros = abs.scale - len
  // round(p * 10^(zeros + 2)): the first two significant digits.
  const rounded = roundTo(abs, abs.scale - (len - 2))
  let digits = rounded.toString()
  if (digits.length > 2) {
    // The round carried (99.6 became 100): one more digit and one fewer zero.
    digits = digits.slice(0, 2)
    zeros -= 1
  }
  digits = digits.replace(/0+$/, "") || "0"
  if (zeros >= 3) return `0.0${toSubscript(zeros)}${digits}`
  return `0.${"0".repeat(Math.max(0, zeros))}${digits}`
}

// ---------------------------------------------------------------------------------------------
// Dim split for hero numbers

export interface DimParts {
  head: string
  tail: string
}

/**
 * Split text into a strong head and a dimmed tail. `mode` is a count of characters from the end,
 * or "decimals" to dim the point and everything after it. Use for hero numbers only.
 */
export function splitDim(text: string, mode: number | "decimals" | "none" = "decimals"): DimParts {
  if (mode === "none") return { head: text, tail: "" }
  if (mode === "decimals") {
    const dot = text.indexOf(".")
    return dot < 0 ? { head: text, tail: "" } : { head: text.slice(0, dot), tail: text.slice(dot) }
  }
  const k = Math.min(Math.max(0, mode), text.length)
  return { head: text.slice(0, text.length - k), tail: text.slice(text.length - k) }
}

// ---------------------------------------------------------------------------------------------
// Time and address

export interface TimeOptions {
  /** Use UTC instead of the device time zone. Default false. */
  utc?: boolean
  /** Include seconds. Default true. */
  seconds?: boolean
}

const two = (n: number) => (n < 10 ? `0${n}` : String(n))

/** Clock time "14:32:08" (24 hour). The input is a Date, epoch milliseconds or an ISO string. */
export function formatTime(value: Date | number | string | null | undefined, opts: TimeOptions = {}): string {
  const { utc = false, seconds = true } = opts
  if (value === null || value === undefined) return MISSING
  const t = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(t.getTime())) return MISSING
  const h = utc ? t.getUTCHours() : t.getHours()
  const m = utc ? t.getUTCMinutes() : t.getMinutes()
  const s = utc ? t.getUTCSeconds() : t.getSeconds()
  return seconds ? `${two(h)}:${two(m)}:${two(s)}` : `${two(h)}:${two(m)}`
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]

/** "4 Oct 2026". */
export function formatDate(value: Date | number | string | null | undefined, utc = false): string {
  if (value === null || value === undefined) return MISSING
  const t = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(t.getTime())) return MISSING
  const d = utc ? t.getUTCDate() : t.getDate()
  const mo = utc ? t.getUTCMonth() : t.getMonth()
  const y = utc ? t.getUTCFullYear() : t.getFullYear()
  return `${d} ${MONTHS[mo]} ${y}`
}

/**
 * Address in the board style: "0x7c1e…a94b" (first 6 characters, last 4).
 * A value too short to shorten comes back unchanged.
 */
export function shortAddress(address: string | null | undefined, head = 6, tail = 4): string {
  if (!address) return ""
  if (address.length <= head + tail + 1) return address
  return `${address.slice(0, head)}…${address.slice(-tail)}`
}

/** Two-letter monogram for a symbol or name: "WMON" gives "WM", "Wallet 2" gives "W2". */
export function monogram(text: string | null | undefined, max = 2): string {
  const t = (text ?? "").trim()
  if (!t) return "?"
  const words = t.split(/[\s_-]+/).filter(Boolean)
  if (words.length >= 2) return words.slice(0, max).map((w) => w[0]).join("").toUpperCase()
  return t.slice(0, max).toUpperCase()
}

/**
 * Clean user or pasted input for an amount field: digits and one dot only, at most `maxDecimals`
 * decimals. "1,000.50" gives "1000.50". A lone comma with 1 or 2 digits after it is a decimal
 * comma ("1,5" gives "1.5"). A lone comma with 3 digits after it is a thousands comma.
 */
export function sanitizeAmountInput(raw: string, maxDecimals = 18): string {
  let s = raw.replace(/\s/g, "")
  const commas = (s.match(/,/g) ?? []).length
  if (s.includes(".")) s = s.replace(/,/g, "")
  else if (commas === 1 && !/,\d{3}$/.test(s)) s = s.replace(",", ".")
  else s = s.replace(/,/g, "")
  s = s.replace(/[^\d.]/g, "")
  const first = s.indexOf(".")
  if (first >= 0) {
    const i = s.slice(0, first)
    const f = s.slice(first + 1).replace(/\./g, "")
    s = maxDecimals <= 0 ? i : `${i}.${f.slice(0, maxDecimals)}`
  }
  if (s.startsWith(".")) s = "0" + s
  return s.replace(/^0+(?=\d)/, "")
}
