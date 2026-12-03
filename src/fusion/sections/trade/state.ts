/**
 * Trade page UI state that is not a data-layer value and not a device preference.
 * Not persisted: a new visit starts with the Chart tab, the order book and "All". (The book panel open flag
 * is a device preference: `usePrefs().bookPanelOpen`. Lite or Pro and the last pair live in `state/trade.ts`.)
 */
import { create } from "zustand"

import type { Resolution } from "@/fusion/data"

export type ChartView = "chart" | "depth"
export type PanelTab = "book" | "trades"
export type BookFilter = "all" | "buys" | "sells"
export type QuoteCcy = "MON" | "USD"
export type ChartType = "candles" | "hollow" | "bars" | "line" | "area" | "baseline"
export type IndicatorKey = "volume" | "ma" | "ema" | "rsi" | "macd" | "bb" | "vwap"

interface TradeUiState {
  chartView: ChartView
  setChartView: (v: ChartView) => void
  /** The chart toolbar toggle. The book price header follows it. Default USD (the boards). */
  quoteCcy: QuoteCcy
  setQuoteCcy: (v: QuoteCcy) => void
  panelTab: PanelTab
  setPanelTab: (v: PanelTab) => void
  bookFilter: BookFilter
  setBookFilter: (v: BookFilter) => void
  /** Index into the tick ladder. `null` follows the source tick. */
  tickIndex: number | null
  setTickIndex: (v: number | null) => void
  /** Default 4H. */
  interval: Resolution
  setInterval: (v: Resolution) => void
  chartType: ChartType
  setChartType: (v: ChartType) => void
  indicators: Record<IndicatorKey, boolean>
  setIndicator: (k: IndicatorKey, on: boolean) => void
}

export const useTradeUi = create<TradeUiState>((set) => ({
  chartView: "chart",
  setChartView: (chartView) => set({ chartView }),
  quoteCcy: "USD",
  setQuoteCcy: (quoteCcy) => set({ quoteCcy }),
  panelTab: "book",
  setPanelTab: (panelTab) => set({ panelTab }),
  bookFilter: "all",
  setBookFilter: (bookFilter) => set({ bookFilter }),
  tickIndex: null,
  setTickIndex: (tickIndex) => set({ tickIndex }),
  interval: "240",
  setInterval: (interval) => set({ interval }),
  chartType: "candles",
  setChartType: (chartType) => set({ chartType }),
  indicators: { volume: true, ma: false, ema: false, rsi: false, macd: false, bb: false, vwap: false },
  setIndicator: (k, on) => set((s) => ({ indicators: { ...s.indicators, [k]: on } })),
}))

/** Interval menu entries: label in the menu, the title on the chip and the resolution. */
export const INTERVALS: ReadonlyArray<{ value: Resolution; menu: string; chip: string }> = [
  { value: "1", menu: "1 minute", chip: "1m" },
  { value: "5", menu: "5 minutes", chip: "5m" },
  { value: "15", menu: "15 minutes", chip: "15m" },
  { value: "60", menu: "1 hour", chip: "1H" },
  { value: "240", menu: "4 hours", chip: "4H" },
  { value: "D", menu: "1 day", chip: "1D" },
  { value: "W", menu: "1 week", chip: "1W" },
]

export function intervalChip(value: Resolution): string {
  return INTERVALS.find((i) => i.value === value)?.chip ?? "4H"
}
