/**
 * Small pure helpers of the Portfolio section: masking, number splitting, tab ids, the chart model.
 * No React, no data calls.
 */
import { getMode, isEnabled, type HistoryPoint, type HistoryRange, type Network } from "@/fusion/data"
import { formatUsd, MINUS } from "@/fusion/lib/format"

/** What replaces an amount when the user hides balances. */
export const DOTS = "••••"
/** The big net worth when hidden: "$••••••". */
export const DOTS_BIG = "$••••••"

export function maskText(hidden: boolean, text: string): string {
  return hidden ? DOTS : text
}

/** "$397.53" gives `{ head: "$397", tail: ".53" }`. The tail is dimmed on the page. */
export function splitDecimals(text: string): { head: string; tail: string } {
  const i = text.lastIndexOf(".")
  return i < 0 ? { head: text, tail: "" } : { head: text.slice(0, i), tail: text.slice(i) }
}

export const NETWORK_NAME: Record<Network, string> = { mainnet: "Monad Mainnet", testnet: "Monad Testnet" }

export type SectionId = "balances" | "breakdown" | "lending" | "open" | "fills" | "orders" | "transfers"

export const DESKTOP_TABS: ReadonlyArray<{ value: SectionId; label: string }> = [
  { value: "balances", label: "Balances" },
  { value: "lending", label: "Lending" },
  { value: "open", label: "Open orders" },
  { value: "fills", label: "Fill history" },
  { value: "orders", label: "Order history" },
  { value: "transfers", label: "Deposits & withdrawals" },
]

/** Mobile has the Breakdown section as well (it is a card on desktop). */
export const MOBILE_TABS: ReadonlyArray<{ value: SectionId; label: string }> = [
  { value: "balances", label: "Balances" },
  { value: "breakdown", label: "Breakdown" },
  { value: "lending", label: "Lending" },
  { value: "open", label: "Open orders" },
  { value: "fills", label: "Fill history" },
  { value: "orders", label: "Order history" },
  { value: "transfers", label: "Deposits & withdrawals" },
]

/** Open orders needs the limit service. History tabs are available in mock mode. */
export function visibleTabs(desktop: boolean): ReadonlyArray<{ value: SectionId; label: string }> {
  const list = desktop ? DESKTOP_TABS : MOBILE_TABS
  const limitOn = isEnabled("limit")
  const historyOn = getMode("portfolio") === "mock"
  return list.filter(({ value }) => {
    if (value === "open") return limitOn
    if (value === "fills" || value === "orders" || value === "transfers") return historyOn
    return true
  })
}

/** Reads `?tab=`. `breakdown` is a mobile section: desktop falls back to Balances. A hidden tab falls back to Balances. */
export function parseSection(value: string | null | undefined, desktop: boolean): SectionId {
  const list = visibleTabs(desktop)
  const hit = list.find((t) => t.value === value)
  return hit ? hit.value : "balances"
}

export const EMPTY_COPY: Record<"balances" | "lending" | "open" | "fills" | "orders" | "transfers", { title: string; body: string }> = {
  balances: { title: "No tokens yet", body: "Deposit MON or tokens from another wallet or an exchange to get started." },
  lending: { title: "No lending activity", body: "Assets you supply or borrow will appear here." },
  open: { title: "No open orders", body: "Limit orders you place will appear here." },
  fills: { title: "No fills yet", body: "Filled trades will appear here." },
  orders: { title: "No order history", body: "Your past orders will appear here." },
  transfers: { title: "No deposits or withdrawals", body: "Money you send to this wallet or out of it will appear here." },
}

export const HISTORY_EMPTY = "History builds from your first day of activity."

// ---------------------------------------------------------------------------------------------------------------
// Allocation colours (Breakdown bar and dots). Fixed for the known tokens, so a token keeps its colour on every wallet.
// ---------------------------------------------------------------------------------------------------------------
const KNOWN_COLOURS: Record<string, string> = { USDC: "#C9CCDA", USDT0: "#C9CCDA", WMON: "#9C9FAC", MON: "#6E7184" }
const SPARE_COLOURS = ["#C9CCDA", "#9C9FAC", "#6E7184", "#4F5266"]
export const OTHER_COLOUR = "#3A3B48"

/** One colour for each symbol. Unknown symbols take the next colour that no known symbol on this page uses. */
export function allocationColours(symbols: readonly string[]): Record<string, string> {
  const out: Record<string, string> = {}
  const used = new Set<string>()
  for (const s of symbols) {
    const c = KNOWN_COLOURS[s]
    if (c) {
      out[s] = c
      used.add(c)
    }
  }
  let next = 0
  for (const s of symbols) {
    if (out[s]) continue
    while (next < SPARE_COLOURS.length && used.has(SPARE_COLOURS[next])) next += 1
    out[s] = SPARE_COLOURS[next] ?? OTHER_COLOUR
    used.add(out[s])
  }
  return out
}

// ---------------------------------------------------------------------------------------------------------------
// Chart model. Port of `chartOf` in G-Portfolio.dc.html: the same padding, ticks and date positions.
// ---------------------------------------------------------------------------------------------------------------
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]

/** "28 Sep", or "28 Sep 04:00" with `withTime`. Local time of the device. */
export function dayLabel(time: number, withTime = false): string {
  const d = new Date(time)
  // The example history is dated in UTC, as the boards are, so every viewer sees the same dates. Real history uses the device zone.
  const utc = getMode("portfolio") === "mock"
  const day = utc ? d.getUTCDate() : d.getDate()
  const month = MONTHS[utc ? d.getUTCMonth() : d.getMonth()]
  const base = `${day} ${month}`
  if (!withTime) return base
  return `${base} ${String(utc ? d.getUTCHours() : d.getHours()).padStart(2, "0")}:00`
}

export const RANGE_OPTIONS: ReadonlyArray<{ value: HistoryRange; label: string }> = [
  { value: "1d", label: "1D" },
  { value: "1w", label: "1W" },
  { value: "all", label: "All" },
]

/** "past 24 hours", "past week", "since 24 Sep". */
export function periodLabel(range: HistoryRange, firstTime: number | null): string {
  if (range === "1d") return "past 24 hours"
  if (range === "1w") return "past week"
  return firstTime === null ? "all time" : `since ${dayLabel(firstTime)}`
}

export interface ChartTick {
  /** Percent from the top of the plot. */
  top: number
  /** Dollar value, rounded to the tick step. */
  value: number
  label: string
}

export interface ChartModel {
  /** SVG points in a 100 x 100 box. */
  line: string
  area: string
  /** Percent from the top for the start line and the last dot. */
  startTop: number
  lastTop: number
  /** The P/L view only: percent from the top of the $0 line. The line and the area are green above it and red below it. */
  zeroTop: number | null
  ticks: ChartTick[]
  dates: Array<{ left: number; tx: string; label: string }>
  /** One column for each point, for hover. */
  columns: Array<{ left: number; width: number }>
  /** Position of each point in percent. */
  xs: number[]
  ys: number[]
  count: number
}

/** What the history card draws: the net worth, or the profit and loss since the start of the range. */
export type HistoryMode = "value" | "pl"

export const MODE_OPTIONS: ReadonlyArray<{ value: HistoryMode; label: string }> = [
  { value: "value", label: "Value" },
  { value: "pl", label: "P/L" },
]

/**
 * Profit and loss since the first point: the value change minus the change in net deposits (`flowUsd`), so money sent in or out
 * is not profit or loss. A point with no `flowUsd` counts as no deposits. The result keeps `time` and puts the P/L in `usd`.
 */
export function plPoints(points: readonly HistoryPoint[]): HistoryPoint[] {
  if (points.length === 0) return []
  const usd0 = Number(points[0].usd)
  const flow0 = Number(points[0].flowUsd ?? 0)
  return points.map((p) => ({ time: p.time, usd: String(Math.round((Number(p.usd) - usd0 - (Number(p.flowUsd ?? 0) - flow0)) * 1e6) / 1e6) }))
}

/**
 * The P/L at the last point, and its percent by the Modified Dietz method: the P/L divided by the start value plus each
 * deposit or withdrawal weighted by the part of the range it was in the wallet. So a deposit made near the end adds little to the base.
 */
export function plChange(points: readonly HistoryPoint[]): { amount: string; percent: number | null; up: boolean } | null {
  if (points.length < 2) return null
  const pl = plPoints(points)
  const last = pl[pl.length - 1].usd
  const t0 = points[0].time
  const span = points[points.length - 1].time - t0
  let base = Number(points[0].usd)
  for (let i = 1; i < points.length; i++) {
    const flow = Number(points[i].flowUsd ?? 0) - Number(points[i - 1].flowUsd ?? 0)
    if (flow !== 0 && span > 0) base += flow * ((points[points.length - 1].time - points[i].time) / span)
  }
  return { amount: last, percent: base > 0 ? (Number(last) / base) * 100 : null, up: Number(last) >= 0 }
}

/**
 * `hidden` masks the tick labels with dots. `signed` is the P/L view: the ticks read "+$5", "$0" and "-$5", the ticks always
 * include $0, and the area runs from the line to $0 (`zeroTop`).
 */
export function buildChart(points: readonly HistoryPoint[], opts: { mobile: boolean; range: HistoryRange; hidden: boolean; signed?: boolean }): ChartModel | null {
  const n = points.length
  if (n < 2) return null
  const values = points.map((p) => Number(p.usd))
  let lo = Math.min(...values)
  let hi = Math.max(...values)
  const pad = (hi - lo) * 0.12 || 1
  lo -= pad
  hi += pad
  const y = (v: number) => (1 - (v - lo) / (hi - lo)) * 100
  const x = (i: number) => (i / (n - 1)) * 100
  const xs = values.map((_, i) => x(i))
  const ys = values.map((v) => y(v))
  const line = xs.map((px, i) => `${px.toFixed(2)},${ys[i].toFixed(2)}`).join(" ")

  // Ticks: the largest step that gives at least 3 values, then the 3 nearest the middle.
  const STEPS = [10, 5, 2, 1, 0.5]
  let step = 0.5
  let ticks: number[] = []
  for (const s of STEPS) {
    const c: number[] = []
    for (let k = Math.ceil(lo / s); k * s <= hi + 1e-9; k++) c.push(k * s)
    if (c.length >= 3 && s <= (hi - lo) / 3.5) {
      step = s
      ticks = c
      break
    }
  }
  if (ticks.length > 3) {
    const mid = (lo + hi) / 2
    // P/L: only the windows of 3 that hold $0.
    const zero = opts.signed ? ticks.findIndex((t) => Math.abs(t) < 1e-9) : -1
    let best = -1
    ticks.forEach((t, i) => {
      if (i < 1 || i > ticks.length - 2) return
      if (zero >= 0 && Math.abs(i - zero) > 1) return
      if (best < 0 || Math.abs(t - mid) < Math.abs(ticks[best] - mid)) best = i
    })
    ticks = ticks.slice(best - 1, best + 2)
  }
  const tickObjs: ChartTick[] = ticks.map((t) => ({
    top: y(t),
    value: t,
    label: opts.hidden ? DOTS : tickLabel(t, step, !!opts.signed),
  }))

  const idx = opts.mobile ? [0, n - 1] : [0, Math.round((n - 1) / 3), Math.round((2 * (n - 1)) / 3), n - 1]
  const withTime = opts.range === "1d"
  const dates = idx.map((i) => ({
    left: x(i),
    tx: i === 0 ? "0" : i === n - 1 ? "-100%" : "-50%",
    label: dayLabel(points[i].time, withTime),
  }))
  const w = 100 / (n - 1)
  const columns = xs.map((px) => ({ left: Math.max(0, px - w / 2), width: w }))
  const zeroTop = opts.signed ? y(0) : null
  const base = zeroTop === null ? "100" : zeroTop.toFixed(2)
  return { line, area: `0,${base} ${line} 100,${base}`, startTop: ys[0], lastTop: ys[n - 1], zeroTop, ticks: tickObjs, dates, columns, xs, ys, count: n }
}

function tickLabel(t: number, step: number, signed: boolean): string {
  if (!signed) return `$${step < 1 ? t.toFixed(1) : Math.round(t)}`
  const abs = step < 1 ? Math.abs(t).toFixed(1) : String(Math.round(Math.abs(t)))
  if (Number(abs) === 0) return "$0"
  return `${t < 0 ? MINUS : "+"}$${abs}`
}

/** "+$8.20", "−$3.10". Hidden gives the dots after the sign. */
export function signedUsd(amount: string, hidden: boolean): string {
  const neg = Number(amount) < 0
  const abs = neg ? amount.replace(/^-/, "") : amount
  return `${neg ? MINUS : "+"}${hidden ? DOTS : formatUsd(abs)}`
}

/** "(+2.11%)" or "(−0.40%)". `null` percent gives an empty string. */
export function signedPct(percent: number | null): string {
  if (percent === null) return ""
  const neg = percent < 0
  return `(${neg ? MINUS : "+"}${Math.abs(percent).toFixed(2)}%)`
}
