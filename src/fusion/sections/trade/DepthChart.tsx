"use client"

/**
 * Depth chart (N-Trade-Depth, N-Trade-Depth-Mobile): total bids and asks at each price, drawn from the order book levels.
 * Bids and asks use green and red because they are the buy and sell sides of the book (owner exception). Hover shows the
 * price and the total at the pointer. No book gives "No depth to show".
 */
import { useMemo, useRef, useState } from "react"

import { useDepth, useMonUsd, type DepthSeries, type PairRef } from "@/fusion/data"
import { cn } from "@/fusion/lib/cn"
import { MISSING, formatPrice } from "@/fusion/lib/format"
import { Spinner } from "@/fusion/ui"

import { spreadText } from "./lib"
import { NoBook } from "./OrderBook"
import { useTradeUi } from "./state"

type Pt = [number, number]

interface Model {
  xmin: number
  xmax: number
  ymax: number
  mid: number
  bidLine: Pt[]
  askLine: Pt[]
  bidArea: Pt[]
  askArea: Pt[]
  bids: Array<{ price: number; cum: number }>
  asks: Array<{ price: number; cum: number }>
  yTicks: number[]
  xTicks: number[]
}

function niceStep(max: number, count: number): number {
  const raw = max / count
  const pow = Math.pow(10, Math.floor(Math.log10(raw)))
  const f = raw / pow
  const nice = f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10
  return nice * pow
}

function buildModel(depth: DepthSeries, k: number): Model | null {
  const bids = depth.bids.map((p) => ({ price: p.price * k, cum: p.cumulative })).filter((p) => p.price > 0)
  const asks = depth.asks.map((p) => ({ price: p.price * k, cum: p.cumulative })).filter((p) => p.price > 0)
  if (bids.length === 0 && asks.length === 0) return null
  const bestBid = bids[0]?.price ?? asks[0].price
  const bestAsk = asks[0]?.price ?? bids[0].price
  const mid = depth.mid != null ? depth.mid * k : (bestBid + bestAsk) / 2
  const xmin = bids.length ? bids[bids.length - 1].price : mid * 0.9
  const xmax = asks.length ? asks[asks.length - 1].price : mid * 1.1
  const maxCum = Math.max(bids[bids.length - 1]?.cum ?? 0, asks[asks.length - 1]?.cum ?? 0)
  const yStep = niceStep(maxCum * 1.02, 3)
  const ymax = Math.ceil((maxCum * 1.02) / yStep) * yStep
  const span = xmax - xmin || 1
  const X = (p: number): number => ((p - xmin) / span) * 1000
  const Y = (c: number): number => 1000 - (c / ymax) * 1000

  // Bids from the lowest price (left) to the best bid. The total is that of the price at the left edge of each step.
  const bidLine: Pt[] = []
  if (bids.length) {
    const asc = [...bids].reverse()
    bidLine.push([0, Y(asc[0].cum)])
    for (let i = 0; i < asc.length; i += 1) {
      const prev = i === 0 ? asc[0].cum : asc[i - 1].cum
      bidLine.push([X(asc[i].price), Y(prev)])
      bidLine.push([X(asc[i].price), Y(asc[i].cum)])
    }
    bidLine.push([X(mid), Y(asc[asc.length - 1].cum)])
    bidLine.push([X(mid), 1000])
  }
  const askLine: Pt[] = []
  if (asks.length) {
    askLine.push([X(mid), 1000])
    for (let i = 0; i < asks.length; i += 1) {
      const prev = i === 0 ? 0 : asks[i - 1].cum
      askLine.push([X(asks[i].price), Y(prev)])
      askLine.push([X(asks[i].price), Y(asks[i].cum)])
    }
    askLine.push([1000, Y(asks[asks.length - 1].cum)])
  }
  const bidArea: Pt[] = bidLine.length ? [...bidLine, [0, 1000]] : []
  const askArea: Pt[] = askLine.length ? [...askLine, [1000, 1000]] : []

  const yTicks: number[] = []
  for (let v = ymax; v >= 0; v -= yStep) yTicks.push(v)
  const xStep = niceStep(span, 6)
  const xTicks: number[] = []
  for (let v = Math.ceil(xmin / xStep) * xStep; v <= xmax; v += xStep) xTicks.push(v)
  return { xmin, xmax, ymax, mid, bidLine, askLine, bidArea, askArea, bids, asks, yTicks, xTicks }
}

const pts = (p: Pt[]) => p.map(([x, y]) => `${Math.round(x * 10) / 10},${Math.round(y * 10) / 10}`).join(" ")

function compact(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(n >= 10_000_000 ? 0 : 1)}M`.replace(".0M", "M")
  if (n >= 1000) return `${Math.round((n / 1000) * 100) / 100}K`.replace(/(\.\d)0K/, "$1K")
  return String(Math.round(n * 100) / 100)
}

function tickLabel(n: number, span: number): string {
  const dp = span >= 1 ? 2 : span >= 0.1 ? 3 : span >= 0.01 ? 4 : 6
  return n.toFixed(dp)
}

/** Cumulative total at a price: a bid step holds from its price up to the next better bid, an ask step from its price to the next. */
function totalAt(m: Model, price: number): number {
  if (price <= m.mid) {
    const hit = m.bids.find((b) => b.price <= price)
    return hit ? hit.cum : (m.bids[m.bids.length - 1]?.cum ?? 0)
  }
  let cum = 0
  for (const a of m.asks) if (a.price <= price) cum = a.cum
  return cum
}

export function DepthChart({ pair, baseSymbol, label: pairLabel, compact: small = false }: { pair: PairRef; baseSymbol: string; /** "APR / USDC": the mobile empty state names the pair (N-Trade-NoBook-Mobile). */ label?: string; compact?: boolean }) {
  const ui = useTradeUi()
  const query = useDepth(pair)
  const monUsd = useMonUsd().data ?? null
  const k = ui.quoteCcy === "MON" && monUsd ? 1 / Number(monUsd) : 1
  const depth = query.data
  const model = useMemo(() => (depth ? buildModel(depth, k) : null), [depth, k])
  const plotRef = useRef<HTMLDivElement>(null)
  const [hover, setHover] = useState<{ x: number; y: number } | null>(null)

  if (query.isError && !depth) {
    return (
      <div role="alert" className="flex min-h-0 flex-1 items-center justify-center text-fu-14 font-semibold text-fu-text">
        Couldn’t load the depth chart.
      </div>
    )
  }
  if (!depth) {
    return (
      <div role="status" aria-busy="true" aria-label="Loading chart" className="flex min-h-0 flex-1 items-center justify-center">
        <Spinner size={24} />
      </div>
    )
  }
  if (!model && small && pairLabel) return <NoBook symbol={pairLabel} mobile />
  if (!model) {
    return (
      <div role="status" className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 text-center">
        <span className="flex h-12 w-12 items-center justify-center rounded-fu-round text-fu-text-2">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M5 19v-5M10 19V9M15 19v-3M20 19H3" />
          </svg>
        </span>
        <p className="m-0 text-fu-14 font-bold text-fu-text">No depth to show</p>
      </div>
    )
  }

  const span = model.xmax - model.xmin
  const left = (p: number) => ((p - model.xmin) / span) * 100
  const midLeft = left(model.mid)
  const label = `Depth chart. Bids from ${formatPrice(model.bids[0]?.price ?? model.mid, { currency: "", decimals: 6 }).text} down to ${formatPrice(model.xmin, { currency: "", decimals: 6 }).text}, ${compact(model.bids[model.bids.length - 1]?.cum ?? 0)} ${baseSymbol}. Asks from ${formatPrice(model.asks[0]?.price ?? model.mid, { currency: "", decimals: 6 }).text} up to ${formatPrice(model.xmax, { currency: "", decimals: 6 }).text}, ${compact(model.asks[model.asks.length - 1]?.cum ?? 0)} ${baseSymbol}.`
  const hoverPrice = hover ? model.xmin + hover.x * span : null
  const hoverTotal = hoverPrice != null ? totalAt(model, hoverPrice) : null
  const hoverTop = hoverTotal != null ? (1 - hoverTotal / model.ymax) * 100 : 0
  const yLabels = small ? model.yTicks.filter((v) => v > 0).slice(-2) : model.yTicks
  const xLabels = small ? model.xTicks.filter((_, i, a) => a.length <= 4 || i % 2 === 0).slice(0, 4) : model.xTicks.slice(0, 6)
  const spread = spreadText(model.bids[0]?.price, model.asks[0]?.price)

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      {!small && (
        <div className="flex h-4 flex-none items-center gap-4 whitespace-nowrap text-fu-13 text-fu-text-2">
          <span className="flex items-center gap-1.5 text-fu-text">
            <span aria-hidden="true" className="h-2 w-2 rounded-fu-round bg-fu-up" />
            Bids
          </span>
          <span className="flex items-center gap-1.5 text-fu-text">
            <span aria-hidden="true" className="h-2 w-2 rounded-fu-round bg-fu-down" />
            Asks
          </span>
          <span>{spread ? `Spread ${spread}` : MISSING}</span>
          <span className="flex-1" />
          <span>Total ({baseSymbol})</span>
        </div>
      )}
      <div className="flex min-h-0 flex-1 gap-2">
        <div
          ref={plotRef}
          role="img"
          aria-label={label}
          className="relative min-w-0 flex-1"
          onMouseMove={(e) => {
            const r = e.currentTarget.getBoundingClientRect()
            setHover({ x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: 0 })
          }}
          onMouseLeave={() => setHover(null)}
        >
          {model.yTicks.map((v) => (
            <div key={v} className="absolute inset-x-0 h-px bg-fu-grid" style={{ top: `${(1 - v / model.ymax) * 100}%` }} />
          ))}
          <svg viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-hidden="true" className="absolute left-0 top-0 h-full w-full overflow-visible">
            {model.bidArea.length > 0 && <polygon points={pts(model.bidArea)} fill="var(--up-fill)" />}
            {model.bidLine.length > 0 && (
              <polyline points={pts(model.bidLine)} fill="none" stroke="var(--up)" strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
            )}
            {model.askArea.length > 0 && <polygon points={pts(model.askArea)} fill="var(--down-fill)" />}
            {model.askLine.length > 0 && (
              <polyline points={pts(model.askLine)} fill="none" stroke="var(--down)" strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
            )}
          </svg>
          <div className="absolute inset-y-0 w-0 border-l border-dashed border-fu-guide" style={{ left: `${midLeft}%` }} />
          {small && (
            <span className="absolute left-0 top-0.5 flex h-5 items-center gap-3 whitespace-nowrap text-fu-13 leading-4">
              <span className="flex items-center gap-1.5">
                <span aria-hidden="true" className="h-2 w-2 rounded-fu-round bg-fu-up" />
                Bids
              </span>
              <span className="flex items-center gap-1.5">
                <span aria-hidden="true" className="h-2 w-2 rounded-fu-round bg-fu-down" />
                Asks
              </span>
            </span>
          )}
          <span
            className={cn(
              "absolute flex items-center whitespace-nowrap rounded-fu-pill bg-fu-chip px-2 font-bold text-fu-text",
              small ? "top-0.5 ml-1.5 h-5 text-fu-13" : "top-2 h-6 -translate-x-1/2 text-fu-12"
            )}
            style={{ left: `${midLeft}%` }}
          >
            Mid {formatPrice(model.mid, { currency: "", decimals: 6 }).text}
          </span>
          {hover && hoverPrice != null && hoverTotal != null && !small && (
            <>
              <div aria-hidden="true" className="absolute inset-y-0 w-px bg-fu-guide-soft" style={{ left: `${hover.x * 100}%` }} />
              <div aria-hidden="true" className="absolute inset-x-0 h-px bg-fu-guide-soft" style={{ top: `${hoverTop}%` }} />
              <span
                aria-hidden="true"
                className={cn("absolute -ml-[5px] -mt-[5px] box-border h-2.5 w-2.5 rounded-fu-round border-2 border-solid", small ? "bg-fu-ground" : "bg-fu-panel")}
                style={{ left: `${hover.x * 100}%`, top: `${hoverTop}%`, borderColor: hoverPrice <= model.mid ? "var(--up)" : "var(--down)" }}
              />
              <div
                role="status"
                className="absolute flex h-8 items-center whitespace-nowrap rounded-fu-input bg-fu-chip px-3 text-fu-13 font-semibold shadow-fu-pop"
                style={{
                  left: `${hover.x * 100}%`,
                  top: `${hoverTop}%`,
                  transform: hover.x > 0.5 ? "translate(calc(-100% - 12px), -50%)" : "translate(12px, -50%)",
                }}
              >
                Price {formatPrice(hoverPrice, { currency: "", decimals: 6 }).text} · Total {compact(hoverTotal)} {baseSymbol}
              </div>
            </>
          )}
          {small &&
            yLabels.map((v) => (
              <span key={v} className="absolute right-0 -mt-2 text-fu-13 leading-4 text-fu-text-2" style={{ top: `${(1 - v / model.ymax) * 100}%` }}>
                {compact(v)}
              </span>
            ))}
        </div>
        {!small && (
          <div className="relative w-14 flex-none">
            {model.yTicks.map((v) => (
              <span key={v} className="absolute left-0 -translate-y-1/2 text-fu-12 leading-4 text-fu-text-2" style={{ top: `${(1 - v / model.ymax) * 100}%` }}>
                {v === 0 ? "0" : compact(v)}
              </span>
            ))}
          </div>
        )}
      </div>
      <div className="flex h-4 flex-none gap-2">
        <div className="relative min-w-0 flex-1">
          {xLabels.map((v) => (
            <span key={v} className={cn("absolute top-0 -translate-x-1/2 whitespace-nowrap leading-4 text-fu-text-2", small ? "text-fu-13" : "text-fu-12")} style={{ left: `${left(v)}%` }}>
              {tickLabel(v, span)}
            </span>
          ))}
        </div>
        {!small && <div className="w-14 flex-none" />}
      </div>
      {small && <span className="sr-only">{baseSymbol}</span>}
    </div>
  )
}
