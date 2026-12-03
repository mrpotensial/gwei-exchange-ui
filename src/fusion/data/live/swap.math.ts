/**
 * Decimal arithmetic on strings, backed by bigint. Pure: no browser, no network. Shared by the live and mock adapters
 * of `swap`, `book` and `limit`, and by the order book grouping in the hooks.
 *
 * A decimal is a string such as "1234.5678". No exponent, no thousands separator. Values never pass through a float.
 */

const ZERO = BigInt(0)
const ONE = BigInt(1)
const TEN = BigInt(10)
const BPS_BASE = BigInt(10_000)

export function pow10(n: number): bigint {
  return TEN ** BigInt(n)
}

/** Remove trailing zeros and a dangling point: "1.2300" gives "1.23", "5.000" gives "5", "-0" gives "0". */
export function trimDecimal(value: string): string {
  let s = value
  if (s.includes(".")) s = s.replace(/0+$/, "").replace(/\.$/, "")
  if (s === "" || s === "-" || s === "-0") return "0"
  return s
}

interface Scaled {
  neg: boolean
  /** Absolute value times 10^scale. */
  n: bigint
  scale: number
}

function parse(value: string): Scaled {
  const m = /^(-?)(\d+)(?:\.(\d+))?$/.exec(value.trim())
  if (!m) throw new Error(`Not a decimal: ${value}`)
  const [, sign, int, frac = ""] = m
  const n = BigInt(int + frac)
  return { neg: sign === "-" && n !== ZERO, n, scale: frac.length }
}

function rescale(a: Scaled, scale: number): bigint {
  return a.n * pow10(scale - a.scale)
}

/** True when `value` is a plain decimal string. */
export function isDecimal(value: unknown): value is string {
  return typeof value === "string" && /^-?\d+(\.\d+)?$/.test(value.trim())
}

/**
 * Decimal string to integer units, for example ("1.5", 6) gives 1500000n. Digits past `decimals` are cut off (not rounded).
 * Throws on a malformed or negative value.
 */
export function toUnits(value: string, decimals: number): bigint {
  const p = parse(value)
  if (p.neg) throw new Error("Negative amount")
  if (decimals >= p.scale) return p.n * pow10(decimals - p.scale)
  return p.n / pow10(p.scale - decimals)
}

/** Integer units to a decimal string without trailing zeros: (1500000n, 6) gives "1.5". */
export function fromUnits(raw: bigint, decimals: number): string {
  const neg = raw < ZERO
  const abs = neg ? -raw : raw
  let s = abs.toString()
  if (decimals > 0) {
    if (s.length <= decimals) s = "0".repeat(decimals - s.length + 1) + s
    s = `${s.slice(0, s.length - decimals)}.${s.slice(s.length - decimals)}`
  }
  const out = trimDecimal(s)
  return neg && out !== "0" ? `-${out}` : out
}

/** -1, 0 or 1. */
export function cmpDecimal(a: string, b: string): -1 | 0 | 1 {
  const pa = parse(a)
  const pb = parse(b)
  const scale = Math.max(pa.scale, pb.scale)
  const x = rescale(pa, scale) * (pa.neg ? -ONE : ONE)
  const y = rescale(pb, scale) * (pb.neg ? -ONE : ONE)
  return x < y ? -1 : x > y ? 1 : 0
}

export function isZeroDecimal(value: string): boolean {
  return parse(value).n === ZERO
}

export function addDecimal(a: string, b: string): string {
  const pa = parse(a)
  const pb = parse(b)
  const scale = Math.max(pa.scale, pb.scale)
  const x = rescale(pa, scale) * (pa.neg ? -ONE : ONE)
  const y = rescale(pb, scale) * (pb.neg ? -ONE : ONE)
  return fromUnits(x + y, scale)
}

export function subDecimal(a: string, b: string): string {
  const pb = parse(b)
  return addDecimal(a, pb.neg ? fromUnits(pb.n, pb.scale) : `-${fromUnits(pb.n, pb.scale)}`)
}

/** Exact product, trimmed. Optionally truncated to `maxDecimals`. */
export function mulDecimal(a: string, b: string, maxDecimals?: number): string {
  const pa = parse(a)
  const pb = parse(b)
  let n = pa.n * pb.n
  let scale = pa.scale + pb.scale
  if (maxDecimals !== undefined && scale > maxDecimals) {
    n = n / pow10(scale - maxDecimals)
    scale = maxDecimals
  }
  const out = fromUnits(n, scale)
  return pa.neg !== pb.neg && out !== "0" ? `-${out}` : out
}

/** Quotient truncated to `decimals` places. Returns null when `b` is zero. */
export function divDecimal(a: string, b: string, decimals = 18): string | null {
  const pa = parse(a)
  const pb = parse(b)
  if (pb.n === ZERO) return null
  // (a.n / 10^sa) / (b.n / 10^sb) = a.n * 10^sb / (b.n * 10^sa)
  const num = pa.n * pow10(pb.scale) * pow10(decimals)
  const den = pb.n * pow10(pa.scale)
  const out = fromUnits(num / den, decimals)
  return pa.neg !== pb.neg && out !== "0" ? `-${out}` : out
}

/** Cut a decimal to at most `decimals` places (no rounding). */
export function truncateDecimal(value: string, decimals: number): string {
  const p = parse(value)
  if (p.scale <= decimals) return trimDecimal(value)
  const n = p.n / pow10(p.scale - decimals)
  const out = fromUnits(n, decimals)
  return p.neg && out !== "0" ? `-${out}` : out
}

/** `raw * (10000 - slippageBps) / 10000`, rounded down. The on-chain quote ignores the user's slippage, so the client computes it. */
export function applySlippage(raw: bigint, slippageBps: number): bigint {
  const bps = Math.min(10_000, Math.max(0, Math.round(slippageBps)))
  return (raw * (BPS_BASE - BigInt(bps))) / BPS_BASE
}

/**
 * The gap between the USD value received and the USD value paid at the list prices, in basis points: above 0 when the trader gets
 * less, below 0 when more. Fees count, and so does a list price that lags the pool, so it is not price impact.
 * `null` without both USD prices, or when one has fewer than 3 significant digits: the feed has 6 decimals, so a price under
 * 0.0001 carries 1 or 2 digits and its rounding alone can be off by 5% or more.
 */
export function estimateImpactBps(amountIn: string, usdIn: string | null, amountOut: string, usdOut: string | null): number | null {
  if (!usdIn || !usdOut || significantDigits(usdIn) < 3 || significantDigits(usdOut) < 3) return null
  const kept = divDecimal(mulDecimal(amountOut, usdOut), mulDecimal(amountIn, usdIn), 4)
  if (kept === null) return null
  return 10_000 - Number(toUnits(kept, 4))
}

/** Significant digits as written: "0.000035" has 2, "0.020772" has 5, "1.00015" has 6. */
function significantDigits(value: string): number {
  return value.replace(".", "").replace(/^0+/, "").length
}

/**
 * Out per 1 in, decimal-adjusted: `(outRaw / 10^outDecimals) / (inRaw / 10^inDecimals)`, truncated to 18 places.
 * Never use the quote's raw `pricing.price` (it ignores decimals). Returns null when `inRaw` is zero.
 */
export function rateFromRaw(inRaw: bigint, inDecimals: number, outRaw: bigint, outDecimals: number): string | null {
  if (inRaw === ZERO) return null
  const num = outRaw * pow10(inDecimals) * pow10(18)
  const den = inRaw * pow10(outDecimals)
  return fromUnits(num / den, 18)
}

/**
 * A JS number as a decimal string without an exponent. `null` for NaN and infinity.
 * Use it for numbers that arrive from a JSON source as numbers (order book levels, candle fields).
 */
export function numberToDecimal(n: number | null | undefined): string | null {
  if (n === null || n === undefined || !Number.isFinite(n)) return null
  // `String(n)` is the shortest string that round-trips, so it carries no binary noise. Only an exponent needs expanding.
  const s = String(n)
  const m = /^(-?)(\d)(?:\.(\d+))?e([+-]\d+)$/i.exec(s)
  if (!m) return trimDecimal(s)
  const [, sign, first, frac = "", exp] = m
  const digits = first + frac
  const point = 1 + parseInt(exp, 10)
  let body: string
  if (point <= 0) body = `0.${"0".repeat(-point)}${digits}`
  else if (point >= digits.length) body = digits + "0".repeat(point - digits.length)
  else body = `${digits.slice(0, point)}.${digits.slice(point)}`
  return trimDecimal(`${sign}${body}`)
}

/** A number or a numeric string as a decimal string. `null` when it is not a finite number. */
export function toDecimalString(value: unknown): string | null {
  if (typeof value === "number") return numberToDecimal(value)
  if (typeof value === "string") {
    const v = value.trim().replace(/,/g, "")
    if (isDecimal(v)) return trimDecimal(v)
    const num = Number(v)
    return v !== "" && Number.isFinite(num) ? numberToDecimal(num) : null
  }
  return null
}

/** Decimal to a JS number, for charts and sorting only. Never use it for an amount. */
export function decimalToNumber(value: string | null | undefined): number | null {
  if (value === null || value === undefined) return null
  const n = Number(value)
  return Number.isFinite(n) ? n : null
}

/** Round a price DOWN to a multiple of `tick` (bids). `tick` must be above zero. */
export function floorToTick(price: string, tick: string): string {
  const p = parse(price)
  const t = parse(tick)
  const scale = Math.max(p.scale, t.scale)
  const pn = rescale(p, scale)
  const tn = rescale(t, scale)
  if (tn === ZERO) return price
  return fromUnits((pn / tn) * tn, scale)
}

/** Round a price UP to a multiple of `tick` (asks). */
export function ceilToTick(price: string, tick: string): string {
  const p = parse(price)
  const t = parse(tick)
  const scale = Math.max(p.scale, t.scale)
  const pn = rescale(p, scale)
  const tn = rescale(t, scale)
  if (tn === ZERO) return price
  const q = pn / tn
  return fromUnits((pn % tn === ZERO ? q : q + ONE) * tn, scale)
}
