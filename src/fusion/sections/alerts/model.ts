/**
 * Price alerts: copy, number rules and small pure helpers. No React, no network.
 *
 * Source: design-v2/docs/06-price-alerts.md (N-Alerts-*), design-v2/build/ctx/APP-MAP-06-08.md section A.
 * Every user facing string of the boards is a constant here, so the components never retype copy.
 */
import { addDecimal, cmpDecimal, decimalToNumber, isDecimal, mulDecimal, truncateDecimal } from "@/fusion/data/live/swap.math"
import type { AlertCondition, Decimal, PriceAlert } from "@/fusion/data"
import { sanitizeAmountInput } from "@/fusion/lib/format"

// Copy (boards) -----------------------------------------------------------------------------------------------

export const COPY = {
  title: "Price alert",
  price: "Price",
  note: "Alerts fire once, then turn off.",
  create: "Create alert",
  close: "Close",
  askText: "Turn on notifications so we can tell you when the price is hit.",
  askButton: "Turn on notifications",
  denied: "Notifications are blocked in your browser settings. We'll show alerts while Gwei is open.",
  installTitle: "Add Gwei to your Home Screen to get alerts on iPhone.",
  installUntil: "Until then, alerts show while Gwei is open.",
  toastSet: "Alert set",
  toastRemoved: "Alert removed",
  viewAlerts: "View alerts",
  undo: "Undo",
  trade: "Trade",
  dismiss: "Dismiss",
  firedLine: (price: string) => `Now ${price}. Tap to trade.`,
  sectionTitle: "Price alerts",
  emptyTitle: "No alerts yet.",
  emptyLine: "Set one from any chart's bell.",
  remove: "Remove alert",
  /** Not on a board: the three error lines below keep the tone of the boards. */
  pushFailed: "Couldn’t turn on notifications. Try again.",
  createFailed: "Couldn’t set the alert. Try again.",
  removeFailed: "Couldn’t remove the alert. Try again.",
  restoreFailed: "Couldn’t bring the alert back. Try again.",
  loadFailed: "Couldn’t load your alerts.",
  tryAgain: "Try again",
} as const

export const CONDITIONS: ReadonlyArray<{ value: AlertCondition; label: string }> = [
  { value: "above", label: "Above" },
  { value: "below", label: "Below" },
]

/** Chip distances in percent. Above sets the price over the current price, Below under it. */
export const CHIP_STEPS: Record<AlertCondition, readonly number[]> = { above: [5, 10, 25], below: [-5, -10, -25] }
/** The default price is 5% away from the current price. */
export const DEFAULT_STEP: Record<AlertCondition, number> = { above: 5, below: -5 }

/** How long "Alert set" and "Alert removed" stay. The Undo window is the same 5 s. */
export const TOAST_MS = 5000

export const SETTINGS_HREF = "/settings/alerts"

// Numbers -----------------------------------------------------------------------------------------------------

const MIN_DECIMALS = 6
const MAX_DECIMALS = 18

/**
 * Decimals for a price. The boards show 6. A price under 0.0001 would lose its digits at 6, so it keeps 4 significant digits
 * (0.000015 shows as 0.00001500). Never more than 18.
 */
export function priceDecimals(reference: Decimal | null | undefined): number {
  if (!reference || !isDecimal(reference)) return MIN_DECIMALS
  const frac = reference.split(".")[1] ?? ""
  const zeros = /^0*/.exec(frac)?.[0].length ?? 0
  const int = reference.split(".")[0] ?? "0"
  if (int !== "0" && int !== "") return MIN_DECIMALS
  return Math.min(MAX_DECIMALS, Math.max(MIN_DECIMALS, zeros + 4))
}

/** Round half up to `dp` places and keep the trailing zeros: ("0.0360528", 6) gives "0.036053", ("0.03605", 6) gives "0.036050". */
export function fixedDecimal(value: Decimal, dp: number): Decimal {
  if (!isDecimal(value)) return value
  const half = `0.${"0".repeat(dp)}5`
  const cut = truncateDecimal(addDecimal(value, half), dp)
  const [int, frac = ""] = cut.split(".")
  return dp === 0 ? int : `${int}.${frac.padEnd(dp, "0")}`
}

/** The price `pct` percent away from `now`, rounded to the price decimals of `now`. */
export function priceAtPct(now: Decimal, pct: number): Decimal {
  return fixedDecimal(mulDecimal(now, String((100 + pct) / 100)), priceDecimals(now))
}

/** "now" and toast prices: the stored or streamed value at the price decimals. */
export function displayPrice(value: Decimal | null | undefined): string {
  if (!value || !isDecimal(value)) return ""
  return fixedDecimal(value, priceDecimals(value))
}

/** Integer digits that the price field accepts. A longer entry would not fit the field and is never a real price. */
export const MAX_INT_DIGITS = 10
/** The distance label hides above this many percent: "+359554954243.71% from now" says nothing. */
export const MAX_DISTANCE_PCT = 9999

/** The text of the price field: digits and one dot, at most the price decimals of `now` and at most `MAX_INT_DIGITS` integer digits. */
export function limitPriceInput(raw: string, reference: Decimal | null | undefined): string {
  const cleaned = sanitizeAmountInput(raw, priceDecimals(reference))
  const dot = cleaned.indexOf(".")
  const int = dot === -1 ? cleaned : cleaned.slice(0, dot)
  if (int.length <= MAX_INT_DIGITS) return cleaned
  return int.slice(0, MAX_INT_DIGITS) + (dot === -1 ? "" : cleaned.slice(dot))
}

/** "+5.00% from now". Empty while the price or the current price is not a number above zero, or when the distance is beyond `MAX_DISTANCE_PCT`. */
export function distanceLabel(price: string, now: Decimal | null): string {
  if (!now || !isDecimal(price) || !isDecimal(now)) return ""
  const p = decimalToNumber(price)
  const n = decimalToNumber(now)
  if (p === null || n === null || n <= 0) return ""
  const pct = (p / n - 1) * 100
  if (Math.abs(pct) > MAX_DISTANCE_PCT) return ""
  return `${pct >= 0 ? "+" : "-"}${Math.abs(pct).toFixed(2)}% from now`
}

export type PriceIssue = "wrong_side" | "invalid" | null

/**
 * `wrong_side`: the price is on the wrong side of the current price (Above needs a higher price, Below a lower one).
 * `invalid`: no number above zero yet (no error line, the button stays grey).
 */
export function priceIssue(condition: AlertCondition, price: string, now: Decimal | null): PriceIssue {
  if (!isDecimal(price) || cmpDecimal(price, "0") <= 0) return "invalid"
  if (!now || !isDecimal(now)) return "invalid"
  const wrong = condition === "above" ? cmpDecimal(price, now) <= 0 : cmpDecimal(price, now) >= 0
  return wrong ? "wrong_side" : null
}

export function wrongSideText(condition: AlertCondition, now: Decimal): string {
  return `Pick a price ${condition} ${displayPrice(now)}.`
}

export function limitText(limit: number): string {
  return `You have ${limit} alerts. Remove one to add another.`
}

// Alert text --------------------------------------------------------------------------------------------------

/** "WMON / USDC" gives { base: "WMON", quote: "USDC" }. */
export function splitPair(label: string): { base: string; quote: string } {
  const [base = label, quote = ""] = label.split(" / ")
  return { base: base.trim(), quote: quote.trim() }
}

/** "WMON above 0.036053 USDC": the line of the "Alert set" toast. */
export function setLine(pairLabel: string, condition: AlertCondition, price: Decimal): string {
  const { base, quote } = splitPair(pairLabel)
  return `${base} ${condition} ${displayPrice(price)}${quote ? ` ${quote}` : ""}`
}

/** "WMON is above 0.036053 USDC": the title of the fired toast and of the system notification. */
export function firedTitle(alert: PriceAlert): string {
  const { base, quote } = splitPair(alert.pairLabel)
  return `${base} is ${alert.condition} ${displayPrice(alert.price)}${quote ? ` ${quote}` : ""}`
}

// List text ---------------------------------------------------------------------------------------------------

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
const two = (n: number) => (n < 10 ? `0${n}` : String(n))

/** "7 Oct 14:20" in the device time zone. */
export function stampText(ms: number | null | undefined): string {
  if (ms === null || ms === undefined) return ""
  const d = new Date(ms)
  if (Number.isNaN(d.getTime())) return ""
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${two(d.getHours())}:${two(d.getMinutes())}`
}

/** "2 active, 1 triggered". With no triggered alert: "2 active". */
export function summaryText(summary: { active: number; triggered: number }): string {
  return `${summary.active} active${summary.triggered > 0 ? `, ${summary.triggered} triggered` : ""}`
}

/** The condition line of a row: "Above 0.036053". The stored price shows as it is. */
export function conditionText(alert: Pick<PriceAlert, "condition" | "price">): string {
  return `${alert.condition === "above" ? "Above" : "Below"} ${alert.price}`
}

/** The status text of a triggered row: "Triggered 7 Oct 11:42". */
export function triggeredText(alert: Pick<PriceAlert, "triggeredAt" | "createdAt">): string {
  const stamp = stampText(alert.triggeredAt ?? alert.createdAt)
  return stamp ? `Triggered ${stamp}` : "Triggered"
}
