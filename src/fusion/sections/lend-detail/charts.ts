/**
 * Chart math for the Rates chart and the Interest model chart. Pure functions (port of `apyChart` and `modelChart`
 * in design-v2/project/L2-Lend-Detail.dc.html). Coordinates are percent of the plot box.
 */
import type { InterestModel, RatePoint, RateRange } from "../../data"

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
const pad2 = (n: number) => (n < 10 ? "0" : "") + n

/** "5 Oct" or "5 Oct 14:00" (UTC, as the boards). */
export function chartDate(ms: number, withTime: boolean): string {
  const d = new Date(ms)
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}${withTime ? ` ${pad2(d.getUTCHours())}:00` : ""}`
}

/** "past 24 hours", "past week", "past 30 days": from the real span of the points. */
export function periodLabel(range: RateRange, points: readonly RatePoint[]): string {
  if (range === "1d") return "past 24 hours"
  const span = points.length > 1 ? points[points.length - 1].time - points[0].time : 0
  const days = Math.max(1, Math.round(span / 86_400_000))
  if (range === "1w" && days >= 6) return "past week"
  if (range === "all" && days >= 28 && days <= 31) return "past 30 days"
  return days <= 1 ? "past 24 hours" : `past ${days} days`
}

export interface RateChartModel {
  sLine: string
  bLine: string
  area: string
  /** Percent from the top. */
  sTop: number
  bTop: number
  sLabel: string
  bLabel: string
  sLabelTransform: string
  bLabelTransform: string
  ticks: Array<{ top: number; label: string }>
  dates: Array<{ left: number; shift: string; label: string }>
  sUp: boolean | null
  bUp: boolean | null
  sChange: string
  bChange: string
  period: string
  /** Value at the point `at` (hover) or the last point. */
  at: (i: number) => { s: string; b: string; u: string; when: string; left: number; sTop: number; bTop: number }
  count: number
}

/** Short histories repeat a day ("6 Oct, 6 Oct"). Keep the first of a repeat, but let the last point win so the axis ends at the newest time. */
function dedupeDates(list: Array<{ left: number; shift: string; label: string; last: boolean }>): RateChartModel["dates"] {
  const out: typeof list = []
  for (const item of list) {
    const prev = out[out.length - 1]
    if (prev && prev.label === item.label) {
      if (item.last) out[out.length - 1] = item
      continue
    }
    out.push(item)
  }
  return out.map(({ left, shift, label }) => ({ left, shift, label }))
}

const STEPS = [5, 2, 1, 0.5, 0.2, 0.1, 0.05, 0.02, 0.01]

/** `plotPx` is the mobile plot height in pixels (used to keep the end labels clear of the date row). */
export function rateChart(points: readonly RatePoint[], range: RateRange, mobile: boolean, plotPx = 180): RateChartModel | null {
  const n = points.length
  if (n < 2) return null
  const sv = points.map((p) => p.supplyApy)
  const bv = points.map((p) => p.borrowApy)
  const uv = points.map((p) => p.utilization)
  let lo = Math.min(...sv, ...bv)
  let hi = Math.max(...sv, ...bv)
  const pad = (hi - lo) * 0.12 || 0.1
  lo -= pad
  hi += pad
  // APY never goes below 0, and rates a few hundredths of a point apart must not fill the whole plot: keep at least 1 point of span.
  const MIN_SPAN = 1
  if (lo < 0) lo = 0
  if (hi - lo < MIN_SPAN) {
    const mid = (hi + lo) / 2
    lo = Math.max(0, mid - MIN_SPAN / 2)
    hi = lo + MIN_SPAN
  }
  const y = (v: number) => (1 - (v - lo) / (hi - lo)) * 100
  const x = (i: number) => (i / (n - 1)) * 100
  const mk = (vals: number[]) => vals.map((v, i) => `${x(i).toFixed(2)},${y(v).toFixed(2)}`).join(" ")
  const sLine = mk(sv)
  const bLine = mk(bv)

  let step = 0.05
  let ticks: number[] = []
  for (const st of STEPS) {
    const c: number[] = []
    for (let tv = Math.ceil(lo / st) * st; tv <= hi + 1e-9; tv += st) c.push(tv)
    if (c.length >= 3 && st <= (hi - lo) / 3.5) {
      step = st
      ticks = c
      break
    }
  }
  if (ticks.length > 3) {
    const mid = (lo + hi) / 2
    let bi = 1
    ticks.forEach((t, i) => {
      if (i >= 1 && i <= ticks.length - 2 && Math.abs(t - mid) < Math.abs(ticks[bi] - mid)) bi = i
    })
    ticks = ticks.slice(bi - 1, bi + 2)
  }
  const dec = step >= 1 ? 0 : step >= 0.1 ? 1 : 2
  const withTime = range === "1d"
  const idx = mobile ? [0, n - 1] : [0, Math.round((n - 1) / 3), Math.round((2 * (n - 1)) / 3), n - 1]
  const sLast = sv[n - 1]
  const bLast = bv[n - 1]
  const sTop = y(sLast)
  const bTop = y(bLast)
  const change = (a: number, b: number) => {
    const d = b - a
    if (d === 0) return { up: null, text: "0.00 pts" }
    return { up: d > 0, text: `${d > 0 ? "+" : "−"}${Math.abs(d).toFixed(2)} pts` }
  }
  const sc = change(sv[0], sLast)
  const bc = change(bv[0], bLast)
  const sAbove = sTop <= bTop
  const above = "translateY(calc(-100% - 6px))"
  let sLabelTransform: string
  let bLabelTransform: string
  if (mobile) {
    // End labels stay inside the plot box: the lower line's label goes below its line only when there is room above the
    // date row, otherwise it sits above its line and the upper label lifts clear of it.
    const plotH = Math.max(60, plotPx)
    const LABEL = 18
    const lowTop = Math.max(sTop, bTop)
    const roomBelow = ((100 - lowTop) / 100) * plotH >= 22 + LABEL
    const gapPx = (Math.abs(sTop - bTop) / 100) * plotH
    const lift = roomBelow ? 0 : Math.max(0, LABEL + 8 - gapPx)
    const upper = lift > 0 ? `translateY(calc(-100% - ${6 + Math.round(lift)}px))` : above
    const lower = roomBelow ? "translateY(22px)" : above
    sLabelTransform = sAbove ? upper : lower
    bLabelTransform = sAbove ? lower : upper
  } else {
    const low = "translateY(6px)"
    const close = Math.abs(sTop - bTop) < 12
    sLabelTransform = close ? (sAbove ? above : low) : "translateY(-50%)"
    bLabelTransform = close ? (sAbove ? low : above) : "translateY(-50%)"
  }
  return {
    sLine,
    bLine,
    area: `0,100 ${sLine} 100,100`,
    sTop,
    bTop,
    sLabel: `Supply ${sLast.toFixed(2)}%`,
    bLabel: `Borrow ${bLast.toFixed(2)}%`,
    sLabelTransform,
    bLabelTransform,
    ticks: ticks.map((t) => ({ top: y(t), label: `${t.toFixed(dec)}%` })),
    dates: dedupeDates(idx.map((i) => ({ left: x(i), shift: i === 0 ? "0" : i === n - 1 ? "-100%" : "-50%", label: chartDate(points[i].time, withTime), last: i === n - 1 }))),
    sUp: sc.up,
    bUp: bc.up,
    sChange: sc.text,
    bChange: bc.text,
    period: periodLabel(range, points),
    count: n,
    at: (i) => {
      const k = Math.min(n - 1, Math.max(0, i))
      return {
        s: `${sv[k].toFixed(2)}%`,
        b: `${bv[k].toFixed(2)}%`,
        u: `${uv[k].toFixed(1)}%`,
        when: chartDate(points[k].time, true),
        left: x(k),
        sTop: y(sv[k]),
        bTop: y(bv[k]),
      }
    },
  }
}

export interface ModelChartModel {
  sPts: string
  bPts: string
  grid: Array<{ top: number; label: string }>
  xs: Array<{ left: number; shift: string; label: string }>
  /** Percent from the left. */
  currentLeft: number
  optimalLeft: number
  sOptTop: number
  bOptTop: number
  optimalBorrow: string
  maxBorrow: string
  optimalSupply: string
}

const yTop = (v: number, max: number) => 4 + (1 - v / max) * 92
const fmtPts = (a: Array<[number, number]>) => a.map((p) => `${p[0].toFixed(2)},${p[1].toFixed(2)}`).join(" ")

export function modelChart(model: InterestModel, mobile: boolean): ModelChartModel | null {
  const pts = model.points
  if (pts.length < 2) return null
  const peak = Math.max(...pts.map((p) => Math.max(p.borrowApy, p.supplyApy)))
  // The y axis tops at a multiple of 20. The boards show 80% for the live curve (borrow 79.00% at 100% utilization).
  const max = Math.max(20, Math.ceil(peak / 20) * 20)
  const s = pts.map((p) => [p.utilization, yTop(p.supplyApy, max)] as [number, number])
  const b = pts.map((p) => [p.utilization, yTop(p.borrowApy, max)] as [number, number])
  const opt = model.optimalUtilization
  const optPoint = pts.reduce((a, p) => (Math.abs(p.utilization - opt) < Math.abs(a.utilization - opt) ? p : a), pts[0])
  const last = pts[pts.length - 1]
  const xv = mobile ? [0, 25, 50, 75, 100] : [0, 20, 40, 60, 80, 100]
  const gridValues = [1, 0.75, 0.5, 0.25, 0].map((f) => f * max)
  return {
    sPts: fmtPts(s),
    bPts: fmtPts(b),
    grid: gridValues.map((v) => ({ top: yTop(v, max), label: `${Math.round(v)}%` })),
    xs: xv.map((v, k) => ({ left: v, shift: k === 0 ? "0" : k === xv.length - 1 ? "-100%" : "-50%", label: `${v}%` })),
    currentLeft: Math.min(100, Math.max(0, model.currentUtilization)),
    optimalLeft: opt,
    sOptTop: yTop(optPoint.supplyApy, max),
    bOptTop: yTop(optPoint.borrowApy, max),
    optimalBorrow: `${optPoint.borrowApy.toFixed(2)}%`,
    maxBorrow: `${last.borrowApy.toFixed(2)}%`,
    optimalSupply: `${optPoint.supplyApy.toFixed(2)}%`,
  }
}
