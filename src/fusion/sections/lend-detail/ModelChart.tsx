"use client"

import { useState } from "react"

import { useInterestModel, type LendMarket } from "@/fusion/data"
import { explorerAddressUrl } from "@/fusion/lib/constants"
import { cn } from "@/fusion/lib/cn"
import { formatCompact, formatFixed, shortAddress } from "@/fusion/lib/format"
import { CopyButton, IconExternal, Skeleton } from "@/fusion/ui"

import { modelChart } from "./charts"

function LegendChip({ on, onClick, label, ariaLabel, dashed, mobile }: { on: boolean; onClick: () => void; label: string; ariaLabel?: string; dashed?: boolean; mobile?: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={ariaLabel}
      onClick={onClick}
      className={cn(
        "flex items-center gap-2 whitespace-nowrap rounded-fu-pill border-0 font-semibold hover:bg-fu-hover",
        mobile ? "h-11 pl-3 pr-4 text-fu-14" : "h-8 px-3 text-fu-13",
        on ? "bg-fu-chip text-fu-text" : cn("bg-transparent text-fu-text-2", mobile ? "" : "opacity-70"),
      )}
    >
      <svg width="24" height="8" viewBox="0 0 24 8" aria-hidden="true">
        <line x1="1" y1="4" x2="23" y2="4" stroke={dashed ? "var(--series-2)" : "var(--bar-1)"} strokeWidth="2" strokeLinecap="round" strokeDasharray={dashed ? "5 4" : undefined} />
      </svg>
      {label}
    </button>
  )
}

/**
 * Interest model: the rate curve against utilization, the Current and Optimal markers, the legend chips, one caption and three rows.
 * Desktop stats sit in three columns. Mobile (`fit`) fills the height of the mobile chart section: the plot, the x axis and the
 * three stats in one row, so switching tabs never moves the page.
 */
export function ModelChart({ market, mobile = false, fit = false }: { market: LendMarket; mobile?: boolean; fit?: boolean }) {
  const q = useInterestModel(market.symbol)
  const [showS, setShowS] = useState(true)
  const [showB, setShowB] = useState(true)
  const model = q.data ? modelChart(q.data, mobile) : null

  if (!model) {
    return (
      <div className={cn("flex flex-col gap-2", fit ? "h-full" : mobile ? "h-[388px] flex-none" : "min-h-0 flex-1")}>
        <div className={cn("flex gap-2", fit && "hidden")}>
          <Skeleton w={mobile ? 96 : 110} h={mobile ? 44 : 32} />
          <Skeleton w={mobile ? 96 : 110} h={mobile ? 44 : 32} />
        </div>
        <div className="min-h-0 flex-1 rounded-fu-block bg-fu-chip-faint" aria-busy={q.isPending || undefined} />
      </div>
    )
  }

  const rows: Array<[string, string]> = [
    ["Borrow APY at optimal", model.optimalBorrow],
    ["Borrow APY at 100%", model.maxBorrow],
    ["Supply APY at optimal", model.optimalSupply],
  ]
  const opt = q.data?.optimalUtilization ?? 80
  const currentText = `Current ${formatFixed(q.data?.currentUtilization ?? market.utilization, 1)}%`

  const plot = (
    <div className={cn("flex gap-2", mobile && !fit ? "h-[184px] flex-none" : "min-h-0 flex-1")}>
      <div className="relative min-w-0 flex-1">
        {model.grid.map((g) => (
          <div key={g.label} className="absolute inset-x-0 h-px bg-fu-grid" style={{ top: `${g.top}%` }} />
        ))}
        <div
          className="absolute bottom-0 top-0 w-0 border-l border-dashed"
          style={{ left: `${model.optimalLeft}%`, borderColor: "color-mix(in srgb, var(--text) 32%, transparent)" }}
        />
        <div className="absolute bottom-0 top-0 w-px bg-fu-text" style={{ left: `${model.currentLeft}%` }} />
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" width="100%" height="100%" aria-hidden="true" className="absolute left-0 top-0">
          <polyline points={model.sPts} fill="none" stroke="var(--bar-1)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" visibility={showS ? "visible" : "hidden"} />
          <polyline
            points={model.bPts}
            fill="none"
            stroke="var(--series-2)"
            strokeWidth="2"
            strokeLinejoin="round"
            strokeLinecap="round"
            strokeDasharray="6 5"
            vectorEffect="non-scaling-stroke"
            visibility={showB ? "visible" : "hidden"}
          />
        </svg>
        {showS && <div className="absolute -ml-1 -mt-1 h-2 w-2 rounded-fu-round bg-fu-bar-1" style={{ left: `${model.optimalLeft}%`, top: `${model.sOptTop}%` }} />}
        {showB && <div className="absolute -ml-1 -mt-1 h-2 w-2 rounded-fu-round bg-fu-series-2" style={{ left: `${model.optimalLeft}%`, top: `${model.bOptTop}%` }} />}
        <span className={cn("absolute left-2 top-2 flex h-6 items-center whitespace-nowrap rounded-fu-pill bg-fu-text text-fu-13 font-bold text-fu-ink", mobile ? "px-2" : "px-3")}>{currentText}</span>
        <span
          className={cn("absolute flex h-6 items-center whitespace-nowrap rounded-fu-pill bg-fu-chip text-fu-13 font-bold", mobile ? "top-10 px-2" : "top-2 px-3")}
          style={{ left: `${model.optimalLeft}%`, transform: mobile ? "translateX(calc(-100% - 8px))" : "translateX(-50%)" }}
        >
          {`Optimal ${opt}%`}
        </span>
      </div>
      <div className={cn("relative flex-none", mobile ? "w-11" : "w-16")}>
        {model.grid.map((g) => (
          <span key={g.label} className={cn("absolute left-2 -translate-y-1/2 text-fu-text-2", mobile ? "text-fu-13" : "text-fu-12")} style={{ top: `${g.top}%` }}>
            {g.label}
          </span>
        ))}
      </div>
    </div>
  )

  const caption = <p className="m-0 flex-none text-fu-13 leading-4 text-fu-text-2">Above optimal utilization, the borrow rate rises steeply.</p>

  const xAxis = (
    <div className="flex h-4 flex-none gap-2">
      <div className="relative min-w-0 flex-1">
        {model.xs.map((x) => (
          <span key={x.label} className={cn("absolute top-0 whitespace-nowrap text-fu-text-2", mobile ? "text-fu-13" : "text-fu-12")} style={{ left: `${x.left}%`, transform: `translateX(${x.shift})` }}>
            {x.label}
          </span>
        ))}
      </div>
      <div className={cn("flex-none", mobile ? "w-11" : "w-16")} />
    </div>
  )

  if (fit) {
    return (
      <div className="flex h-full flex-col gap-2">
        {plot}
        {xAxis}
        <div className="flex flex-none justify-between gap-2">
          {[
            ["Borrow at optimal", model.optimalBorrow],
            ["Borrow at 100%", model.maxBorrow],
            ["Supply at optimal", model.optimalSupply],
          ].map(([label, value]) => (
            <div key={label} className="flex flex-col">
              <span className="text-fu-12 leading-4 text-fu-text-2">{label}</span>
              <span className="text-fu-15 font-semibold leading-5">{value}</span>
            </div>
          ))}
        </div>
      </div>
    )
  }
  if (mobile) {
    return (
      <div className="flex h-[388px] flex-none flex-col gap-2">
        <div role="group" aria-label="Chart series" className="flex flex-none gap-2">
          <LegendChip mobile on={showS} onClick={() => setShowS((v) => !v)} label="Supply" ariaLabel="Supply APY series" />
          <LegendChip mobile dashed on={showB} onClick={() => setShowB((v) => !v)} label="Borrow" ariaLabel="Borrow APY series" />
        </div>
        {plot}
        {xAxis}
        {caption}
        <div className="flex flex-none flex-col">
          {rows.map(([label, value]) => (
            <div key={label} className="flex h-8 items-center justify-between text-fu-14">
              <span className="text-fu-text-2">{label}</span>
              <span className="font-semibold">{value}</span>
            </div>
          ))}
        </div>
      </div>
    )
  }
  return (
    <>
      <div role="group" aria-label="Chart series" className="flex h-8 flex-none items-center gap-2">
        <LegendChip on={showS} onClick={() => setShowS((v) => !v)} label="Supply APY" />
        <LegendChip dashed on={showB} onClick={() => setShowB((v) => !v)} label="Borrow APY" />
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-2">
        {plot}
        {xAxis}
        {caption}
        <div className="flex flex-none gap-2">
          {rows.map(([label, value]) => (
            <div key={label} className="flex flex-1 flex-col rounded-fu-block px-3 py-2">
              <span className="text-fu-13 text-fu-text-2">{label}</span>
              <span className="text-fu-16 font-semibold">{value}</span>
            </div>
          ))}
        </div>
      </div>
    </>
  )
}

function oraclePrice(price: number): string {
  return `$${formatFixed(price, price < 1000 ? 4 : 2)}`
}

/**
 * "About tWMON2", the address with copy and explorer, and the tiles (9 on desktop, 8 on mobile: no "Total borrowed").
 * Mobile (`fit`): ten items in a two column grid that fills the height of the mobile chart section, the contract and
 * "Total supplied" first.
 */
export function MarketDetails({ market, mobile = false, fit = false }: { market: LendMarket; mobile?: boolean; fit?: boolean }) {
  const q = useInterestModel(market.symbol)
  const price = Number(market.priceUsd)
  const optimal = q.data?.optimalUtilization ?? 80
  const tiles: Array<[string, string]> = [
    ["Oracle price", oraclePrice(price)],
    ["Max LTV", `${formatFixed(market.ltv, 2)}%`],
    ["Liquidation threshold", `${formatFixed(market.liquidationThreshold, 2)}%`],
    ["Liquidation bonus", `${+market.liquidationBonus.toFixed(2)}%`],
    ["Reserve factor", `${+market.reserveFactor.toFixed(2)}%`],
    ["Optimal utilization", `${optimal}%`],
  ]
  if (!mobile) tiles.push(["Total borrowed", formatCompact(market.totalBorrowed, { precise: true })])
  tiles.push(["Available liquidity", formatCompact(Number(market.availableLiquidity) * price, { precise: true })])
  tiles.push(["Borrow rate type", "Variable only"])
  if (fit) {
    const items: Array<[string, string]> = [["Total supplied", formatCompact(market.totalSupplied, { precise: true })], ...tiles]
    return (
      <div className="grid h-full grid-cols-2 gap-x-4" style={{ gridAutoRows: "1fr" }}>
        <div className="flex min-w-0 flex-col justify-center">
          <span className="text-fu-12 leading-4 text-fu-text-2">{`About ${market.symbol}`}</span>
          <span className="flex items-center gap-1 text-fu-15 font-semibold leading-5">
            {shortAddress(market.address)}
            <CopyButton value={market.address} label="Copy contract address" size={24} iconSize={14} className="relative before:absolute before:-inset-2.5 before:content-['']" />
          </span>
        </div>
        {items.map(([label, value]) => (
          <div key={label} className="flex min-w-0 flex-col justify-center">
            <span className="text-fu-12 leading-4 text-fu-text-2">{label}</span>
            <span className="text-fu-15 font-semibold leading-5">{value}</span>
          </div>
        ))}
      </div>
    )
  }
  const size = mobile ? 44 : 32
  return (
    <div className={cn("flex flex-col", mobile ? "h-[388px] flex-none gap-2" : "min-h-0 flex-1 gap-3")}>
      <div className={cn("flex flex-none items-center justify-between gap-2", mobile ? "h-11" : "h-8")}>
        <span className={cn("font-bold", mobile ? "text-fu-16" : "text-fu-14")}>{`About ${market.symbol}`}</span>
        <span className={cn("flex items-center text-fu-text-2", mobile ? "text-fu-13" : "gap-0.5 text-fu-12")}>
          {shortAddress(market.address)}
          <CopyButton value={market.address} label="Copy contract address" size={mobile ? 44 : 24} iconSize={mobile ? 18 : 14} className={mobile ? "" : "h-8"} />
          <a
            href={explorerAddressUrl("mainnet", market.address)}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="View on explorer"
            className={cn(
              "flex flex-none items-center justify-center rounded-fu-pill text-fu-text-2 hover:bg-fu-hover hover:text-fu-text",
              mobile ? "-mr-3 h-11 w-11" : "h-8 w-6",
            )}
            style={{ minWidth: size === 44 ? 44 : 24 }}
          >
            <IconExternal size={mobile ? 18 : 14} />
          </a>
        </span>
      </div>
      <div className={cn("grid flex-none gap-2", mobile ? "grid-cols-2" : "grid-cols-3")}>
        {tiles.map(([label, value]) => (
          <div key={label} className="flex h-14 flex-col justify-center rounded-fu-block px-4">
            <span className="text-fu-13 text-fu-text-2">{label}</span>
            <span className="text-fu-16 font-semibold">{value}</span>
          </div>
        ))}
      </div>
    </div>
  )
}
