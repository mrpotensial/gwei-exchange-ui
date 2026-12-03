"use client"

import { useId, useRef, useState } from "react"

import type { LendMarket, RatePoint, RateRange } from "@/fusion/data"
import { cn } from "@/fusion/lib/cn"

import { rateChart } from "./charts"
import { pct } from "./parts"

function Arrow({ up }: { up: boolean | null }) {
  if (up === null) return null
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={up ? "M12 19V5M6 11l6-6 6 6" : "M12 5v14M6 13l6 6 6-6"} />
    </svg>
  )
}

/**
 * Supply and Borrow APY over time. Port of `apyChart` in L2-Lend-Detail. Desktop shows the change line, the hover tooltip and
 * the y axis. Mobile (`height` set) shows the lines, the end labels and two dates.
 * `points` shorter than 2 draws today's rates as flat lines with "No rate history yet. Showing today’s rates." (`hist: false`).
 */
export function RatesChart({ points, range, market, mobile = false, height }: { points: readonly RatePoint[]; range: RateRange; market: LendMarket; mobile?: boolean; height?: number }) {
  const gid = `apyfill${useId().replace(/[^a-zA-Z0-9]/g, "")}`
  const plot = useRef<HTMLDivElement>(null)
  const [hover, setHover] = useState<number | null>(null)
  const chart = rateChart(points, range, mobile, height !== undefined ? height - 12 : undefined)

  if (!chart) return <FlatRates market={market} mobile={mobile} height={height} />

  const h = hover !== null && hover < chart.count ? chart.at(hover) : null
  const onMove = (e: React.MouseEvent) => {
    const box = plot.current?.getBoundingClientRect()
    if (!box || box.width <= 0) return
    const ratio = Math.min(1, Math.max(0, (e.clientX - box.left) / box.width))
    setHover(Math.round(ratio * (chart.count - 1)))
  }
  const last = chart.at(chart.count - 1)

  const plotBox = (
    <div ref={plot} className={cn("absolute bottom-1.5 left-1.5 top-1.5", mobile ? "right-1" : "right-28")}>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" className="absolute left-0 top-0 h-full w-full overflow-visible">
        <defs>
          <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="var(--text)" stopOpacity="0.14" />
            <stop offset="1" stopColor="var(--text)" stopOpacity="0" />
          </linearGradient>
        </defs>
        <polygon points={chart.area} fill={`url(#${gid})`} />
        <polyline points={chart.bLine} fill="none" stroke="var(--series-2)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        <polyline points={chart.sLine} fill="none" stroke="var(--text)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      </svg>
      <div aria-hidden="true" className="absolute -ml-1 -mt-1 h-2 w-2 rounded-fu-round bg-fu-text" style={{ left: "100%", top: `${chart.sTop}%` }} />
      <div aria-hidden="true" className="absolute -ml-1 -mt-1 h-2 w-2 rounded-fu-round bg-fu-series-2" style={{ left: "100%", top: `${chart.bTop}%` }} />
      <span
        aria-hidden="true"
        className={cn("pointer-events-none absolute whitespace-nowrap text-fu-13 font-semibold text-fu-text", mobile ? "right-2" : "left-full ml-3.5")}
        style={{ top: `${chart.sTop}%`, transform: chart.sLabelTransform, ...(mobile ? { left: "auto" } : null) }}
      >
        {chart.sLabel}
      </span>
      <span
        aria-hidden="true"
        className={cn("pointer-events-none absolute whitespace-nowrap text-fu-13 font-semibold text-fu-series-2", mobile ? "right-2" : "left-full ml-3.5")}
        style={{ top: `${chart.bTop}%`, transform: chart.bLabelTransform, ...(mobile ? { left: "auto" } : null) }}
      >
        {chart.bLabel}
      </span>
      {!mobile && h && (
        <>
          <div aria-hidden="true" className="pointer-events-none absolute bottom-0 top-0 w-px bg-fu-guide-soft" style={{ left: `${h.left}%` }} />
          <div aria-hidden="true" className="pointer-events-none absolute -ml-[5px] -mt-[5px] h-2.5 w-2.5 rounded-fu-round bg-fu-text" style={{ left: `${h.left}%`, top: `${h.sTop}%` }} />
          <div aria-hidden="true" className="pointer-events-none absolute -ml-[5px] -mt-[5px] h-2.5 w-2.5 rounded-fu-round bg-fu-series-2" style={{ left: `${h.left}%`, top: `${h.bTop}%` }} />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-0 flex h-7 items-center whitespace-nowrap rounded-[10px] bg-fu-chip px-3 text-fu-13 font-semibold"
            style={{ left: `${h.left}%`, transform: h.left > 55 ? "translateX(calc(-100% - 12px))" : "translateX(12px)" }}
          >
            {`${h.when} · Supply ${h.s} · Borrow ${h.b} · Utilization ${h.u}`}
          </div>
        </>
      )}
    </div>
  )

  const label = `Supply and Borrow APY over ${chart.period}`

  if (mobile) {
    return (
      <>
        <div role="img" aria-label={label} className="relative flex-none" style={{ height }}>
          {plotBox}
        </div>
        <div aria-hidden="true" className="relative h-5 flex-none">
          <div className="absolute inset-y-0 left-1.5 right-0">
            {chart.dates.map((d) => (
              <span key={d.left} className="absolute top-0 whitespace-nowrap text-fu-13 leading-5 text-fu-text-2" style={{ left: `${d.left}%`, transform: `translateX(${d.shift})` }}>
                {d.label}
              </span>
            ))}
          </div>
        </div>
      </>
    )
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="flex flex-none items-start justify-between gap-4">
        <div className="flex h-6 min-w-0 items-center whitespace-nowrap text-fu-14">
          {h ? (
            <span className="flex items-center gap-2 text-fu-text-2">
              <span>
                <span className="font-semibold text-fu-text">Supply</span> {h.s}
              </span>
              <span>·</span>
              <span>
                <span className="font-semibold text-fu-series-2">Borrow</span> {h.b}
              </span>
              <span>·</span>
              <span>{`${h.when} · Utilization ${h.u}`}</span>
            </span>
          ) : (
            <span className="flex items-center gap-2 text-fu-text-2">
              <span className="flex items-center gap-1">
                <span className="font-semibold text-fu-text">Supply</span>
                <Arrow up={chart.sUp} />
                {chart.sChange}
              </span>
              <span>·</span>
              <span className="flex items-center gap-1">
                <span className="font-semibold text-fu-series-2">Borrow</span>
                <Arrow up={chart.bUp} />
                {chart.bChange}
              </span>
              <span>·</span>
              <span>{chart.period}</span>
            </span>
          )}
        </div>
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-2">
        <div className="flex min-h-0 flex-1 gap-2">
          <div role="img" aria-label={label} className="relative min-w-0 flex-1 cursor-crosshair" onMouseMove={onMove} onMouseLeave={() => setHover(null)}>
            {plotBox}
          </div>
          <div aria-hidden="true" className="relative w-12 flex-none">
            <div className="absolute inset-x-0 bottom-1.5 top-1.5">
              {chart.ticks.map((k) => (
                <span key={k.label} className="absolute right-0 -translate-y-1/2 whitespace-nowrap text-fu-12 text-fu-text-2" style={{ top: `${k.top}%` }}>
                  {k.label}
                </span>
              ))}
            </div>
          </div>
        </div>
        <div aria-hidden="true" className="flex h-5 flex-none gap-2">
          <div className="relative min-w-0 flex-1">
            <div className="absolute inset-y-0 left-1.5 right-28">
              {chart.dates.map((d) => (
                <span key={d.left} className="absolute top-0 whitespace-nowrap text-fu-12 leading-5 text-fu-text-2" style={{ left: `${d.left}%`, transform: `translateX(${d.shift})` }}>
                  {d.label}
                </span>
              ))}
            </div>
          </div>
          <div className="w-12 flex-none" />
        </div>
      </div>
      <span className="sr-only">{`Latest: ${last.s} supply, ${last.b} borrow.`}</span>
    </div>
  )
}

/** No rate history: today's rates as two dashed lines and one note. */
function FlatRates({ market, mobile, height }: { market: LendMarket; mobile: boolean; height?: number }) {
  const s = pct(market.supplyApy)
  const b = pct(market.borrowApy)
  const aria = `No rate history yet. Supply APY ${s}, borrow APY ${b} today.`
  const min = Math.min(market.supplyApy, market.borrowApy)
  const max = Math.max(market.supplyApy, market.borrowApy)
  const equal = min === max
  const top = (rate: number) => {
    if (equal) return "50%"
    const upper = mobile ? 26 : 30
    const lower = mobile ? 74 : 62
    return `${lower - ((rate - min) / (max - min)) * (lower - upper)}%`
  }
  const supplyTop = top(market.supplyApy)
  const borrowTop = top(market.borrowApy)
  return (
    <div
      role="img"
      aria-label={aria}
      className={cn("relative", mobile ? "flex-none" : "min-h-0 flex-1")}
      style={mobile ? { height: (height ?? 190) + 20 } : undefined}
    >
      <div
        className={cn("absolute left-1.5 h-0 border-t-2 border-dashed", mobile ? "right-1.5" : "right-[168px]")}
        style={{ top: borrowTop, borderColor: "color-mix(in srgb, var(--series-2) 60%, transparent)" }}
      />
      <div
        className={cn("absolute left-1.5 h-0 border-t-2 border-dashed", mobile ? "right-1.5" : "right-[168px]")}
        style={{ top: supplyTop, borderColor: "color-mix(in srgb, var(--text) 50%, transparent)" }}
      />
      <span
        className={cn("absolute whitespace-nowrap text-fu-13 font-semibold text-fu-series-2", mobile ? "right-2" : "right-14", mobile || equal ? "-translate-y-[calc(100%+6px)]" : "-translate-y-1/2")}
        style={{ top: borrowTop }}
      >
        Borrow {b}
      </span>
      <span
        className={cn("absolute whitespace-nowrap text-fu-13 font-semibold text-fu-text", mobile ? "right-2" : "right-14", equal ? "translate-y-1.5" : mobile ? "-translate-y-[calc(100%+6px)]" : "-translate-y-1/2")}
        style={{ top: supplyTop }}
      >
        Supply {s}
      </span>
      <div className={cn("absolute inset-y-0 left-0 flex items-center justify-center", mobile ? "right-0" : "right-28", equal && "items-start pt-2")}>
        <span className={cn("flex items-center rounded-fu-pill text-fu-14 text-fu-text-2", mobile ? "h-8 px-3.5" : "h-9 px-4 font-medium")}>
          No rate history yet. Showing today’s rates.
        </span>
      </div>
    </div>
  )
}
