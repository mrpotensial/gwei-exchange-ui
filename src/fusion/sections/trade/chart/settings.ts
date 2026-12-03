"use client"

/**
 * Chart settings (the "Chart settings" dialog of N-Trade-ChartMenus). Session state: the dialog edits a draft, "Ok" commits it
 * and applies the values that TradingView supports to the live chart ("Cancel" drops the draft).
 */
import { create } from "zustand"

// TradingView canvas overrides and the native colour input need literal colours.
export const CHART_BG = "#101117"
/** The page colour (`--ground`). The mobile chart sits on the page with no card, edge to edge. */
export const CHART_PAGE_BG = "#07070C"
export const CHART_TEXT_SECONDARY = "#9B9DA9"

export interface ChartSettings {
  // Symbol
  body: boolean
  borders: boolean
  wick: boolean
  upColor: string
  downColor: string
  precision: string
  timezone: "UTC" | "Local"
  // Status line
  title: boolean
  ohlc: boolean
  barChange: boolean
  volume: boolean
  // Scales and lines
  lastPriceLabel: boolean
  highLowLabels: boolean
  countdown: boolean
  lastPriceLine: boolean
  lineColor: string
  // Canvas
  background: string
  gridColor: string
  crosshairColor: string
  textColor: string
  fontSize: string
}

export const DEFAULT_CHART_SETTINGS: ChartSettings = {
  body: true,
  borders: true,
  wick: true,
  upColor: "#1FC77E",
  downColor: "#FF5468",
  precision: "Default",
  timezone: "UTC",
  title: true,
  ohlc: true,
  barChange: true,
  volume: false,
  lastPriceLabel: true,
  highLowLabels: false,
  countdown: false,
  lastPriceLine: true,
  lineColor: "#F5F5F7",
  background: CHART_BG,
  gridColor: "#F5F5F7",
  crosshairColor: CHART_TEXT_SECONDARY,
  textColor: CHART_TEXT_SECONDARY,
  fontSize: "12",
}

interface SettingsStore {
  settings: ChartSettings
  commit: (s: ChartSettings) => void
}

export const useChartSettings = create<SettingsStore>((set) => ({ settings: DEFAULT_CHART_SETTINGS, commit: (settings) => set({ settings }) }))

function rgba(hex: string, alpha: number): string {
  const h = hex.replace("#", "")
  const n = h.length === 3 ? h.split("").map((c) => c + c).join("") : h
  const r = parseInt(n.slice(0, 2), 16)
  const g = parseInt(n.slice(2, 4), 16)
  const b = parseInt(n.slice(4, 6), 16)
  return `rgba(${r},${g},${b},${alpha})`
}

/** TradingView property overrides for a settings object. */
export function overridesFor(s: ChartSettings): Record<string, string | number | boolean> {
  const out: Record<string, string | number | boolean> = {
    "paneProperties.background": s.background,
    "paneProperties.horzGridProperties.color": rgba(s.gridColor, 0.05),
    "crossHairProperties.color": s.crosshairColor,
    "scalesProperties.textColor": s.textColor,
    "scalesProperties.fontSize": Number(s.fontSize),
    "scalesProperties.backgroundColor": s.background,
    "scalesProperties.showSeriesLastValue": s.lastPriceLabel,
    "scalesProperties.showSeriesPrevCloseValue": s.highLowLabels,
    "mainSeriesProperties.showPriceLine": s.lastPriceLine,
    "mainSeriesProperties.showCountdown": s.countdown,
    "mainSeriesProperties.priceLineColor": s.lineColor,
    "mainSeriesProperties.highLowAvgPrice.highLowPriceLabelsVisible": s.highLowLabels,
    "mainSeriesProperties.statusViewStyle.showExchange": false,
    // The desktop legend (TradingView's, inside the plot). The mobile chart has no legend.
    "paneProperties.legendProperties.showSeriesTitle": s.title,
    "paneProperties.legendProperties.showSeriesOHLC": s.ohlc,
    "paneProperties.legendProperties.showBarChange": s.barChange,
    "paneProperties.legendProperties.showVolume": s.volume,
  }
  const up = s.upColor
  const down = s.downColor
  for (const style of ["candleStyle", "hollowCandleStyle"]) {
    out[`mainSeriesProperties.${style}.upColor`] = s.body ? up : "rgba(0,0,0,0)"
    out[`mainSeriesProperties.${style}.downColor`] = s.body ? down : "rgba(0,0,0,0)"
    out[`mainSeriesProperties.${style}.drawBorder`] = s.borders
    out[`mainSeriesProperties.${style}.borderUpColor`] = up
    out[`mainSeriesProperties.${style}.borderDownColor`] = down
    out[`mainSeriesProperties.${style}.drawWick`] = s.wick
    out[`mainSeriesProperties.${style}.wickUpColor`] = up
    out[`mainSeriesProperties.${style}.wickDownColor`] = down
  }
  out["mainSeriesProperties.barStyle.upColor"] = up
  out["mainSeriesProperties.barStyle.downColor"] = down
  if (s.precision !== "Default") {
    const dp = Number(s.precision)
    out["mainSeriesProperties.minTick"] = `${Math.pow(10, dp)},1,false`
  }
  return out
}
