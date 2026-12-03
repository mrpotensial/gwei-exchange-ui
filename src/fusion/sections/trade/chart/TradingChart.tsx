"use client"

/**
 * TradingView host. The library draws only the plot, the price axis and the time axis: its header, left toolbar, legend and
 * timeframe bar are off, because Fusion draws them (ChartCard). The widget loads on demand (the library is large).
 * Theme: tokens of N-Trade-ChartMenus "Chart theme tokens" (a developer reference, never shown to users), applied with
 * `overrides` and `setCSSCustomProperty`. Up candles are #1FC77E and down candles are #FF5468.
 */
import { useEffect, useMemo, useRef, useState } from "react"

import type { IChartingLibraryWidget, ResolutionString } from "@/../public/static/charting_library/charting_library"
import { useService, type PairRef } from "@/fusion/data"
import type { Resolution } from "@/fusion/data/types"

import type { ChartType, IndicatorKey } from "../state"
import { createFusionFeed, symbolName, toTvResolution, type FusionFeed } from "./datafeed"
import { collapseZeros } from "@/fusion/lib/format"
import { CHART_BG, CHART_PAGE_BG, CHART_TEXT_SECONDARY } from "./settings"

export { CHART_BG }

/** TradingView `ChartStyle` numbers for each chart type of the menu. */
export const CHART_STYLE: Record<ChartType, number> = { candles: 1, hollow: 9, bars: 0, line: 2, area: 3, baseline: 10 }

const STUDY_NAME: Record<IndicatorKey, string> = {
  volume: "Volume",
  ma: "Moving Average",
  ema: "Moving Average Exponential",
  rsi: "Relative Strength Index",
  macd: "MACD",
  bb: "Bollinger Bands",
  vwap: "VWAP",
}

export const BASE_OVERRIDES: Record<string, string | number | boolean> = {
  "paneProperties.background": CHART_BG,
  "paneProperties.backgroundType": "solid",
  "paneProperties.vertGridProperties.color": "rgba(245,245,247,0)",
  "paneProperties.horzGridProperties.color": "rgba(245,245,247,0.05)",
  "paneProperties.legendProperties.showLegend": false,
  // Room above the highest candle, so the top price label is not cut by the pane edge on the short mobile chart.
  "paneProperties.topMargin": 16,
  "scalesProperties.textColor": CHART_TEXT_SECONDARY,
  "scalesProperties.fontSize": 12,
  "scalesProperties.lineColor": "rgba(0,0,0,0)",
  // The volume pane label ("2.71K") sits on top of the lowest price label. The board shows none.
  "scalesProperties.showStudyLastValue": false,
  "scalesProperties.backgroundColor": CHART_BG,
  "crossHairProperties.color": CHART_TEXT_SECONDARY,
  "mainSeriesProperties.showPriceLine": true,
  "mainSeriesProperties.priceLineColor": "#F5F5F7",
  "mainSeriesProperties.priceLineWidth": 1,
  "mainSeriesProperties.candleStyle.upColor": "#1FC77E",
  "mainSeriesProperties.candleStyle.downColor": "#FF5468",
  "mainSeriesProperties.candleStyle.borderUpColor": "#1FC77E",
  "mainSeriesProperties.candleStyle.borderDownColor": "#FF5468",
  "mainSeriesProperties.candleStyle.wickUpColor": "#1FC77E",
  "mainSeriesProperties.candleStyle.wickDownColor": "#FF5468",
  "mainSeriesProperties.hollowCandleStyle.upColor": "#1FC77E",
  "mainSeriesProperties.hollowCandleStyle.downColor": "#FF5468",
  "mainSeriesProperties.hollowCandleStyle.borderUpColor": "#1FC77E",
  "mainSeriesProperties.hollowCandleStyle.borderDownColor": "#FF5468",
  "mainSeriesProperties.hollowCandleStyle.wickUpColor": "#1FC77E",
  "mainSeriesProperties.hollowCandleStyle.wickDownColor": "#FF5468",
  "mainSeriesProperties.barStyle.upColor": "#1FC77E",
  "mainSeriesProperties.barStyle.downColor": "#FF5468",
  "mainSeriesProperties.lineStyle.color": "#F5F5F7",
  "mainSeriesProperties.areaStyle.color1": "rgba(245,245,247,0.14)",
  "mainSeriesProperties.areaStyle.color2": "rgba(245,245,247,0)",
  "mainSeriesProperties.areaStyle.linecolor": "#F5F5F7",
}

const STUDY_OVERRIDES: Record<string, string | number | boolean> = {
  "volume.volume.color.0": "rgba(255,84,104,0.4)",
  "volume.volume.color.1": "rgba(31,199,126,0.4)",
  "volume.volume.transparency": 0,
  "volume.show ma": false,
}

/**
 * Resolve Fusion tokens on the host so the TradingView iframe gets their values across the document boundary.
 */
export const THEME_TOKENS: Record<string, string> = {
  "--tv-color-platform-background": "--panel",
  "--tv-color-pane-background": "--panel",
  "--tv-color-toolbar-button-background-hover": "--hover",
  "--tv-color-toolbar-button-background-expanded": "--hover",
  "--tv-color-toolbar-button-background-clicked": "--hover",
  "--tv-color-toolbar-button-text": "--text-2",
  "--tv-color-toolbar-button-text-hover": "--text",
  "--tv-color-toolbar-button-text-active": "--text",
  "--tv-color-toolbar-button-text-active-hover": "--text",
  "--tv-color-toolbar-toggle-button-background-active": "--hover",
  "--tv-color-toolbar-divider-background": "--line-strong",
  "--tv-color-popup-background": "--panel",
  "--tv-color-popup-element-text": "--text",
  "--tv-color-popup-element-text-hover": "--text",
  "--tv-color-popup-element-text-active": "--text",
  "--tv-color-popup-element-background-hover": "--chip",
  "--tv-color-popup-element-background-active": "--hover",
  "--tv-color-popup-element-divider-background": "--line",
  "--tv-color-popup-element-secondary-text": "--text-2",
  "--tv-color-popup-element-hint-text": "--text-2",
  "--tv-color-item-active-text": "--text",
  "--tv-color-scrollbar-thumb-background": "--hover",
}

/**
 * Price labels of the axis, the last price tag and the crosshair. The symbol has up to 6 decimals, so a plain tick reads "0.045000".
 * The board shows "0.045": drop the zeros at the end but keep 3 decimals (2 from 1 up), so the last price still reads "0.034336".
 */
function trimmedPriceFormatter(info: { pricescale?: number } | null, fullLength = false) {
  const dp = Math.min(12, Math.max(0, Math.round(Math.log10(info?.pricescale && info.pricescale > 0 ? info.pricescale : 1e6))))
  return {
    format(price?: number, options?: { signPositive?: boolean }): string {
      if (price === undefined || !Number.isFinite(price)) return ""
      const sign = price < 0 ? "-" : options?.signPositive && price > 0 ? "+" : ""
      const min = Math.min(dp, Math.abs(price) >= 1 ? 2 : 3)
      let text = Math.abs(price).toFixed(dp)
      // fullLength (mobile): every price gets one more decimal, so the scale labels ("0.0400000", like Jupiter's "0.0010000") and
      // the price tag ("0.0343360") have the same length. The labels then end close to the screen edge.
      if (fullLength && dp < 12) text = Math.abs(price).toFixed(dp + 1)
      // fullLength (mobile): every label keeps all its decimals, so the labels line up with the price tag like Jupiter's.
      if (!fullLength && dp > min && text.includes(".")) {
        let end = text.length
        while (end - text.indexOf(".") - 1 > min && text[end - 1] === "0") end -= 1
        text = text.slice(0, end)
      }
      // Like the rest of the app (and Jupiter's chart): 0.00078465 shows as 0.0₃78465, so the price column stays narrow.
      return sign + collapseZeros(text)
    },
  }
}

export type RangeKey = "5y" | "1y" | "6m" | "3m" | "1m" | "5d" | "1d"
/** The compact (mobile) chart sits on the page, so its default background is the page colour. A custom colour stays. */
function withPageBackground(o: Record<string, string | number | boolean>): Record<string, string | number | boolean> {
  const out = { ...o }
  for (const k of ["paneProperties.background", "scalesProperties.backgroundColor"]) if (out[k] === CHART_BG) out[k] = CHART_PAGE_BG
  // The default grid (from the chart settings) is hidden on the mobile chart. A custom grid colour stays.
  if (out["paneProperties.horzGridProperties.color"] === DEFAULT_GRID) out["paneProperties.horzGridProperties.color"] = "rgba(245,245,247,0)"
  // The default white price line and tag become the colour of the last candle (green or red, with white text), like Jupiter.
  if (out["mainSeriesProperties.priceLineColor"] === DEFAULT_PRICE_LINE) out["mainSeriesProperties.priceLineColor"] = ""
  return out
}

/** The grid colour the default chart settings produce (`#F5F5F7` at 5%). */
const DEFAULT_GRID = "rgba(245,245,247,0.05)"
/** The default price line colour (white). */
const DEFAULT_PRICE_LINE = "#F5F5F7"

/** Edge-to-edge mobile chart (like Jupiter): no grid lines, no line between the plot and the price column. */
const COMPACT_OVERRIDES: Record<string, string | number | boolean> = {
  "paneProperties.horzGridProperties.color": "rgba(245,245,247,0)",
}

/**
 * The desktop chart takes Jupiter's look but keeps its card and grid: TradingView's legend inside the plot (the pair, the OHLC values,
 * the change and the volume) and the default white price line in the colour of the last candle. A custom line colour stays.
 */
function withDesktopLook(o: Record<string, string | number | boolean>): Record<string, string | number | boolean> {
  const out: Record<string, string | number | boolean> = { ...o, "paneProperties.legendProperties.showLegend": true }
  if (out["mainSeriesProperties.priceLineColor"] === DEFAULT_PRICE_LINE) out["mainSeriesProperties.priceLineColor"] = ""
  return out
}

/** Empty bars kept after the last candle: one, like Jupiter, on mobile and desktop. */
const RIGHT_OFFSET = 1

const RANGE_VALUE: Record<RangeKey, string> = { "5y": "60M", "1y": "12M", "6m": "6M", "3m": "3M", "1m": "1M", "5d": "5D", "1d": "1D" }

export interface ChartController {
  setRange(range: RangeKey): void
  /** Show the chart from `from` to `to` (seconds). Without `to` the chart shows `from` at the centre. */
  goTo(from: number, to?: number): void
  screenshot(): void
  applyOverrides(overrides: Record<string, string | number | boolean>): void
  setTimezone(tz: string): void
  setScaleMode(mode: "percent" | "log" | "auto"): void
}

export interface TradingChartProps {
  pair: PairRef
  /** "WMON / USDC": the symbol description. */
  label: string
  /** The last price, for the price scale precision. */
  price: string | null
  interval: Resolution
  chartType: ChartType
  indicators: Record<IndicatorKey, boolean>
  ccy: "USD" | "MON"
  wmon: PairRef | null
  onController: (c: ChartController | null) => void
  onFeed: (f: FusionFeed | null) => void
  onReady: () => void
  onInterval: (r: Resolution) => void
  onCrosshair: (timeSec: number | null) => void
  compact?: boolean
}

/** One widget for the life of the component. Symbol, interval, chart type and indicators change on the live chart. */
export function TradingChart(props: TradingChartProps) {
  const { pair, label, price, interval, chartType, indicators, ccy, wmon } = props
  const service = useService("market")
  const hostRef = useRef<HTMLDivElement>(null)
  const widgetRef = useRef<IChartingLibraryWidget | null>(null)
  const readyRef = useRef(false)
  const studies = useRef<Partial<Record<IndicatorKey, unknown>>>({})
  const [failed, setFailed] = useState(false)
  // The feed reads the current pair through getters, so one feed serves every symbol.
  const live = useRef({ pair, wmon, price, label })
  live.current = { pair, wmon, price, label }
  const handlers = useRef(props)
  handlers.current = props
  // A series with no older history fits the bars to the plot (TradingView leaves the left side empty otherwise).
  const fitRef = useRef<{ from: number; to: number } | null>(null)
  const stopWatch = useRef<() => void>(() => undefined)
  const stopFrames = useRef<() => void>(() => undefined)

  const feed = useMemo(
    () =>
      createFusionFeed({
        service,
        getPair: () => live.current.pair,
        getWmonPair: () => live.current.wmon,
        getPrice: () => (live.current.price ? Number(live.current.price) : null),
        getLabel: () => live.current.label,
      }),
    [service]
  )

  useEffect(() => {
    handlers.current.onFeed(feed)
    return () => handlers.current.onFeed(null)
  }, [feed])

  useEffect(
    () =>
      feed.onFirstLoad((info) => {
        if (!info.complete || !(info.to > info.from)) return
        fitRef.current = { from: info.from, to: info.to }
        applyFit()
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [feed]
  )

  function applyFit() {
    const w = widgetRef.current
    const range = fitRef.current
    if (!w || !readyRef.current || !range) return
    fitRef.current = null
    // TradingView sets its own range right after the first bars. Wait for it, then fit.
    window.setTimeout(() => {
      try {
        void widgetRef.current?.activeChart().setVisibleRange(range, { applyDefaultRightMargin: true })
      } catch {
        // The chart may be gone.
      }
    }, 250)
  }

  // The plot grows or shrinks when the order book hides, the window changes or the card goes fullscreen. TradingView keeps the bar spacing, so the
  // bars would sit in one corner. Remember the range the chart showed before the resize and put it back after.
  function watchResize(host: HTMLElement, chart: ReturnType<IChartingLibraryWidget["activeChart"]>) {
    let range: { from: number; to: number } | null = null
    let resizedAt = 0
    let timer: number | undefined
    chart.onVisibleRangeChanged().subscribe(null, (r) => {
      // A change in the 400 ms after a resize is TradingView's own re-layout, not the user's pan or zoom.
      if (Date.now() - resizedAt > 400) range = { from: r.from, to: r.to }
    })
    let width = host.clientWidth
    let height = host.clientHeight
    const observer = new ResizeObserver(() => {
      if (host.clientWidth === width && host.clientHeight === height) return
      width = host.clientWidth
      height = host.clientHeight
      resizedAt = Date.now()
      window.clearTimeout(timer)
      timer = window.setTimeout(() => {
        const target = range
        if (!target || !readyRef.current) return
        try {
          void widgetRef.current?.activeChart().setVisibleRange(target, { applyDefaultRightMargin: true })
        } catch {
          // The chart may be gone.
        }
      }, 220)
    })
    observer.observe(host)
    stopWatch.current = () => {
      observer.disconnect()
      window.clearTimeout(timer)
    }
  }

  // Create the widget once.
  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    let cancelled = false
    let widget: IChartingLibraryWidget | null = null
    void (async () => {
      try {
        const lib = await import("@/../public/static/charting_library")
        if (cancelled) return
        const Widget = (lib as { widget: new (o: unknown) => IChartingLibraryWidget }).widget
        const disabled = [
          // The library loads Google Analytics on 2% of loads while featureset "14851" is on. The CSP blocks it anyway; this stops the try.
          "14851",
          "header_widget",
          "left_toolbar",
          "timeframes_toolbar",
          "control_bar",
          "context_menus",
          "border_around_the_chart",
          "main_series_scale_menu",
          "scales_context_menu",
          "display_market_status",
          "use_localstorage_for_settings",
          "symbol_info",
          "popup_hints",
          "show_object_tree",
          "create_volume_indicator_by_default",
          "volume_force_overlay",
        ]
        // The mobile chart has no legend. The desktop chart shows TradingView's legend in the plot.
        if (handlers.current.compact) disabled.push("legend_widget")
        widget = new Widget({
          container: host,
          library_path: "/static/charting_library/",
          datafeed: feed,
          symbol: symbolName(live.current.pair.base, live.current.pair.quote, ccy),
          interval: toTvResolution(handlers.current.interval),
          locale: "en",
          timezone: "Etc/UTC",
          autosize: true,
          theme: "dark",
          debug: false,
          loading_screen: { backgroundColor: handlers.current.compact ? CHART_PAGE_BG : CHART_BG, foregroundColor: CHART_TEXT_SECONDARY },
          toolbar_bg: handlers.current.compact ? CHART_PAGE_BG : CHART_BG,
          disabled_features: disabled,
          enabled_features: ["hide_left_toolbar_by_default", "hide_resolution_in_legend"],
          overrides: handlers.current.compact ? withPageBackground({ ...BASE_OVERRIDES, ...COMPACT_OVERRIDES }) : withDesktopLook(BASE_OVERRIDES),
          studies_overrides: STUDY_OVERRIDES,
          custom_formatters: { priceFormatterFactory: (info: { pricescale?: number } | null) => trimmedPriceFormatter(info, true) },
        })
        widgetRef.current = widget
        // The widget iframe holds two hidden focusable items that trap Tab (WCAG 2.1.2). Take the iframe out of the Tab order.
        const release = () => {
          for (const frame of host.querySelectorAll("iframe")) {
            if (frame.getAttribute("tabindex") !== "-1") frame.setAttribute("tabindex", "-1")
          }
        }
        release()
        const frameWatch = new MutationObserver(release)
        frameWatch.observe(host, { childList: true, subtree: true })
        stopFrames.current = () => frameWatch.disconnect()
        widget.onChartReady(() => {
          if (cancelled || !widget) return
          readyRef.current = true
          const theme = getComputedStyle(host)
          for (const [property, token] of Object.entries(THEME_TOKENS)) {
            widget.setCSSCustomProperty(property, theme.getPropertyValue(token).trim())
          }
          const chart = widget.activeChart()
          chart.setChartType(CHART_STYLE[handlers.current.chartType] as never)
          for (const key of Object.keys(handlers.current.indicators) as IndicatorKey[]) {
            if (handlers.current.indicators[key]) {
              void chart.createStudy(STUDY_NAME[key], key === "volume", false, undefined, key === "volume" ? STUDY_OVERRIDES : undefined).then((id) => {
                studies.current[key] = id
              })
            }
          }
          chart.onIntervalChanged().subscribe(null, (res: ResolutionString) => {
            const r = res === "1D" ? "D" : res === "1W" ? "W" : res
            handlers.current.onInterval(r as Resolution)
          })
          // TradingView's default empty space after the last bar takes a large share of the plot. Keep only a few bars there.
          const time = chart.getTimeScale()
          time.usePercentageRightOffset().setValue(false)
          time.defaultRightOffset().setValue(RIGHT_OFFSET)
          time.setRightOffset(RIGHT_OFFSET)
          watchResize(host, chart)
          chart.crossHairMoved().subscribe(null, (p: { time?: number }) => handlers.current.onCrosshair(typeof p.time === "number" ? p.time : null))
          handlers.current.onController({
            setRange(range) {
              widget?.activeChart().setTimeFrame({ val: { type: "period-back", value: RANGE_VALUE[range] }, res: toTvResolution(handlers.current.interval) } as never)
            },
            goTo(from, to) {
              const c = widget?.activeChart()
              if (!c) return
              if (to) void c.setVisibleRange({ from, to })
              else {
                const span = 60 * 60 * 24 * 3
                void c.setVisibleRange({ from: from - span, to: from + span })
              }
            },
            screenshot() {
              void widget?.takeClientScreenshot().then((canvas) => {
                canvas.toBlob((blob) => {
                  if (!blob) return
                  const url = URL.createObjectURL(blob)
                  const a = document.createElement("a")
                  a.href = url
                  a.download = `gwei-${live.current.label.replace(/\s*\/\s*/g, "-")}.png`
                  a.click()
                  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
                })
              })
            },
            applyOverrides(o) {
              widget?.applyOverrides((handlers.current.compact ? withPageBackground(o) : withDesktopLook(o)) as never)
            },
            setTimezone(tz) {
              widget?.activeChart().getTimezoneApi().setTimezone(tz as never)
            },
            setScaleMode(mode) {
              const pane = widget?.activeChart().getPanes()[0]
              const scale = pane?.getMainSourcePriceScale?.()
              if (!scale) return
              scale.setMode(mode === "percent" ? 2 : mode === "log" ? 1 : 0)
              scale.setAutoScale(mode === "auto")
            },
          })
          handlers.current.onReady()
          applyFit()
        })
      } catch {
        if (!cancelled) setFailed(true)
      }
    })()
    return () => {
      cancelled = true
      readyRef.current = false
      stopWatch.current()
      stopFrames.current()
      handlers.current.onController(null)
      try {
        widget?.remove()
      } catch {
        // The library may already be gone.
      }
      widgetRef.current = null
      studies.current = {}
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [feed])

  // Symbol: another pair or the MON / USD toggle.
  const name = symbolName(pair.base, pair.quote, ccy)
  useEffect(() => {
    const w = widgetRef.current
    if (!w || !readyRef.current) return
    const chart = w.activeChart()
    if (chart.symbol() !== name) chart.setSymbol(name, () => undefined)
  }, [name])

  // Interval.
  useEffect(() => {
    const w = widgetRef.current
    if (!w || !readyRef.current) return
    const chart = w.activeChart()
    const res = toTvResolution(interval)
    if (chart.resolution() !== res) void chart.setResolution(res)
  }, [interval])

  // Chart type.
  useEffect(() => {
    const w = widgetRef.current
    if (!w || !readyRef.current) return
    w.activeChart().setChartType(CHART_STYLE[chartType] as never)
  }, [chartType])

  // Indicators.
  useEffect(() => {
    const w = widgetRef.current
    if (!w || !readyRef.current) return
    const chart = w.activeChart()
    for (const key of Object.keys(indicators) as IndicatorKey[]) {
      const on = indicators[key]
      const id = studies.current[key]
      if (on && !id) {
        studies.current[key] = "pending"
        void chart.createStudy(STUDY_NAME[key], key === "volume", false, undefined, key === "volume" ? STUDY_OVERRIDES : undefined).then((made) => {
          studies.current[key] = made
        })
      } else if (!on && id && id !== "pending") {
        chart.removeEntity(id as never)
        studies.current[key] = undefined
      }
    }
  }, [indicators])

  if (failed) {
    return (
      <div role="alert" className="flex h-full w-full items-center justify-center text-fu-14 font-semibold text-fu-text">
        Couldn’t load the chart.
      </div>
    )
  }
  return <div ref={hostRef} role="group" aria-label="Price chart" className="h-full w-full" />
}
