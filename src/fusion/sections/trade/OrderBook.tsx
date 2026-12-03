"use client"

/**
 * Order book and Recent trades: the desktop panel (F-Trade, 300px) and the mobile Transactions section (F-Trade-Mobile).
 *
 * Data: `book` service hooks only. The book is read-only market data. A row tap sends its price to the order ticket
 * through `useBookTap` (the ticket moves to Limit). Rows that hold one of the user's open limit orders show a dot.
 * "Recent trades" shows the Buys and Sells pressure bars only when the source knows the side (live trades have side null).
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react"

import {
  isEnabled,
  sameAddress,
  useActiveAddress,
  useBookStream,
  useConnection,
  useHasOrderBook,
  useMonUsd,
  useOpenOrders,
  useOrderBook,
  useTrades,
  useTradesStream,
  type BookLevel,
  type BookTrade,
  type LimitOrder,
  type OrderBook as OrderBookData,
  type PairRef,
} from "@/fusion/data"
import { ceilToTick, floorToTick } from "@/fusion/data/live/swap.math"
import { cn } from "@/fusion/lib/cn"
import { MISSING, formatPrice, formatTime } from "@/fusion/lib/format"
import { LIVE_GREY } from "@/fusion/shell"
import { useBookTap } from "@/fusion/state/bookTap"
import { useTradeSection } from "@/fusion/state"
import { Button, IconArrowDown, IconArrowUp, IconMinus, IconPlus, Skeleton, Tabs } from "@/fusion/ui"

import { bookSizeDesktop, bookSizeMobile, share, spreadText, tickDecimals, tickOptions, toMon, priceAtTick, tradeSize } from "./lib"
import { useTradeUi, type BookFilter } from "./state"

const LEVELS = 14
/** The book polls every 2 s. Data older than this, or a failed poll, shows as delayed. */
const STALE_MS = 6_000
const MONO = "font-fu-mono"

// ---------------------------------------------------------------------------------------------------------------
// Model
// ---------------------------------------------------------------------------------------------------------------
export interface BookRow {
  price: string
  /** The price as the row shows it. */
  priceText: string
  sizeText: string
  totalText: string
  /** Bar width in percent. */
  bar: number
  /** One of the user's open limit orders sits at this price. */
  mine: boolean
  side: "bid" | "ask"
}

export interface BookModel {
  status: "loading" | "error" | "nobook" | "ready"
  retry: () => void
  asks: BookRow[]
  bids: BookRow[]
  mid: { head: string; tail: string; text: string } | null
  /** "0.000050 (0.15%)" from the raw best bid and ask. `null` when a side is empty. */
  spread: string | null
  /** The last poll failed or the data is older than `STALE_MS`. */
  stale: boolean
  bidShare: number
  askShare: number
  tick: string
  tickList: string[]
  setTick: (tick: string) => void
  priceHeader: string
}

function samePair(book: OrderBookData | undefined, ref: PairRef): OrderBookData | undefined {
  return book && sameAddress(book.pair.base, ref.base) ? book : undefined
}

/** The open limit orders of one side of this pair, summed by the tick price they fall on. `size` is what still rests. */
function ownLevels(orders: readonly LimitOrder[] | undefined, base: string, side: "buy" | "sell", tick: string): Array<{ key: string; rate: string; size: number }> {
  const out = new Map<string, { key: string; rate: string; size: number }>()
  for (const o of orders ?? []) {
    if (!sameAddress(o.pair.base, base) || o.side !== side || (o.status !== "open" && o.status !== "partial")) continue
    const key = side === "buy" ? floorToTick(o.rate, tick) : ceilToTick(o.rate, tick)
    const rest = Math.max(0, Number(o.size) - Number(o.filledSize))
    const hit = out.get(key)
    if (hit) hit.size += rest
    else out.set(key, { key, rate: o.rate, size: rest })
  }
  return [...out.values()]
}

/**
 * Put the user's own limit orders into one side of the book (T-Limit-4-Open: a row at 0.033000 between the market rows, with 3.03K and
 * the totals below it raised by that size). `levels` run best price first. An order that falls on a price the book already lists adds
 * nothing: that row carries the dot. An order past the last listed level of a full book stays out of view. `forced` holds the prices of
 * the added rows, so the row is marked as the user's whatever the tick rounding says.
 */
function withOwnLevels(levels: BookLevel[], side: "bid" | "ask", own: Array<{ key: string; rate: string; size: number }>, dp: number): { levels: BookLevel[]; forced: Set<string> } {
  const forced = new Set<string>()
  if (own.length === 0) return { levels, forced }
  const out = levels.map((l) => ({ ...l }))
  const better = (a: number, b: number) => (side === "bid" ? a > b : a < b)
  for (const o of own) {
    if (out.some((l) => l.price === o.key || priceAtTick(l.price, dp) === o.key)) continue
    const rate = Number(o.rate)
    if (!Number.isFinite(rate) || o.size <= 0) continue
    let at = out.findIndex((l) => better(rate, Number(l.price)))
    if (at < 0) {
      if (out.length >= LEVELS) continue
      at = out.length
    }
    const before = at > 0 ? Number(out[at - 1].total) : 0
    for (let i = at; i < out.length; i += 1) out[i].total = String(Number(out[i].total) + o.size)
    out.splice(at, 0, { price: o.rate, size: String(o.size), total: String(before + o.size) })
    forced.add(o.rate)
  }
  return { levels: out, forced }
}

/** One order book view: grouped rows, depth bars, the mid price and the Bid and Ask share. Mount it where the book shows. */
export function useBookModel(ref: PairRef, variant: "desktop" | "mobile", available: boolean): BookModel {
  const ui = useTradeUi()
  const target = available ? ref : null
  const raw = useOrderBook(target)
  const sourceTick = raw.data?.tickSize ?? null
  // Finest first: the source tick is the finest the data holds, and the default, so the best bid and ask show unrounded.
  // Minus goes finer, plus goes coarser. An unknown source tick starts the ladder at 0.0001.
  const tickList = useMemo(() => tickOptions(sourceTick), [sourceTick])
  const tickIdx = Math.min(Math.max(ui.tickIndex ?? 0, 0), tickList.length - 1)
  const tick = tickList[tickIdx]
  const grouped = useOrderBook(target, { tick, levels: LEVELS })
  const monUsd = useMonUsd().data ?? null
  const open = useOpenOrders()
  useBookStream(target)

  // `lateAt` holds the `dataUpdatedAt` that went past `STALE_MS` with no newer poll, so a fresh poll clears it without a reset.
  const updatedAt = raw.dataUpdatedAt
  const [lateAt, setLateAt] = useState(0)
  useEffect(() => {
    if (!updatedAt) return
    const t = window.setTimeout(() => setLateAt(updatedAt), updatedAt + STALE_MS - Date.now())
    return () => window.clearTimeout(t)
  }, [updatedAt])
  const stale = raw.isError || (updatedAt > 0 && lateAt === updatedAt)

  const source = samePair(raw.data, ref)
  const book = samePair(grouped.data, ref)
  const dp = tickDecimals(tick)
  const monMode = ui.quoteCcy === "MON" && !!monUsd

  const orders = isEnabled("limit") ? open.data : undefined

  return useMemo<BookModel>(() => {
    const retry = () => void raw.refetch()
    const base: Omit<BookModel, "status" | "asks" | "bids" | "mid" | "spread" | "bidShare" | "askShare"> = {
      retry,
      stale,
      tick,
      tickList,
      setTick: (t: string) => ui.setTickIndex(Math.max(0, tickList.indexOf(t))),
      priceHeader: monMode ? "Price (MON)" : "Price (USD)",
    }
    const empty = { asks: [], bids: [], mid: null, spread: null, bidShare: 0, askShare: 0 }
    if (!available) return { ...base, ...empty, status: "nobook" }
    if (raw.isError && !source) return { ...base, ...empty, status: "error" }
    if (!source || !book) return { ...base, ...empty, status: "loading" }
    if (source.source === "none" || (source.bids.length === 0 && source.asks.length === 0)) {
      return { ...base, ...empty, status: "nobook" }
    }
    const mineAt = (side: "bid" | "ask") => {
      const set = new Set<string>()
      for (const o of orders ?? []) {
        if (!sameAddress(o.pair.base, ref.base) || (o.status !== "open" && o.status !== "partial")) continue
        if ((side === "bid") !== (o.side === "buy")) continue
        set.add(side === "bid" ? floorToTick(o.rate, tick) : ceilToTick(o.rate, tick))
      }
      return set
    }
    const mineBidSet = mineAt("bid")
    const mineAskSet = mineAt("ask")
    const sizeText = variant === "desktop" ? bookSizeDesktop : bookSizeMobile
    const own = (side: "bid" | "ask") => ownLevels(orders, ref.base, side === "bid" ? "buy" : "sell", tick)
    const bidLevels = withOwnLevels(book.bids, "bid", own("bid"), dp)
    const askLevels = withOwnLevels(book.asks, "ask", own("ask"), dp)
    const rows = (merged: { levels: BookLevel[]; forced: ReadonlySet<string> }, side: "bid" | "ask", mine: Set<string>): BookRow[] => {
      const { levels, forced } = merged
      const max = Number(levels[levels.length - 1]?.total ?? 0)
      return levels.map((l) => {
        let priceText = priceAtTick(l.price, dp)
        if (monMode) {
          const m = toMon(l.price, monUsd)
          priceText = m ? formatPrice(m, { currency: "", decimals: 6 }).text : MISSING
        }
        return {
          price: l.price,
          priceText,
          sizeText: sizeText(l.size),
          totalText: sizeText(l.total),
          bar: max > 0 ? Math.max(1, Math.round((Number(l.total) / max) * 1000) / 10) : 0,
          mine: forced.has(l.price) || mine.has(l.price) || mine.has(priceAtTick(l.price, dp)),
          side,
        }
      })
    }
    // Asks show highest first, so the best ask sits next to the mid price.
    const asks = rows(askLevels, "ask", mineAskSet).reverse()
    const bids = rows(bidLevels, "bid", mineBidSet)
    let mid: BookModel["mid"] = null
    if (source.mid) {
      const m = monMode ? toMon(source.mid, monUsd) : source.mid
      if (m) {
        const p = formatPrice(m, { currency: "", decimals: 6, dim: 2 })
        mid = { head: p.head, tail: p.tail, text: p.text }
      }
    }
    const px = (v: string | null) => {
      const p = v && (monMode ? toMon(v, monUsd) : v)
      return p ? Number(p) : null
    }
    const spread = spreadText(px(source.bestBid), px(source.bestAsk))
    const bidTotal = Number(source.bids[source.bids.length - 1]?.total ?? 0)
    const askTotal = Number(source.asks[source.asks.length - 1]?.total ?? 0)
    const bidShare = share(bidTotal, bidTotal + askTotal)
    return { ...base, status: "ready", asks, bids, mid, spread, bidShare, askShare: bidTotal + askTotal > 0 ? Math.round((100 - bidShare) * 10) / 10 : 0 }
  }, [raw, source, book, available, tick, tickList, ui.setTickIndex, monMode, monUsd, dp, orders, ref.base, variant, stale])
}

export interface TradesModel {
  status: "loading" | "error" | "empty" | "ready"
  trades: BookTrade[]
  /** Share of buys and sells in percent. `null` when no trade has a side. */
  pressure: { buy: number; sell: number } | null
  retry: () => void
}

export function useTradesModel(ref: PairRef, live = true): TradesModel {
  const query = useTrades(ref)
  useTradesStream(ref, live)
  return useMemo<TradesModel>(() => {
    const retry = () => void query.refetch()
    if (query.isError && !query.data) return { status: "error", trades: [], pressure: null, retry }
    if (!query.data) return { status: "loading", trades: [], pressure: null, retry }
    if (query.data.length === 0) return { status: "empty", trades: [], pressure: null, retry }
    const sided = query.data.filter((t) => t.side !== null)
    let pressure: TradesModel["pressure"] = null
    if (sided.length > 0) {
      const buy = sided.filter((t) => t.side === "buy").length
      const b = Math.round((buy / sided.length) * 100)
      pressure = { buy: b, sell: 100 - b }
    }
    return { status: "ready", trades: query.data, pressure, retry }
  }, [query])
}

// ---------------------------------------------------------------------------------------------------------------
// Shared pieces
// ---------------------------------------------------------------------------------------------------------------
function BookIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 7h14M5 12h10M5 17h6" />
    </svg>
  )
}

export function NoBook({ symbol, mobile }: { symbol: string; mobile?: boolean }) {
  return (
    <div role="status" className={cn("flex min-h-0 flex-1 flex-col items-center justify-center gap-3 px-4 text-center", mobile && "py-8")}>
      <span className="flex h-12 w-12 flex-none items-center justify-center rounded-fu-round text-fu-text-2">
        <BookIcon />
      </span>
      <div className="flex flex-col items-center gap-2">
        <p className={cn("m-0 font-bold text-fu-text", mobile ? "text-fu-15" : "text-fu-14")}>No order book for {symbol}</p>
        <p className={cn("m-0 text-fu-13 leading-[18px] text-fu-text-2", mobile ? "max-w-[260px] [text-wrap:balance]" : "max-w-[240px] [text-wrap:balance]")}>
          Market orders still fill through the aggregator. Limit orders need an order book.
        </p>
      </div>
    </div>
  )
}

function ErrorLine({ text, onRetry }: { text: string; onRetry: () => void }) {
  return (
    <div role="alert" className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 px-4 text-center">
      <p className="m-0 text-fu-14 font-semibold text-fu-text">{text}</p>
      <Button variant="secondary" size="xs" onClick={onRetry}>
        Try again
      </Button>
    </div>
  )
}

function Ratio({ model, mobile }: { model: BookModel; mobile?: boolean }) {
  if (mobile) {
    return (
      <div className="mt-2 flex h-7 flex-none flex-col justify-between">
        <div className="flex h-4 items-center justify-between text-fu-13">
          <span className="flex items-center gap-1 font-semibold text-fu-up">
            <IconArrowUp size={12} strokeWidth={2.5} />
            Bids {model.bidShare}%
          </span>
          <span className="flex items-center gap-1 font-semibold text-fu-down">
            Asks {model.askShare}%
            <IconArrowDown size={12} strokeWidth={2.5} />
          </span>
        </div>
        <div className="flex h-1.5 gap-0.5">
          <div className="rounded-fu-pill bg-fu-up" style={{ flex: model.bidShare }} />
          <div className="rounded-fu-pill bg-fu-down" style={{ flex: model.askShare }} />
        </div>
      </div>
    )
  }
  return (
    <div className="flex h-[60px] flex-none flex-col gap-2">
      {(
        [
          { label: "Bid", value: model.bidShare, tone: "up" as const },
          { label: "Ask", value: model.askShare, tone: "down" as const },
        ] as const
      ).map((r) => (
        <div key={r.label} className="flex flex-col gap-1">
          <div className="flex h-4 items-center justify-between text-fu-13">
            <span className={cn("flex items-center gap-1 font-semibold", r.tone === "up" ? "text-fu-up" : "text-fu-down")}>
              {r.tone === "up" ? <IconArrowUp size={12} strokeWidth={2.5} /> : <IconArrowDown size={12} strokeWidth={2.5} />}
              {r.label}
            </span>
            <span className="font-semibold">{r.value}%</span>
          </div>
          <div className="h-1.5 rounded-fu-pill bg-fu-line">
            <div className={cn("h-1.5 rounded-fu-pill", r.tone === "up" ? "bg-fu-up" : "bg-fu-down")} style={{ width: `${r.value}%` }} />
          </div>
        </div>
      ))}
    </div>
  )
}

function PressureBars({ pressure }: { pressure: { buy: number; sell: number } }) {
  return (
    <div className="flex h-[60px] flex-none flex-col gap-2">
      {(
        [
          { label: "Buys", value: pressure.buy, tone: "up" as const },
          { label: "Sells", value: pressure.sell, tone: "down" as const },
        ] as const
      ).map((r) => (
        <div key={r.label} className="flex flex-col gap-1">
          <div className="flex h-4 items-center justify-between text-fu-13">
            <span className={cn("flex items-center gap-1 font-semibold", r.tone === "up" ? "text-fu-up" : "text-fu-down")}>
              {r.tone === "up" ? <IconArrowUp size={12} strokeWidth={2.5} /> : <IconArrowDown size={12} strokeWidth={2.5} />}
              {r.label}
            </span>
            <span className="font-semibold">{r.value}%</span>
          </div>
          <div className="h-1.5 rounded-fu-pill bg-fu-line">
            <div className={cn("h-1.5 rounded-fu-pill", r.tone === "up" ? "bg-fu-up" : "bg-fu-down")} style={{ width: `${r.value}%` }} />
          </div>
        </div>
      ))}
    </div>
  )
}

/** Scroll the asks to their bottom and the bids to their top: the mid price is in view. */
function useRecenter(deps: unknown[]) {
  const asksRef = useRef<HTMLDivElement>(null)
  const bidsRef = useRef<HTMLDivElement>(null)
  const recenter = useCallback(() => {
    if (asksRef.current) asksRef.current.scrollTop = asksRef.current.scrollHeight
    if (bidsRef.current) bidsRef.current.scrollTop = 0
  }, [])
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useLayoutEffect(recenter, deps)
  return { asksRef, bidsRef, recenter }
}

function onRowTap(row: BookRow, afterTap?: () => void) {
  useBookTap.getState().tap(row.price, row.side)
  afterTap?.()
}

// ---------------------------------------------------------------------------------------------------------------
// Desktop
// ---------------------------------------------------------------------------------------------------------------
function DesktopRow({ row }: { row: BookRow }) {
  const ask = row.side === "ask"
  // A row is a "use as limit price" button only while the limit service is on: otherwise it has nothing to do.
  const tappable = isEnabled("limit")
  const className = cn(
    MONO,
    "relative grid h-6 w-full flex-none grid-cols-3 items-center gap-x-2 overflow-hidden rounded-fu-xs border-0 px-2 text-right text-fu-13 text-fu-text",
    tappable && "hover:bg-fu-chip",
    row.mine ? "bg-fu-chip" : "bg-transparent"
  )
  const cells = (
    <>
      <span className={cn("absolute inset-y-0 right-0 rounded-fu-xs", ask ? "bg-fu-down-fill" : "bg-fu-up-fill")} style={{ width: `${row.bar}%` }} />
      <span className={cn("relative flex items-center gap-1.5 text-left", ask ? "text-fu-down" : "text-fu-up")}>
        {row.mine && <span aria-hidden="true" className="h-1.5 w-1.5 flex-none rounded-fu-round bg-fu-text" />}
        {row.priceText}
      </span>
      <span className="relative">{row.sizeText}</span>
      <span className="relative text-fu-text-2">{row.totalText}</span>
    </>
  )
  return tappable ? (
    <button type="button" aria-label={row.mine ? `Your open order at ${row.priceText}` : `Use price ${row.priceText} as limit price`} onClick={() => onRowTap(row)} className={className}>
      {cells}
    </button>
  ) : (
    <div className={className}>{cells}</div>
  )
}

function DesktopSkeletonRows({ n }: { n: number }) {
  return (
    <>
      {Array.from({ length: n }, (_, i) => (
        <div key={i} className="grid h-7 flex-none grid-cols-3 items-center gap-x-2 px-2">
          <Skeleton w={64} h={8} faint />
          <Skeleton w={48} h={8} faint className="justify-self-end" />
          <Skeleton w={48} h={8} faint className="justify-self-end" />
        </div>
      ))}
    </>
  )
}

function DesktopBook({ model, baseSymbol, quoteSymbol }: { model: BookModel; baseSymbol: string; quoteSymbol: string }) {
  const ui = useTradeUi()
  const { asksRef, bidsRef, recenter } = useRecenter([model.status, model.asks.length, model.bids.length])
  const idx = model.tickList.indexOf(model.tick)
  const filter: BookFilter = ui.bookFilter
  const loading = model.status === "loading"
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      {!loading && (
      <div className="flex h-8 flex-none items-center justify-between">
        <div role="group" aria-label="Order book side" className="flex h-8 flex-none items-center gap-0.5 rounded-fu-pill bg-fu-chip p-0.5">
          {(
            [
              ["all", "All"],
              ["buys", "Buys"],
              ["sells", "Sells"],
            ] as const
          ).map(([v, label]) => (
            <button
              key={v}
              type="button"
              aria-pressed={filter === v}
              onClick={() => ui.setBookFilter(v)}
              className={cn(
                "h-7 whitespace-nowrap rounded-fu-pill border-0 px-2 text-fu-13 font-semibold",
                filter === v ? "bg-fu-hover text-fu-text" : "bg-transparent text-fu-text-2 hover:bg-fu-hover"
              )}
            >
              {label}
            </button>
          ))}
        </div>
        <div role="group" aria-label="Tick size" className="flex h-8 flex-none items-center rounded-fu-pill bg-fu-chip p-0.5">
          <button
            type="button"
            aria-label="Decrease tick size"
            disabled={idx <= 0 || loading}
            onClick={() => model.setTick(model.tickList[Math.max(0, idx - 1)])}
            className="flex h-7 w-7 flex-none items-center justify-center rounded-fu-pill border-0 bg-transparent text-fu-text hover:bg-fu-hover disabled:cursor-default disabled:opacity-40"
          >
            <IconMinus size={14} />
          </button>
          <span className="min-w-12 text-center text-fu-13 font-semibold">{model.tick}</span>
          <button
            type="button"
            aria-label="Increase tick size"
            disabled={idx >= model.tickList.length - 1 || loading}
            onClick={() => model.setTick(model.tickList[Math.min(model.tickList.length - 1, idx + 1)])}
            className="flex h-7 w-7 flex-none items-center justify-center rounded-fu-pill border-0 bg-transparent text-fu-text hover:bg-fu-hover disabled:cursor-default disabled:opacity-40"
          >
            <IconPlus size={14} />
          </button>
        </div>
      </div>
      )}
      <div className="grid h-5 flex-none grid-cols-3 items-center gap-x-2 px-2 text-fu-12 text-fu-text-2">
        <span>{model.priceHeader.replace("USD", quoteSymbol === "USDC" ? "USD" : quoteSymbol)}</span>
        <span className="text-right">Size ({baseSymbol})</span>
        <span className="text-right">Total</span>
      </div>
      {loading ? (
        <div role="status" aria-busy="true" aria-label="Loading order book" className="flex min-h-0 flex-1 flex-col gap-1">
          <div className="flex min-h-0 flex-1 flex-col justify-end overflow-hidden">
            <DesktopSkeletonRows n={9} />
          </div>
          <div className="h-14 flex-none px-3 pt-[18px]">
            <Skeleton w={96} h={16} faint />
          </div>
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
            <DesktopSkeletonRows n={9} />
          </div>
        </div>
      ) : (
        <>
          <div className="flex min-h-0 flex-1 flex-col gap-1">
            {filter !== "buys" && (
              <div ref={asksRef} className="fu-no-scrollbar flex min-h-0 flex-1 flex-col overflow-y-auto" role="list" aria-label="Asks">
                <div className="flex-1" />
                {model.asks.map((r) => (
                  <DesktopRow key={`a${r.price}`} row={r} />
                ))}
              </div>
            )}
            <div className="flex h-14 flex-none items-center justify-between gap-2 pl-3 pr-2">
              <div className="flex min-w-0 flex-col">
                <span className={cn("whitespace-nowrap text-[20px] font-bold leading-7 tracking-[-0.01em]", LIVE_GREY, model.stale && "text-fu-text-2")}>
                  {model.mid ? (
                    <>
                      {model.mid.head}
                      {model.mid.tail && <span className="text-fu-text-2">{model.mid.tail}</span>}
                    </>
                  ) : (
                    MISSING
                  )}
                </span>
                <span className="whitespace-nowrap text-fu-12 leading-4 text-fu-text-2">Spread {model.spread ?? MISSING}</span>
              </div>
              <button
                type="button"
                onClick={recenter}
                className="h-7 rounded-fu-pill border-0 bg-fu-chip px-3 text-fu-13 font-semibold text-fu-text hover:bg-fu-hover"
              >
                Recenter
              </button>
            </div>
            {filter !== "sells" && (
              <div ref={bidsRef} className="fu-no-scrollbar flex min-h-0 flex-1 flex-col overflow-y-auto" role="list" aria-label="Bids">
                {model.bids.map((r) => (
                  <DesktopRow key={`b${r.price}`} row={r} />
                ))}
              </div>
            )}
          </div>
          <Ratio model={model} />
        </>
      )}
    </div>
  )
}

function DesktopTrades({ model }: { model: TradesModel }) {
  const you = useActiveAddress()
  if (model.status === "loading") {
    return (
      <div role="status" aria-busy="true" aria-label="Loading trades" className="flex min-h-0 flex-1 flex-col gap-2">
        <div className="grid h-5 flex-none grid-cols-[64px_minmax(0,1fr)_minmax(64px,auto)] items-center gap-x-3 text-fu-12 text-fu-text-2">
          <span>Time</span>
          <span>Price</span>
          <span className="text-right">Size</span>
        </div>
        {Array.from({ length: 12 }, (_, i) => (
          <div key={i} className="grid h-7 flex-none grid-cols-[64px_minmax(0,1fr)_minmax(64px,auto)] items-center gap-x-3">
            <Skeleton w={56} h={8} faint />
            <Skeleton w={64} h={8} faint />
            <Skeleton w={40} h={8} faint className="justify-self-end" />
          </div>
        ))}
      </div>
    )
  }
  if (model.status === "error") return <ErrorLine text="Couldn’t load trades." onRetry={model.retry} />
  if (model.status === "empty") {
    return (
      <div role="status" className="flex min-h-0 flex-1 items-center justify-center text-fu-14 text-fu-text-2">
        No recent trades yet
      </div>
    )
  }
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      {model.pressure && <PressureBars pressure={model.pressure} />}
      <div className="grid h-5 flex-none grid-cols-[64px_minmax(0,1fr)_minmax(64px,auto)] items-center gap-x-3 text-fu-12 text-fu-text-2">
        <span>Time</span>
        <span>Price</span>
        <span className="text-right">Size</span>
      </div>
      <div className="fu-no-scrollbar flex min-h-0 flex-1 flex-col overflow-y-auto" role="list" aria-label="Recent trades">
        {model.trades.map((t) => {
          const dir = t.side ? (t.side === "buy" ? "up" : "down") : null
          return (
            <div key={t.id} role="listitem" className={cn(MONO, "grid h-7 flex-none grid-cols-[64px_minmax(0,1fr)_minmax(64px,auto)] items-center gap-x-3 text-fu-13")}>
              <span className="text-fu-text-2">{formatTime(t.time, { utc: true })}</span>
              <span className={cn("flex items-center gap-1", dir === "up" && "text-fu-up", dir === "down" && "text-fu-down")}>
                {dir === "up" && <IconArrowUp size={12} strokeWidth={2.5} />}
                {dir === "down" && <IconArrowDown size={12} strokeWidth={2.5} />}
                {formatPrice(t.price, { currency: "", decimals: 6 }).text}
                {you && t.trader && sameAddress(t.trader, you) && (
                  <span className="ml-1 inline-flex h-4 items-center rounded-fu-pill bg-fu-chip px-1.5 text-[11px] font-semibold leading-none text-fu-text">You</span>
                )}
              </span>
              <span className="text-right">{tradeSize(t.size)}</span>
            </div>
          )
        })}
      </div>
    </div>
  )
}

export interface BookPanelProps {
  pair: PairRef
  baseSymbol: string
  quoteSymbol: string
}

/** The desktop panel: "Orderbook" and "Trades" tabs. Mount it only while the panel is open: it starts the book streams. */
export function BookPanelDesktop({ pair, baseSymbol, quoteSymbol }: BookPanelProps) {
  const ui = useTradeUi()
  const available = useHasOrderBook(pair)
  const book = useBookModel(pair, "desktop", available)
  const showBook = available && book.status !== "nobook"
  const tab = showBook ? ui.panelTab : "trades"
  const trades = useTradesModel(pair, tab === "trades")
  const connection = useConnection().data
  return (
    <section aria-label={showBook ? "Order book and trades" : "Recent trades"} className="flex w-[300px] flex-none flex-col gap-2 overflow-hidden rounded-fu-panel bg-fu-panel p-4">
      <div className="flex h-8 flex-none items-center justify-between">
        <div role="group" aria-label="Panel view" className="flex items-center gap-1">
          {showBook && (
            <button
              type="button"
              aria-pressed={tab === "book"}
              onClick={() => ui.setPanelTab("book")}
              className={cn(
                "flex h-8 items-center gap-1.5 rounded-fu-pill border-0 px-2.5 text-fu-13 font-semibold",
                tab === "book" ? "bg-fu-hover text-fu-text" : "bg-transparent text-fu-text-2 hover:bg-fu-chip"
              )}
            >
              {book.status !== "loading" && (book.stale || connection?.status === "live") && (
                <span aria-hidden="true" className={cn("h-2 w-2 rounded-fu-round", book.stale ? "bg-fu-text-2" : "bg-fu-up")} />
              )}
              Orderbook
            </button>
          )}
          <button
            type="button"
            aria-pressed={tab === "trades"}
            onClick={() => ui.setPanelTab("trades")}
            className={cn(
              "h-8 whitespace-nowrap rounded-fu-pill border-0 px-2.5 text-fu-13 font-semibold",
              tab === "trades" ? "bg-fu-hover text-fu-text" : "bg-transparent text-fu-text-2 hover:bg-fu-chip"
            )}
          >
            Trades
          </button>
        </div>
        {tab === "book" && book.status === "ready" && book.stale && <span className="text-fu-13 text-fu-text-2">Delayed</span>}
      </div>
      {tab === "book" ? (
        book.status === "error" ? (
          <ErrorLine text="Couldn’t load the order book." onRetry={book.retry} />
        ) : (
          <DesktopBook model={book} baseSymbol={baseSymbol} quoteSymbol={quoteSymbol} />
        )
      ) : (
        <DesktopTrades model={trades} />
      )}
    </section>
  )
}

// ---------------------------------------------------------------------------------------------------------------
// Mobile
// ---------------------------------------------------------------------------------------------------------------
function MobileRow({ row, onTap }: { row: BookRow; onTap: () => void }) {
  const ask = row.side === "ask"
  const tappable = isEnabled("limit")
  const className = cn(MONO, "relative grid h-8 w-full flex-none grid-cols-[112px_1fr_1fr] items-center gap-x-2 border-0 bg-transparent p-0 text-right text-fu-13 text-fu-text")
  const cells = (
    <>
      <span className={cn("absolute inset-y-0.5 right-0 rounded-fu-xs", ask ? "bg-fu-down-fill" : "bg-fu-up-fill")} style={{ width: `${row.bar}%` }} />
      <span className={cn("relative flex items-center gap-1 text-left", ask ? "text-fu-down" : "text-fu-up")}>
        {ask ? <IconArrowDown size={12} strokeWidth={2.5} /> : <IconArrowUp size={12} strokeWidth={2.5} />}
        {row.mine && <span aria-hidden="true" className="h-1.5 w-1.5 flex-none rounded-fu-round bg-fu-text" />}
        {row.priceText}
      </span>
      <span className="relative">{row.sizeText}</span>
      <span className="relative text-fu-text-2">{row.totalText}</span>
    </>
  )
  return tappable ? (
    <button type="button" aria-label={row.mine ? `Your open order at ${row.priceText}` : `Use price ${row.priceText} as limit price`} onClick={onTap} className={className}>
      {cells}
    </button>
  ) : (
    <div className={className}>{cells}</div>
  )
}

function MobileBook({ model, baseSymbol, quoteSymbol }: { model: BookModel; baseSymbol: string; quoteSymbol: string }) {
  const ui = useTradeUi()
  const { setSection } = useTradeSection()
  const { asksRef, bidsRef, recenter } = useRecenter([model.status, model.asks.length, model.bids.length])
  const [tapped, setTapped] = useState<string | null>(null)
  const idx = model.tickList.indexOf(model.tick)
  const loading = model.status === "loading"
  // The tap highlights the row, then (after 0.3 s) the Trade section opens in Limit (N-Limit-BookTap-Mobile).
  useEffect(() => {
    if (!tapped) return
    const t = window.setTimeout(() => {
      setTapped(null)
      setSection("trade")
    }, 300)
    return () => window.clearTimeout(t)
  }, [tapped, setSection])
  const tap = (row: BookRow) => {
    onRowTap(row)
    setTapped(`${row.side}${row.price}`)
  }
  const filter = ui.bookFilter
  if (loading) {
    // N-Trade-Loading-Mobile: a card that hugs its skeleton rows. No chips, stepper, column header or Live pill.
    const rows = Array.from({ length: 5 }, (_, i) => (
      <div key={i} className="grid h-8 flex-none grid-cols-[112px_1fr_1fr] items-center gap-x-2">
        <Skeleton w={80} h={8} faint />
        <Skeleton w={54} h={8} faint className="justify-self-end" />
        <Skeleton w={56} h={8} faint className="justify-self-end" />
      </div>
    ))
    return (
      <section aria-label="Orderbook" className="flex flex-none flex-col rounded-fu-panel bg-fu-panel px-3 py-4">
        <div role="status" aria-busy="true" aria-label="Loading order book" className="flex flex-col">
          {rows}
          <div className="flex h-12 flex-none items-center">
            <Skeleton w={110} h={20} faint />
          </div>
          {rows}
        </div>
      </section>
    )
  }
  return (
    <section aria-label="Orderbook" className="flex min-h-0 flex-1 flex-col rounded-fu-panel bg-fu-panel p-3">
      <div className="flex h-11 flex-none items-center justify-between">
        <div className="flex gap-1">
          {(
            [
              ["all", "All"],
              ["buys", "Buys"],
              ["sells", "Sells"],
            ] as const
          ).map(([v, label]) => (
            <button
              key={v}
              type="button"
              aria-pressed={filter === v}
              onClick={() => ui.setBookFilter(v)}
              className={cn(
                "h-11 rounded-fu-pill border-0 px-3 text-fu-14 font-semibold",
                filter === v ? "bg-fu-hover text-fu-text" : "bg-transparent text-fu-text-2 hover:bg-fu-chip"
              )}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="flex items-center">
          <button
            type="button"
            aria-label="Smaller tick size"
            disabled={idx <= 0 || loading}
            onClick={() => model.setTick(model.tickList[Math.max(0, idx - 1)])}
            className="flex h-11 w-11 items-center justify-center rounded-fu-round border-0 bg-transparent text-fu-text disabled:opacity-40"
          >
            <IconMinus size={18} />
          </button>
          <span className={cn(MONO, "text-fu-14 font-semibold")}>{model.tick}</span>
          <button
            type="button"
            aria-label="Larger tick size"
            disabled={idx >= model.tickList.length - 1 || loading}
            onClick={() => model.setTick(model.tickList[Math.min(model.tickList.length - 1, idx + 1)])}
            className="flex h-11 w-11 items-center justify-center rounded-fu-round border-0 bg-transparent text-fu-text disabled:opacity-40"
          >
            <IconPlus size={18} />
          </button>
        </div>
      </div>
      <div className="mt-2 grid h-5 flex-none grid-cols-[112px_1fr_1fr] items-center gap-x-2 text-fu-13 text-fu-text-2">
        <span>{model.priceHeader.replace("USD", quoteSymbol === "USDC" ? "USD" : quoteSymbol)}</span>
        <span className="text-right">Size</span>
        <span className="text-right">Total</span>
      </div>
      {(
        <>
          <div className="flex min-h-0 flex-1 flex-col">
            {filter !== "buys" && (
              <div ref={asksRef} className="fu-no-scrollbar flex min-h-0 flex-1 flex-col overflow-y-auto">
                <div className="flex-1" />
                {model.asks.map((r) => (
                  <MobileRow key={`a${r.price}`} row={r} onTap={() => tap(r)} />
                ))}
              </div>
            )}
            <div className="flex h-12 flex-none items-center justify-between">
              <div className="flex min-w-0 flex-col">
                <span className={cn(MONO, "text-[20px] font-bold leading-7", LIVE_GREY, model.stale && "text-fu-text-2")}>{model.mid ? model.mid.text : MISSING}</span>
                <span className="whitespace-nowrap text-fu-12 leading-4 text-fu-text-2">Spread {model.spread ?? MISSING}</span>
              </div>
              <button type="button" onClick={recenter} className="h-11 rounded-fu-pill border-0 bg-fu-chip px-4 text-fu-14 font-semibold text-fu-text hover:bg-fu-hover">
                Recenter
              </button>
            </div>
            {filter !== "sells" && (
              <div ref={bidsRef} className="fu-no-scrollbar flex min-h-0 flex-1 flex-col overflow-y-auto">
                {model.bids.map((r) => (
                  <MobileRow key={`b${r.price}`} row={r} onTap={() => tap(r)} />
                ))}
              </div>
            )}
          </div>
          <Ratio model={model} mobile />
        </>
      )}
      <span className="sr-only">{baseSymbol}</span>
    </section>
  )
}

function MobileTrades({ model }: { model: TradesModel }) {
  const you = useActiveAddress()
  return (
    <section aria-label="Recent trades" className="flex min-h-0 flex-1 flex-col gap-2 overflow-hidden rounded-fu-panel bg-fu-panel p-4">
      <div className="flex h-6 flex-none items-center text-fu-14 font-bold">Recent trades</div>
      {model.status === "loading" ? (
        <div role="status" aria-busy="true" aria-label="Loading trades" className="flex flex-col">
          {Array.from({ length: 12 }, (_, i) => (
            <div key={i} className="grid h-[26px] flex-none grid-cols-[88px_1fr_56px] items-center gap-x-3">
              <Skeleton w={64} h={8} faint />
              <Skeleton w={64} h={8} faint />
              <Skeleton w={40} h={8} faint className="justify-self-end" />
            </div>
          ))}
        </div>
      ) : model.status === "error" ? (
        <ErrorLine text="Couldn’t load trades." onRetry={model.retry} />
      ) : model.status === "empty" ? (
        <div role="status" className="flex min-h-0 flex-1 items-center justify-center text-fu-14 text-fu-text-2">
          No recent trades yet
        </div>
      ) : (
        <>
          {model.pressure && <PressureBars pressure={model.pressure} />}
          <div className="grid h-5 flex-none grid-cols-[88px_1fr_56px] items-center gap-x-3 text-fu-13 text-fu-text-2">
            <span>Time</span>
            <span>Price</span>
            <span className="text-right">Size</span>
          </div>
          <div className="fu-no-scrollbar flex min-h-0 flex-1 flex-col overflow-y-auto" role="list" aria-label="Recent trades">
            {model.trades.map((t) => {
              const dir = t.side ? (t.side === "buy" ? "up" : "down") : null
              return (
                <div key={t.id} role="listitem" className={cn(MONO, "grid h-[26px] flex-none grid-cols-[88px_1fr_56px] items-center gap-x-3 text-fu-13")}>
                  <span className="text-fu-text-2">{formatTime(t.time, { utc: true })}</span>
                  <span className={cn("flex items-center gap-1", dir === "up" && "text-fu-up", dir === "down" && "text-fu-down")}>
                    {dir === "up" && <IconArrowUp size={12} strokeWidth={2.5} />}
                    {dir === "down" && <IconArrowDown size={12} strokeWidth={2.5} />}
                    {formatPrice(t.price, { currency: "", decimals: 6 }).text}
                    {you && t.trader && sameAddress(t.trader, you) && (
                      <span className="ml-1 inline-flex h-4 items-center rounded-fu-pill bg-fu-chip px-1.5 text-[11px] font-semibold leading-none text-fu-text">You</span>
                    )}
                  </span>
                  <span className="text-right">{tradeSize(t.size)}</span>
                </div>
              )
            })}
          </div>
        </>
      )}
    </section>
  )
}

/** Mobile "Transactions" section: the "Orderbook" and "Trades" tabs and the content. */
export function TransactionsMobile({ pair, baseSymbol, quoteSymbol }: BookPanelProps) {
  const ui = useTradeUi()
  const available = useHasOrderBook(pair)
  const book = useBookModel(pair, "mobile", available)
  const showBook = available && book.status !== "nobook"
  const tab = showBook ? ui.panelTab : "trades"
  const trades = useTradesModel(pair, tab === "trades")
  const connection = useConnection().data
  const bookStale = tab === "book" && book.stale
  return (
    <div className="mt-2 flex min-h-0 flex-1 flex-col gap-2">
      <div className="flex h-11 flex-none items-center justify-between">
        <Tabs
          aria-label="Transactions view"
          size={44}
          idPrefix="tx-tab"
          items={[
            ...(showBook ? [{ value: "book" as const, label: "Orderbook", controls: tab === "book" ? "tx-panel" : undefined }] : []),
            { value: "trades", label: "Trades", controls: tab === "trades" ? "tx-panel" : undefined },
          ]}
          value={tab}
          onValueChange={ui.setPanelTab}
        />
        {(bookStale || connection?.status === "live") && !(tab === "book" && book.status === "loading") && (
          <span className="flex items-center gap-2 text-fu-13 text-fu-text-2">
            <span aria-hidden="true" className={cn("h-2 w-2 rounded-fu-round", bookStale ? "bg-fu-text-2" : "bg-fu-up")} />
            {bookStale ? "Delayed" : "Live"}
          </span>
        )}
      </div>
      <div id="tx-panel" role="tabpanel" aria-labelledby={`tx-tab-${tab}`} className="flex min-h-0 flex-1 flex-col">
        {tab === "book" ? (
          book.status === "error" ? (
            <section aria-label="Orderbook" className="flex min-h-0 flex-1 flex-col rounded-fu-panel bg-fu-panel p-3">
              <ErrorLine text="Couldn’t load the order book." onRetry={book.retry} />
            </section>
          ) : (
            <MobileBook model={book} baseSymbol={baseSymbol} quoteSymbol={quoteSymbol} />
          )
        ) : (
          <MobileTrades model={trades} />
        )}
      </div>
    </div>
  )
}
