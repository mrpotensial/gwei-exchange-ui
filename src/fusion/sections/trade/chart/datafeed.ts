/**
 * TradingView datafeed for Fusion. It reads candles only through the `market` service (`getCandles`, `subscribeCandles`), so mock
 * mode draws the fixture and live mode draws the real series. No fetch, no v1 import.
 *
 * Symbol name: `<base>|<quote>|<ccy>` where `ccy` is `USD` (the series as the source gives it, quote USDC) or `MON` (the series
 * divided, bar by bar, by the WMON price in USD). Interval strings are TradingView resolutions: "240" is 4H, "1D" and "1W".
 */
import type {
  Bar,
  DatafeedConfiguration,
  HistoryCallback,
  IBasicDataFeed,
  LibrarySymbolInfo,
  OnReadyCallback,
  PeriodParams,
  ResolutionString,
  ResolveCallback,
  SubscribeBarsCallback,
} from "@/../public/static/charting_library/charting_library"

import type { Candle, MarketService, PairRef, Resolution } from "@/fusion/data"

export const SUPPORTED_RESOLUTIONS = ["1", "5", "15", "60", "240", "1D", "1W"] as ResolutionString[]

export function toResolution(res: string): Resolution {
  if (res === "1D" || res === "D") return "D"
  if (res === "1W" || res === "W") return "W"
  return res as Resolution
}

export function toTvResolution(res: Resolution): ResolutionString {
  return (res === "D" ? "1D" : res === "W" ? "1W" : res) as ResolutionString
}

export interface FeedContext {
  service: MarketService
  /** The pair that is open now, with the WMON / USDC pair for the MON series. */
  getPair: () => PairRef | null
  getWmonPair: () => PairRef | null
  getPrice: () => number | null
  getLabel: () => string
}

export interface FusionFeed extends IBasicDataFeed {
  /** The bar that holds `timeSec`, from the series TradingView loaded last. */
  barAt(timeSec: number): Candle | null
  lastBar(): Candle | null
  /** True when the first request of the symbol came back with no bars: the chart shows "No price data yet". */
  isEmpty(): boolean
  /** Called every time bars load or a new tick arrives. */
  onBars(listener: () => void): () => void
  /**
   * Called when the first request of a symbol or interval returns bars. `complete` is true when the source gave fewer bars than
   * TradingView asked for: there is no older history, so the chart can fit the bars to the plot (`from` and `to` are seconds).
   */
  onFirstLoad(listener: (info: { from: number; to: number; complete: boolean }) => void): () => void
}

function decimalsFor(price: number | null): number {
  if (!price || !(price > 0)) return 6
  const d = Math.ceil(-Math.log10(price)) + 4
  return Math.min(12, Math.max(2, d))
}

function ccyOf(name: string): "USD" | "MON" {
  return name.endsWith("|MON") ? "MON" : "USD"
}

export function symbolName(base: string, quote: string, ccy: "USD" | "MON"): string {
  return `${base}|${quote}|${ccy}`
}

export function createFusionFeed(ctx: FeedContext): FusionFeed {
  const bars = new Map<number, Candle>()
  let last: Candle | null = null
  let empty = false
  const listeners = new Set<() => void>()
  const firstLoadListeners = new Set<(info: { from: number; to: number; complete: boolean }) => void>()
  const subs = new Map<string, () => void>()
  const emit = () => listeners.forEach((l) => l())

  async function series(ccy: "USD" | "MON", resolution: Resolution, from: number, to: number, countBack: number): Promise<Candle[]> {
    const ref = ctx.getPair()
    if (!ref) return []
    const q = { resolution, from, to, countBack }
    const own = await ctx.service.getCandles(ref, q)
    if (ccy === "USD" || own.length === 0) return own
    const wmon = ctx.getWmonPair()
    if (!wmon) return []
    const mon = await ctx.service.getCandles(wmon, q)
    const byTime = new Map(mon.map((c) => [c.time, c]))
    const out: Candle[] = []
    let ref0: Candle | undefined
    for (const c of own) {
      const m = byTime.get(c.time) ?? ref0
      if (!m || !(m.close > 0)) continue
      ref0 = m
      out.push({ time: c.time, open: c.open / m.open, high: c.high / m.close, low: c.low / m.close, close: c.close / m.close, volume: c.volume })
    }
    return out
  }

  const feed: FusionFeed = {
    onReady(cb: OnReadyCallback) {
      const config: DatafeedConfiguration = { supported_resolutions: SUPPORTED_RESOLUTIONS, supports_marks: false, supports_timescale_marks: false, supports_time: false }
      window.setTimeout(() => cb(config), 0)
    },
    searchSymbols(_input, _exchange, _type, onResult) {
      onResult([])
    },
    resolveSymbol(name: string, onResolve: ResolveCallback) {
      const price = ctx.getPrice()
      const ccy = ccyOf(name)
      const dp = ccy === "MON" ? 8 : decimalsFor(price)
      const info: LibrarySymbolInfo = {
        name: ctx.getLabel(),
        ticker: name,
        description: ctx.getLabel(),
        type: "crypto",
        session: "24x7",
        timezone: "Etc/UTC",
        exchange: "Gwei",
        listed_exchange: "Gwei",
        format: "price",
        minmov: 1,
        pricescale: Math.pow(10, dp),
        has_intraday: true,
        has_daily: true,
        has_weekly_and_monthly: false,
        supported_resolutions: SUPPORTED_RESOLUTIONS,
        volume_precision: 2,
        data_status: "streaming",
      }
      window.setTimeout(() => onResolve(info), 0)
    },
    getBars(info: LibrarySymbolInfo, resolution: ResolutionString, params: PeriodParams, onResult: HistoryCallback, onError: (reason: string) => void) {
      const ccy = ccyOf(info.ticker ?? "")
      series(ccy, toResolution(resolution), params.from, params.to, params.countBack)
        .then((candles) => {
          if (candles.length === 0) {
            if (params.firstDataRequest) {
              empty = true
              emit()
            }
            onResult([], { noData: true })
            return
          }
          if (params.firstDataRequest) empty = false
          for (const c of candles) bars.set(c.time, c)
          const lastCandle = candles[candles.length - 1]
          if (!last || lastCandle.time >= last.time) last = lastCandle
          const out: Bar[] = candles.map((c) => ({ time: c.time * 1000, open: c.open, high: c.high, low: c.low, close: c.close, volume: c.volume }))
          onResult(out, { noData: false })
          emit()
          if (params.firstDataRequest) {
            const info = { from: candles[0].time, to: lastCandle.time, complete: candles.length < params.countBack }
            firstLoadListeners.forEach((l) => l(info))
          }
        })
        .catch((e: unknown) => onError(e instanceof Error ? e.message : "Couldn’t load candles"))
    },
    subscribeBars(info: LibrarySymbolInfo, resolution: ResolutionString, onTick: SubscribeBarsCallback, guid: string) {
      const ref = ctx.getPair()
      if (!ref) return
      const ccy = ccyOf(info.ticker ?? "")
      // A MON series needs the WMON bar of the same time, so only the USD series streams.
      if (ccy === "MON") return
      const off = ctx.service.subscribeCandles(ref, toResolution(resolution), (c) => {
        bars.set(c.time, c)
        last = c
        onTick({ time: c.time * 1000, open: c.open, high: c.high, low: c.low, close: c.close, volume: c.volume })
        emit()
      })
      subs.set(guid, off)
    },
    unsubscribeBars(guid: string) {
      subs.get(guid)?.()
      subs.delete(guid)
    },
    barAt: (t) => bars.get(t) ?? null,
    lastBar: () => last,
    isEmpty: () => empty,
    onBars(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    onFirstLoad(listener) {
      firstLoadListeners.add(listener)
      return () => firstLoadListeners.delete(listener)
    },
  }
  return feed
}
