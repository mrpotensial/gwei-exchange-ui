"use client"

/**
 * The chart card: desktop (F-Trade: toolbar, TradingView plot with its legend, range bar) and mobile (F-Trade-Mobile: Chart and Depth
 * tabs, the interval chip and the MON / USD chip over the plot). The "Depth" tab shows the depth chart. Fullscreen fills the window.
 * "Loading chart" shows a spinner until TradingView is ready. A pair with no candles shows "No price data yet".
 */
import { useCallback, useEffect, useRef, useState, type RefObject } from "react"

import { useHasOrderBook, useMonUsd, type Address, type PairRef } from "@/fusion/data"
import { cn } from "@/fusion/lib/cn"
import { formatTime } from "@/fusion/lib/format"
import { useNow } from "@/fusion/lib/time"
import { IconButton, IconCalendar, IconCamera, IconGear, IconIndicators, Segmented, Spinner } from "@/fusion/ui"

import { AlertBell } from "../../alerts/bell"
import { DepthChart } from "../DepthChart"
import { useTradeUi, type IndicatorKey } from "../state"
import type { FusionFeed } from "./datafeed"
import { ChartTypeMenu, GotoDialog, IndicatorsDialog, IntervalMenu, SettingsDialog } from "./menus"
import { overridesFor, useChartSettings } from "./settings"
import { TradingChart, type ChartController, type RangeKey } from "./TradingChart"

export interface ChartCardProps {
  pair: PairRef
  base: Address
  label: string
  price: string | null
  /** The pair has no price data at all (an unknown token). */
  noData?: boolean
  baseSymbol: string
  wmon: PairRef | null
  /** The pair has not loaded: Chart and Depth tabs and a spinner only (N-Trade-Loading). */
  loading?: boolean
}

function EmptyChart() {
  return (
    <div role="status" className="absolute inset-0 z-[1] flex flex-col items-center justify-center gap-2 bg-fu-panel text-center">
      <span className="mb-1 flex h-12 w-12 items-center justify-center rounded-fu-round text-fu-text-2">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M4 4v16h16M8 15l3-4 3 2 5-6" />
        </svg>
      </span>
      <p className="m-0 text-fu-14 font-bold text-fu-text">No price data yet</p>
      <p className="m-0 text-fu-13 text-fu-text-2">This token has no trades on Gwei yet.</p>
    </div>
  )
}

function LoadingPlot() {
  return (
    <div role="status" aria-busy="true" aria-label="Loading chart" className="flex min-h-0 flex-1 items-center justify-center">
      <Spinner size={24} />
    </div>
  )
}

const CHART_VIEWS = [["chart", "Chart"], ["depth", "Depth"]] as const

function ChartViewTabs({ ui, chartView, bookAvailable }: Pick<ReturnType<typeof useChartModel>, "ui" | "chartView" | "bookAvailable">) {
  return (
    <div role="group" aria-label="Chart view" className="flex flex-none items-center gap-1">
      {(bookAvailable ? CHART_VIEWS : CHART_VIEWS.slice(0, 1)).map(([v, l]) => (
        <button
          key={v}
          type="button"
          aria-pressed={chartView === v}
          onClick={() => ui.setChartView(v)}
          className={cn(
            // Plain text like the mobile row: the selected view is bold white, no pill behind it.
            "h-8 whitespace-nowrap rounded-fu-pill border-0 px-4 text-fu-14",
            chartView === v ? "bg-transparent font-bold text-fu-text" : "bg-transparent font-semibold text-fu-text-2 hover:bg-fu-chip hover:text-fu-text"
          )}
        >
          {l}
        </button>
      ))}
    </div>
  )
}

/** Shared state of one chart: the TradingView controller, the feed, readiness and the crosshair time. */
function useChartModel(props: ChartCardProps) {
  const ui = useTradeUi()
  const [controller, setController] = useState<ChartController | null>(null)
  const [feed, setFeed] = useState<FusionFeed | null>(null)
  const [ready, setReady] = useState(false)
  const [cross, setCross] = useState<number | null>(null)
  const [tick, setTick] = useState(0)
  const settings = useChartSettings((s) => s.settings)
  const bookAvailable = useHasOrderBook(props.pair)
  const chartView = bookAvailable ? ui.chartView : "chart"

  useEffect(() => feed?.onBars(() => setTick((n) => n + 1)), [feed])
  useEffect(() => {
    if (!controller) return
    controller.applyOverrides(overridesFor(settings))
    controller.setTimezone(settings.timezone === "UTC" ? "Etc/UTC" : Intl.DateTimeFormat().resolvedOptions().timeZone)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [controller])

  const bar = (cross != null ? feed?.barAt(cross) : null) ?? feed?.lastBar() ?? null
  void tick
  const empty = !!props.noData || (ready && !!feed?.isEmpty())
  return { ui, chartView, bookAvailable, controller, setController, feed, setFeed, ready, setReady, setCross, bar, empty, settings }
}

function Plot({ props, model, compact }: { props: ChartCardProps; model: ReturnType<typeof useChartModel>; compact?: boolean }) {
  const { ui, chartView } = model
  return (
    <div className="relative min-h-0 flex-1">
      <div className={cn("absolute inset-0", chartView === "chart" ? "" : "invisible")} aria-hidden={chartView !== "chart"}>
        <TradingChart
          pair={props.pair}
          label={props.label}
          price={props.price}
          interval={ui.interval}
          chartType={ui.chartType}
          indicators={ui.indicators}
          ccy={ui.quoteCcy === "MON" ? "MON" : "USD"}
          wmon={props.wmon}
          compact={compact}
          onController={model.setController}
          onFeed={model.setFeed}
          onReady={() => model.setReady(true)}
          onInterval={(r) => r !== ui.interval && ui.setInterval(r)}
          onCrosshair={model.setCross}
        />
      </div>
      {chartView === "chart" && !model.ready && !props.noData && (
        <div role="status" aria-busy="true" aria-label="Loading chart" className={cn("absolute inset-0 z-[1] flex items-center justify-center", compact ? "bg-fu-ground" : "bg-fu-panel")}>
          <Spinner size={24} />
        </div>
      )}
      {chartView === "chart" && model.empty && <EmptyChart />}
    </div>
  )
}

function Divider() {
  return <span aria-hidden="true" className="mx-1 h-4 w-px flex-none bg-fu-line-strong" />
}

const TOOL = "flex h-8 w-8 flex-none items-center justify-center rounded-fu-pill border-0 bg-transparent text-fu-text-2 hover:bg-fu-chip hover:text-fu-text"

// ---------------------------------------------------------------------------------------------------------------
// Desktop
// ---------------------------------------------------------------------------------------------------------------
const RANGES: RangeKey[] = ["5y", "1y", "6m", "3m", "1m", "5d", "1d"]

/** True while the element is narrower than `limit` px (the 1280 px toolbar drops the "Indicators" word). */
function useNarrow(ref: RefObject<HTMLElement | null>, limit: number, mounted: unknown) {
  const [narrow, setNarrow] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const measure = () => setNarrow(el.clientWidth < limit)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [ref, limit, mounted])
  return narrow
}

export function ChartCardDesktop(props: ChartCardProps) {
  const model = useChartModel(props)
  const { ui, chartView, bookAvailable, controller } = model
  const [indicators, setIndicators] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [goto, setGoto] = useState(false)
  const [fs, setFs] = useState(false)
  const [scale, setScale] = useState<"auto" | "percent" | "log">("auto")
  const now = useNow(1000)
  const commit = useChartSettings((s) => s.commit)
  const sectionRef = useRef<HTMLElement>(null)
  const narrow = useNarrow(sectionRef, 640, props.loading)
  useMonUsd()

  useEffect(() => {
    if (!fs) return
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setFs(false)
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [fs])

  const pick = useCallback(
    (mode: "percent" | "log") => {
      const next = scale === mode ? "auto" : mode
      setScale(next)
      controller?.setScaleMode(next)
    },
    [scale, controller]
  )
  const depth = chartView === "depth"
  if (props.loading) {
    return (
      <section aria-label="Price chart" className="flex min-h-0 flex-1 flex-col gap-2 rounded-fu-panel bg-fu-panel p-4">
        <div className="flex h-8 flex-none items-center gap-1">
          <ChartViewTabs ui={ui} chartView={chartView} bookAvailable={bookAvailable} />
        </div>
        <LoadingPlot />
      </section>
    )
  }
  return (
    <section
      ref={sectionRef}
      aria-label="Price chart"
      className={cn(
        "flex min-h-0 flex-1 flex-col gap-2 rounded-fu-panel bg-fu-panel p-4",
        fs && "fixed inset-2 z-[45] flex-none"
      )}
    >
      <div className="flex h-8 flex-none items-center gap-1">
        <ChartViewTabs ui={ui} chartView={chartView} bookAvailable={bookAvailable} />
        {!depth && (
          <>
            <Divider />
            <IntervalMenu value={ui.interval} onChange={ui.setInterval} />
            <ChartTypeMenu value={ui.chartType} onChange={ui.setChartType} />
            <button
              type="button"
              onClick={() => setIndicators(true)}
              aria-haspopup="dialog"
              aria-label="Indicators"
              className={cn(
                "flex h-8 flex-none items-center gap-1.5 rounded-fu-pill border-0 bg-transparent text-fu-14 font-semibold text-fu-text hover:bg-fu-chip",
                narrow ? "w-8 justify-center" : "pl-2 pr-3"
              )}
            >
              <span className="flex text-fu-text-2">
                <IconIndicators size={18} />
              </span>
              {!narrow && "Indicators"}
            </button>
          </>
        )}
        {depth && <span className="flex-1" />}
        <Segmented
          size="sm"
          aria-label="Quote currency"
          value={ui.quoteCcy}
          onValueChange={ui.setQuoteCcy}
          options={[
            { value: "MON", label: "MON" },
            { value: "USD", label: "USD" },
          ]}
          className="bg-transparent"
          itemClassName="h-7 bg-transparent px-2 text-fu-13"
        />
        {!depth && <span className="flex-1" />}
        {!depth && (
          <>
            <AlertBell pair={props.pair} />
            <IconButton aria-label="Chart settings" size={32} aria-haspopup="dialog" onClick={() => setSettingsOpen(true)}>
              <IconGear size={18} />
            </IconButton>
            <button type="button" aria-label={fs ? "Exit fullscreen" : "Fullscreen"} onClick={() => setFs((v) => !v)} className={TOOL}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d={fs ? "M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" : "M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"} transform={fs ? "" : ""} />
              </svg>
            </button>
            <IconButton aria-label="Take screenshot" size={32} onClick={() => controller?.screenshot()}>
              <IconCamera size={18} />
            </IconButton>
          </>
        )}
      </div>
      {depth ? <DepthChart pair={props.pair} baseSymbol={props.baseSymbol} /> : null}
      <div className={cn("flex min-h-0 flex-1 flex-col", depth && "hidden")}>
        <Plot props={props} model={model} />
      </div>
      {!depth && !props.noData && (
        <div className="flex h-7 flex-none items-center gap-1">
          <div role="group" aria-label="Range" className="flex flex-none items-center gap-1">
            {RANGES.map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => controller?.setRange(r)}
                className="h-7 whitespace-nowrap rounded-fu-pill border-0 bg-transparent px-3 text-fu-13 font-semibold text-fu-text-2 hover:bg-fu-chip hover:text-fu-text"
              >
                {r}
              </button>
            ))}
          </div>
          <IconButton aria-label="Go to date" size={28} aria-haspopup="dialog" onClick={() => setGoto(true)}>
            <IconCalendar size={16} />
          </IconButton>
          <span className="flex-1" />
          <span className="pr-2 text-fu-12 text-fu-text-2">{formatTime(now, { utc: true })} UTC</span>
          {(
            [
              ["percent", "%"],
              ["log", "log"],
            ] as const
          ).map(([m, l]) => (
            <button
              key={m}
              type="button"
              aria-pressed={scale === m}
              onClick={() => pick(m)}
              className={cn(
                "h-7 whitespace-nowrap rounded-fu-pill border-0 px-3 text-fu-13",
                scale === m ? "bg-transparent font-bold text-fu-text" : "bg-transparent font-semibold text-fu-text-2 hover:bg-fu-chip hover:text-fu-text"
              )}
            >
              {l}
            </button>
          ))}
          <button
            type="button"
            aria-pressed={scale === "auto"}
            onClick={() => {
              setScale("auto")
              controller?.setScaleMode("auto")
            }}
            className={cn(
              "h-7 whitespace-nowrap rounded-fu-pill border-0 px-3 text-fu-13",
              scale === "auto" ? "bg-transparent font-bold text-fu-text" : "bg-transparent font-semibold text-fu-text-2 hover:bg-fu-chip hover:text-fu-text"
            )}
          >
            auto
          </button>
        </div>
      )}
      <IndicatorsDialog
        open={indicators}
        onOpenChange={setIndicators}
        on={ui.indicators}
        onToggle={(k: IndicatorKey, v: boolean) => ui.setIndicator(k, v)}
      />
      <SettingsDialog
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        value={model.settings}
        onApply={(s) => {
          commit(s)
          controller?.applyOverrides(overridesFor(s))
          controller?.setTimezone(s.timezone === "UTC" ? "Etc/UTC" : Intl.DateTimeFormat().resolvedOptions().timeZone)
        }}
      />
      <GotoDialog open={goto} onOpenChange={setGoto} onGo={(from, to) => controller?.goTo(from, to)} />
    </section>
  )
}

// ---------------------------------------------------------------------------------------------------------------
// Mobile
// ---------------------------------------------------------------------------------------------------------------
/**
 * Mobile plot: 9px in from the left edge (Jupiter: 9px). `-mr-[3px]` runs the chart 3px past the right screen edge (the page clips it), so
 * TradingView's price column sits close to Jupiter's: labels end about 8px and the tag 9px from the edge (with the round
 * labels' extra zero, see trimmedPriceFormatter). TradingView has no setting for that padding.
 */
const MOBILE_PLOT = "-mr-[3px] flex min-h-0 flex-1 flex-col pl-[9px] pt-2"

export function ChartCardMobile(props: ChartCardProps) {
  const model = useChartModel(props)
  const { ui, chartView, bookAvailable } = model
  const depth = chartView === "depth"
  // An unknown token (N-Trade-NotFound-Mobile `kind: unknown`): the card holds the empty state only.
  if (props.noData && !props.loading) {
    return (
      <section aria-label="Price chart" className="relative -mx-4 flex min-h-[160px] flex-[0_1_222px] flex-col overflow-hidden px-4 pt-0.5">
        <EmptyChart />
      </section>
    )
  }
  return (
    <section aria-label="Price chart" className="-mx-4 flex min-h-[160px] flex-[0_1_222px] flex-col pt-0.5">
      {/* Mobile chart: no card and no bottom padding, edge to edge on the page like Jupiter. The controls are one slim 32px text row
          (like Jupiter) with the 16px page inset, so the candles get the height. */}
      <div className="flex h-8 flex-none items-center justify-between px-4">
        <div role="group" aria-label="Chart view" className="-ml-2 flex h-8">
          {(bookAvailable ? CHART_VIEWS : CHART_VIEWS.slice(0, 1)).map(([v, l]) => (
            <button
              key={v}
              type="button"
              aria-pressed={chartView === v}
              onClick={() => ui.setChartView(v)}
              className={cn("h-8 border-0 bg-transparent px-2 text-fu-14", chartView === v ? "font-bold text-fu-text" : "font-semibold text-fu-text-2")}
            >
              {l}
            </button>
          ))}
        </div>
        <div className="-mr-2 flex items-center">
          {!depth && <AlertBell pair={props.pair} />}
          {!depth && <IntervalMenu value={ui.interval} onChange={ui.setInterval} mobile />}
          <button
            type="button"
            aria-label={`Quote currency, ${ui.quoteCcy === "USD" ? "USD" : "MON"}`}
            onClick={() => ui.setQuoteCcy(ui.quoteCcy === "USD" ? "MON" : "USD")}
            className="h-8 whitespace-nowrap border-0 bg-transparent px-2 text-fu-14"
          >
            <span className={ui.quoteCcy === "MON" ? "font-bold text-fu-text" : "font-semibold text-fu-text-2"}>MON</span>
            <span className="font-semibold text-fu-text-2"> / </span>
            <span className={ui.quoteCcy === "USD" ? "font-bold text-fu-text" : "font-semibold text-fu-text-2"}>USD</span>
          </button>
        </div>
      </div>
      {depth && !props.loading ? <DepthChart pair={props.pair} baseSymbol={props.baseSymbol} label={props.label} compact /> : null}
      {props.loading ? (
        <LoadingPlot />
      ) : (
        <div className={cn(MOBILE_PLOT, depth && "hidden")}>
          <Plot props={props} model={model} compact />
        </div>
      )}
    </section>
  )
}
