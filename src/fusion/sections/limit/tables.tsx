"use client"

/**
 * The limit order tables. Self-contained: they read through the data hooks, run the cancel themselves and raise their own
 * toasts, so the Trade bottom panel, the mobile Tables tab and the Portfolio page only mount them.
 *
 *   <OpenOrdersTable pair? layout />            Open orders: one-click Cancel, "Cancelling", part fills, empty state
 *   <OrderHistoryTable pair? layout sub />      History: Orders (limit and market rows) and Fills
 *
 * OpenOrdersTable returns `null` when the limit service is off (production today): the parent hides the Open orders tab.
 * OrderHistoryTable still renders when it is off: it shows the market rows of the portfolio service.
 * Desktop (`layout="desktop"`): header row and 40 px rows that fill the parent panel (the parent is a flex column and owns
 * the tab row and the refresh button). Mobile: the table brings its own panel with a title row, the refresh button and cards.
 * Two looks. `chrome` (default, Trade): the Trade boards. `chrome={false}` (Portfolio, where the page owns the tabs): the Portfolio
 * boards, with 56 px rows, their own column templates, the Filled cell on one line and one card for each row on mobile.
 * Boards: T-Limit-4-Open, T-Limit-5-Cancelling, TM-Open-Orders, N-Limit-Filled, N-Limit-History, N-Limit-OrdersEmpty, N-Portfolio-Tables
 * and the mobile twins.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useState } from "react"

import { isEnabled, useOpenOrders, type FillRow, type LimitOrder, type OrderHistoryRow, type PairRef } from "@/fusion/data"
import { cn } from "@/fusion/lib/cn"
import { Button, DimNumber, ErrorState, IconButton, IconRefreshSmall, Tr } from "@/fusion/ui"

import { useCancelOrder, useFillRows, useHistoryRows } from "./hooks"
import {
  STATUS_LABEL,
  baseSymbol,
  fmtAmount,
  fmtFee,
  fmtFeeShort,
  fmtRate,
  fmtStamp,
  matchesPair,
  openOrderView,
  quoteSymbol,
  type HistorySub,
  type LimitLayout,
  type OpenOrderView,
} from "./model"
import { CancellingButton, EmptyBlock, EmptyLine, FillBlock, FillCell, SidePill, SkeletonCard, SkeletonLine, TextPill, TxLink } from "./parts"

export type { HistorySub, LimitLayout } from "./model"

// Columns ------------------------------------------------------------------------------------------------------

/**
 * Every desktop table has two layouts. `full` is the board layout. `compact` is used when the panel is narrower than the width
 * `full` needs (Trade at 1280 x 800 gives the table 576 px): it drops what the other columns already say (the pair text, the
 * Tx hash text, the "avg" note, the side arrow) so the table fits with no horizontal scroll. Header and rows share one spec,
 * and the flexible tracks are `minmax(N,Nfr)` with an explicit minimum, so both grids resolve to the same tracks.
 */
export interface ColSpec {
  cols: string
  gap: number
  /** Width the grid needs: the sum of the track minimums, the gaps and the 16 px row padding. */
  min: number
}

const ROW_PAD = 16
export const spec = (cols: string, gap: number, tracks: number[]): ColSpec => ({ cols, gap, min: tracks.reduce((a, b) => a + b, 0) + gap * (tracks.length - 1) + ROW_PAD })

function openSpec(compact: boolean, showPair: boolean): ColSpec {
  // Board tracks (T-Limit-4-Open at 720 px: Size ends at 336, Price at 459, Filled starts at 475; N-Limit-OrderFunds-Portfolio at
  // 1376 px: 672, 928, 944). Price takes 1 share, Filled 1.4 and Order plus Size 2.6, with the minimums of the narrow board.
  if (!compact) return spec("minmax(196px,1.77fr) minmax(92px,0.83fr) minmax(100px,1fr) minmax(149px,1.4fr) 112px", 16, [196, 92, 100, 149, 112])
  const order = showPair ? 180 : 88
  return spec(`${order}px minmax(80px,1.2fr) minmax(80px,1fr) minmax(132px,1.4fr) 104px`, 12, [order, 80, 80, 132, 104])
}
/**
 * The Portfolio boards (N-Portfolio-Tables): the board's own templates, 16 px gaps and 56 px rows. The tracks are `minmax(N, Nfr)` with a
 * floor, so a narrow window scrolls the table sideways instead of squeezing a number.
 */
const PF_OPEN = spec("minmax(220px,1.5fr) minmax(110px,1fr) minmax(110px,1fr) minmax(160px,1.2fr) 144px", 16, [220, 110, 110, 160, 144])
const PF_ORDERS = spec("112px minmax(220px,1.5fr) minmax(110px,1.1fr) minmax(90px,1fr) minmax(50px,0.6fr) minmax(70px,0.8fr) 144px", 16, [112, 220, 110, 90, 50, 70, 144])
const PF_FILLS = spec("112px minmax(120px,1fr) 88px minmax(110px,1.2fr) minmax(90px,1fr) minmax(90px,1fr) minmax(90px,1fr) 40px", 16, [112, 120, 88, 110, 90, 90, 90, 40])
const ORDERS_FULL = spec("72px minmax(202px,1fr) 110px 90px 36px 70px 102px", 6, [72, 202, 110, 90, 36, 70, 102])
const ORDERS_COMPACT = spec("72px 98px 110px 68px 36px 72px 28px", 6, [72, 98, 110, 68, 36, 72, 28])
const FILLS_FULL = spec("76px 100px 64px minmax(110px,1fr) 72px minmax(88px,1fr) minmax(96px,1fr) 28px", 10, [76, 100, 64, 110, 72, 88, 96, 28])
const FILLS_COMPACT = spec("72px 44px minmax(110px,1fr) 66px minmax(88px,1fr) 64px 28px", 8, [72, 44, 110, 66, 88, 64, 28])

/**
 * The width of the table (the `role="table"` box), measured before paint and on every resize. 0 until measured: the full
 * layout shows then, so the first render never flashes the compact one on a wide panel.
 */
const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect
export function useTableWidth(): [(el: HTMLDivElement | null) => void, number] {
  const [el, setEl] = useState<HTMLDivElement | null>(null)
  const [width, setWidth] = useState(0)
  useIsoLayoutEffect(() => {
    if (!el) return
    const read = () => setWidth(Math.round(el.getBoundingClientRect().width))
    read()
    if (typeof ResizeObserver === "undefined") return
    const observer = new ResizeObserver(read)
    observer.observe(el)
    return () => observer.disconnect()
  }, [el])
  return [setEl, width]
}

/** Header row: 24 px, 13 px grey, the same grid as the rows. `flush`: no gap under it (the Portfolio boards, whose 56 px rows centre their content). */
export function HeaderRow({ spec: { cols, gap, min }, flush, children }: { spec: ColSpec; flush?: boolean; children: React.ReactNode }) {
  return (
    <div role="row" className={cn("grid h-9 flex-none items-center whitespace-nowrap rounded-[10px] bg-[color:var(--fu-table-head,var(--panel))] px-2 text-fu-13 text-fu-text-2", !flush && "mb-2")} style={{ gridTemplateColumns: cols, columnGap: gap, minWidth: min }}>
      {children}
    </div>
  )
}
export const Head = ({ children, right }: { children?: React.ReactNode; right?: boolean }) => (
  <span role="columnheader" className={cn(right && "text-right")}>
    {children}
  </span>
)

/** Trade rows sit inside the account card. Tall Portfolio rows sit on the page. */
export function DataRow({ spec: { cols, gap, min }, busy, dim, tall, children }: { spec: ColSpec; busy?: boolean; dim?: boolean; tall?: boolean; children: React.ReactNode }) {
  return (
    <Tr
      height={tall ? 56 : 40}
      radius={tall ? "block" : "sm"}
      hoverTone={tall ? "panel" : "none"}
      px={8}
      gap={gap}
      aria-busy={busy || undefined}
      className={cn("group/row flex-none text-fu-14", !tall && "hover:bg-fu-chip", dim && "opacity-70")}
      style={{ gridTemplateColumns: cols, minWidth: min }}
    >
      {children}
    </Tr>
  )
}

export const Cell = ({ right, className, title, children }: { right?: boolean; className?: string; title?: string; children: React.ReactNode }) => (
  <div role="cell" title={title} className={cn("flex items-center", right && "justify-end text-right", className)}>
    {children}
  </div>
)

export function Scroll({ label, minWidth, measureRef, children, busy }: { label: string; minWidth: number; measureRef: (el: HTMLDivElement | null) => void; children: React.ReactNode; busy?: boolean }) {
  return (
    <div ref={measureRef} role="table" aria-label={label} aria-busy={busy || undefined} className="flex min-h-0 flex-1 flex-col overflow-x-auto">
      <div className="flex min-h-0 flex-1 flex-col" style={{ minWidth }}>
        {children}
      </div>
    </div>
  )
}

export function ListScroll({ children }: { children: React.ReactNode }) {
  return <div className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain">{children}</div>
}

// Mobile shells ------------------------------------------------------------------------------------------------

function MobileRefresh({ onClick, spinning }: { onClick: () => void; spinning: boolean }) {
  return (
    <IconButton aria-label="Refresh" size={44} tone="chip" onClick={onClick}>
      <IconRefreshSmall size={20} className={cn(spinning && "fu-spin")} />
    </IconButton>
  )
}

export function ListError({ what, onRetry }: { what: string; onRetry: () => void }) {
  return <ErrorState title={`Couldn't load ${what}`} action={<Button variant="secondary" size="sm" onClick={onRetry}>Try again</Button>} />
}

// Open orders --------------------------------------------------------------------------------------------------

export interface OpenOrdersTableProps {
  /** Show only the orders of this pair (Trade). Without it every order of the wallet shows (Portfolio). */
  pair?: PairRef
  layout: LimitLayout
  /**
   * Default true: the mobile table draws its own title row ("Open orders · n" and the refresh button) and the desktop empty
   * state is one line. Pass false when the parent already has the section tabs (Portfolio): the mobile table then shows the cards
   * only and the desktop empty state is the centred block.
   */
  chrome?: boolean
}

export function OpenOrdersTable({ pair, layout, chrome = true }: OpenOrdersTableProps) {
  if (!isEnabled("limit")) return null
  return <OpenOrdersInner pair={pair} layout={layout} chrome={chrome} />
}

function OpenOrdersInner({ pair, layout, chrome = true }: OpenOrdersTableProps) {
  const query = useOpenOrders()
  const [gone, setGone] = useState<ReadonlySet<string>>(() => new Set())
  const onDone = useCallback((id: string) => setGone((prev) => new Set(prev).add(id)), [])
  const rows = useMemo(() => (query.data ?? []).filter((o) => matchesPair(o, pair) && !gone.has(o.id)).map(openOrderView), [query.data, pair, gone])
  const loading = query.isPending && query.fetchStatus !== "idle"
  const failed = query.isError && !query.data
  const [measureRef, width] = useTableWidth()
  const board = !chrome

  if (layout === "mobile") {
    // Trade: one panel with a title row and the cards. Portfolio: the page has the tabs, so each order is a card of its own (N-Portfolio-Tables-Mobile).
    if (board && !loading && !failed && rows.length > 0) {
      return (
        <>
          {rows.map((v) => (
            <section key={v.order.id} aria-label="Open order" className="flex flex-none flex-col rounded-fu-panel bg-fu-panel p-4">
              <OpenOrderCard view={v} onDone={onDone} />
            </section>
          ))}
        </>
      )
    }
    return (
      <section aria-label="Open orders" aria-busy={loading || undefined} className={cn("flex flex-none flex-col rounded-fu-panel bg-fu-panel", board ? "p-4" : "px-4 pb-4 pt-1")}>
        {chrome && (
          <div className="flex h-11 items-center justify-between">
            <span className="text-fu-15 font-bold text-fu-text">{rows.length > 0 ? `Open orders · ${rows.length}` : "Open orders"}</span>
            <MobileRefresh onClick={() => void query.refetch()} spinning={query.isFetching && !loading} />
          </div>
        )}
        {loading ? (
          <>
            <SkeletonCard />
            <SkeletonCard />
          </>
        ) : failed ? (
          <ListError what="open orders" onRetry={() => void query.refetch()} />
        ) : rows.length === 0 ? (
          <EmptyBlock title="No open orders" body="Limit orders you place will appear here." className="pb-3" />
        ) : (
          <div className="flex flex-col gap-4">
            {rows.map((v) => (
              <OpenOrderCard key={v.order.id} view={v} onDone={onDone} />
            ))}
          </div>
        )}
      </section>
    )
  }

  // The panel is narrower than the board layout needs: use the compact layout. With a `pair` every row is that pair, so
  // the compact layout leaves the pair text out (the column names carry the units). The Portfolio look has no compact layout.
  const compact = !board && width > 0 && width < openSpec(false, true).min
  const showPair = !(compact && pair)
  const grid = board ? PF_OPEN : openSpec(compact, showPair)

  if (loading) {
    return (
      <Scroll label="Open orders" minWidth={grid.min} measureRef={measureRef} busy>
        <OpenHeader grid={grid} sizeHead="Size" priceHead="Price" flush={board} />
        <SkeletonLine cols={grid.cols} gap={grid.gap} widths={[showPair ? 160 : 72, 56, 64, 120, 0]} align={["start", "end", "end", "start", "end"]} />
        <SkeletonLine cols={grid.cols} gap={grid.gap} widths={[showPair ? 160 : 72, 56, 64, 120, 0]} align={["start", "end", "end", "start", "end"]} />
      </Scroll>
    )
  }
  if (failed) return <ListError what="open orders" onRetry={() => void query.refetch()} />
  if (rows.length === 0) {
    return chrome ? (
      <EmptyLine title="No open orders" body="Limit orders you place will appear here." />
    ) : (
      <EmptyBlock title="No open orders" body="Limit orders you place will appear here." className="min-h-0 flex-1 justify-center pt-0" />
    )
  }

  const first = rows[0].order.pairLabel
  const sizeHead = pair ? `Size (${baseSymbol(first)})` : "Size"
  const priceHead = pair ? `Price (${quoteSymbol(first)})` : "Price"
  return (
    <Scroll label="Open orders" minWidth={grid.min} measureRef={measureRef}>
      <OpenHeader grid={grid} sizeHead={sizeHead} priceHead={priceHead} flush={board} />
      <ListScroll>
        {rows.map((v) => (
          <OpenOrderRow key={v.order.id} view={v} showPair={showPair} compact={compact} grid={grid} onDone={onDone} units={!pair} board={board} />
        ))}
      </ListScroll>
    </Scroll>
  )
}

function OpenHeader({ grid, sizeHead, priceHead, flush }: { grid: ColSpec; sizeHead: string; priceHead: string; flush?: boolean }) {
  return (
    <HeaderRow spec={grid} flush={flush}>
      <Head>Order</Head>
      <Head right>{sizeHead}</Head>
      <Head right>{priceHead}</Head>
      <Head>Filled</Head>
      <Head />
    </HeaderRow>
  )
}

/**
 * `units`: the table lists several pairs (Portfolio), so Size and Price carry their token symbol.
 * `board`: the Portfolio look (56 px row, plain numbers, the Filled cell on one line).
 */
function OpenOrderRow({ view, showPair, compact, grid, onDone, units, board }: { view: OpenOrderView; showPair: boolean; compact: boolean; grid: ColSpec; onDone: (id: string) => void; units: boolean; board: boolean }) {
  const { order } = view
  const action = useCancelOrder(order, "desktop", onDone)
  return (
    <DataRow spec={grid} tall={board} busy={action.cancelling} dim={action.cancelling}>
      <Cell className="min-w-0 gap-2 whitespace-nowrap" title={showPair ? undefined : order.pairLabel}>
        <SidePill side={order.side} icon={!compact} />
        <span className="font-semibold">Limit</span>
        {showPair ? <span className="text-fu-13 text-fu-text-2">{order.pairLabel}</span> : <span className="sr-only">{order.pairLabel}</span>}
      </Cell>
      <Cell right className="whitespace-nowrap font-semibold tabular-nums">
        {board ? view.amount : <DimNumber text={view.amount} />}
        {units && <>&nbsp;{baseSymbol(order.pairLabel)}</>}
      </Cell>
      <Cell right className="whitespace-nowrap font-semibold tabular-nums">
        {view.price}
        {units && <>&nbsp;{quoteSymbol(order.pairLabel)}</>}
      </Cell>
      <Cell>
        <div className="min-w-0 flex-1">
          <FillCell percent={view.percent} partText={view.partText} narrow={compact} inline={board} />
        </div>
      </Cell>
      <Cell right>
        {action.cancelling ? (
          <CancellingButton layout="desktop" tall={units} />
        ) : (
          // Trade board: 65 x 28. Portfolio board (the table lists several pairs): 73 x 32.
          <Button variant="secondary" size={units ? "sm" : "xs"} aria-label={view.aria} className="group-hover/row:bg-fu-hover" onClick={action.cancel}>
            Cancel
          </Button>
        )}
      </Cell>
    </DataRow>
  )
}

function OpenOrderCard({ view, onDone }: { view: OpenOrderView; onDone: (id: string) => void }) {
  const { order } = view
  const action = useCancelOrder(order, "mobile", onDone)
  const base = baseSymbol(order.pairLabel)
  return (
    <div aria-busy={action.cancelling || undefined} className={cn("flex flex-col gap-3", action.cancelling && "opacity-60")}>
      <div className="flex items-center gap-2">
        <TextPill>{view.sideLabel} · Limit</TextPill>
        <span className="text-fu-15 font-bold text-fu-text">{order.pairLabel}</span>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Labeled label="Amount" value={`${view.amount} ${base}`} />
        <Labeled label="Price" value={`${view.price} ${quoteSymbol(order.pairLabel)}`} />
      </div>
      <FillBlock percent={view.percent} partText={view.partText} />
      {action.cancelling ? (
        <CancellingButton layout="mobile" />
      ) : (
        <Button variant="secondary" size="lg" fullWidth aria-label={view.aria} onClick={action.cancel}>
          Cancel
        </Button>
      )}
    </div>
  )
}

function Labeled({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex min-w-0 flex-col">
      <span className="text-fu-13 leading-4 text-fu-text-2">{label}</span>
      <span className="whitespace-nowrap text-fu-15 font-semibold leading-5 tabular-nums text-fu-text">{value}</span>
    </div>
  )
}

// History ------------------------------------------------------------------------------------------------------

export interface OrderHistoryTableProps {
  /** Reserved for a per pair filter. History rows carry their pair, so every pair of the wallet shows today. */
  pair?: PairRef
  layout: LimitLayout
  /** Orders or Fills. On desktop the parent panel owns the toggle. On mobile the table has its own toggle. */
  sub: HistorySub
  /**
   * Default true. Pass false when the parent already has the section tabs (Portfolio): the mobile table then shows the cards only,
   * with no "History" title and no Orders/Fills toggle, and the desktop empty state is the centred block.
   */
  chrome?: boolean
  /** Called when the mobile toggle changes. Without it the mobile table keeps the choice itself, starting from `sub`. */
  onSubChange?: (sub: HistorySub) => void
}

/** Renders with the limit service off too: the list then holds the market rows of the portfolio service only. */
export function OrderHistoryTable(props: OrderHistoryTableProps) {
  return <OrderHistoryInner {...props} />
}

const EMPTY_COPY = {
  orders: { title: "No order history", body: "Your past orders will appear here." },
  fills: { title: "No fills yet", body: "Filled trades will appear here." },
} as const

function OrderHistoryInner({ layout, sub, chrome = true, onSubChange }: OrderHistoryTableProps) {
  const [local, setLocal] = useState<HistorySub>(sub)
  useEffect(() => setLocal(sub), [sub])
  const active = onSubChange || !chrome ? sub : layout === "mobile" ? local : sub
  const setSub = (next: HistorySub) => {
    setLocal(next)
    onSubChange?.(next)
  }

  const orders = useHistoryRows()
  const fills = useFillRows()
  const list = active === "orders" ? orders : fills
  const empty = EMPTY_COPY[active]
  const failed = list.error && list.rows.length === 0
  const [measureRef, width] = useTableWidth()
  const board = !chrome

  if (layout === "mobile") {
    // Portfolio: one card for each row (N-Portfolio-Tables-Mobile). Trade: one panel with the title row and the Orders and Fills toggle.
    if (board && !list.loading && !failed && list.rows.length > 0) {
      return (
        <>
          {active === "orders"
            ? orders.rows.map((r) => (
                <section key={r.id} aria-label="Order" className="flex flex-none flex-col rounded-fu-panel bg-fu-panel p-4">
                  <HistoryOrderCard row={r} board />
                </section>
              ))
            : fills.rows.map((r) => (
                <section key={r.id} aria-label="Fill" className="flex flex-none flex-col rounded-fu-panel bg-fu-panel p-4">
                  <FillCard row={r} board />
                </section>
              ))}
        </>
      )
    }
    return (
      <section aria-label="History" aria-busy={list.loading || undefined} className={cn("flex flex-none flex-col rounded-fu-panel bg-fu-panel", board ? "p-4" : "px-4 pb-1 pt-1")}>
        {chrome && (
          <div className="flex h-[52px] items-center justify-between">
            <span className="text-fu-15 font-bold text-fu-text">History</span>
            <div role="group" aria-label="History view" className="flex h-12 gap-0.5 rounded-fu-pill bg-fu-chip p-0.5">
              {(["orders", "fills"] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  aria-pressed={active === k}
                  onClick={() => setSub(k)}
                  className={cn("h-11 min-w-11 rounded-fu-pill border-0 px-3.5 text-fu-14 font-semibold", active === k ? "bg-fu-hover text-fu-text" : "bg-transparent text-fu-text-2 hover:text-fu-text")}
                >
                  {k === "orders" ? "Orders" : "Fills"}
                </button>
              ))}
            </div>
          </div>
        )}
        {list.loading ? (
          <>
            <SkeletonCard />
            <SkeletonCard />
          </>
        ) : failed ? (
          <ListError what={active === "orders" ? "order history" : "fills"} onRetry={list.refetch} />
        ) : list.rows.length === 0 ? (
          <EmptyBlock title={empty.title} body={empty.body} className="pb-4" />
        ) : active === "orders" ? (
          orders.rows.map((r) => <HistoryOrderCard key={r.id} row={r} />)
        ) : (
          fills.rows.map((r) => <FillCard key={r.id} row={r} />)
        )}
      </section>
    )
  }

  const compact = !board && width > 0 && width < (active === "orders" ? ORDERS_FULL : FILLS_FULL).min
  const ordersGrid = board ? PF_ORDERS : compact ? ORDERS_COMPACT : ORDERS_FULL
  const fillsGrid = board ? PF_FILLS : compact ? FILLS_COMPACT : FILLS_FULL

  if (list.loading) {
    return active === "orders" ? (
      <Scroll label="Order history" minWidth={ordersGrid.min} measureRef={measureRef} busy>
        <OrdersHeader grid={ordersGrid} flush={board} />
        <SkeletonLine cols={ordersGrid.cols} gap={ordersGrid.gap} widths={[64, 160, 56, 64, 28, 56, 72]} align={["start", "start", "end", "end", "end", "start", "end"]} />
        <SkeletonLine cols={ordersGrid.cols} gap={ordersGrid.gap} widths={[64, 160, 56, 64, 28, 56, 72]} align={["start", "start", "end", "end", "end", "start", "end"]} />
      </Scroll>
    ) : (
      <Scroll label="Fills" minWidth={fillsGrid.min} measureRef={measureRef} busy>
        <FillsHeader grid={fillsGrid} compact={compact} flush={board} />
        <SkeletonLine cols={fillsGrid.cols} gap={fillsGrid.gap} widths={compact ? [64, 32, 88, 56, 72, 48, 0] : [64, 88, 48, 88, 56, 72, 72, 0]} align={compact ? ["start", "start", "end", "end", "end", "end", "start"] : ["start", "start", "start", "end", "end", "end", "end", "start"]} />
        <SkeletonLine cols={fillsGrid.cols} gap={fillsGrid.gap} widths={compact ? [64, 32, 88, 56, 72, 48, 0] : [64, 88, 48, 88, 56, 72, 72, 0]} align={compact ? ["start", "start", "end", "end", "end", "end", "start"] : ["start", "start", "start", "end", "end", "end", "end", "start"]} />
      </Scroll>
    )
  }
  if (failed) return <ListError what={active === "orders" ? "order history" : "fills"} onRetry={list.refetch} />
  if (list.rows.length === 0) {
    return chrome ? <EmptyLine title={empty.title} body={empty.body} /> : <EmptyBlock title={empty.title} body={empty.body} className="min-h-0 flex-1 justify-center pt-0" />
  }

  return active === "orders" ? (
    <Scroll label="Order history" minWidth={ordersGrid.min} measureRef={measureRef}>
      <OrdersHeader grid={ordersGrid} flush={board} />
      <ListScroll>
        {orders.rows.map((r) => (
          <HistoryOrderRow key={r.id} row={r} compact={compact} grid={ordersGrid} board={board} />
        ))}
      </ListScroll>
    </Scroll>
  ) : (
    <Scroll label="Fills" minWidth={fillsGrid.min} measureRef={measureRef}>
      <FillsHeader grid={fillsGrid} compact={compact} flush={board} />
      <ListScroll>
        {fills.rows.map((r) => (
          <FillRowView key={r.id} row={r} compact={compact} grid={fillsGrid} board={board} />
        ))}
      </ListScroll>
    </Scroll>
  )
}

function OrdersHeader({ grid, flush }: { grid: ColSpec; flush?: boolean }) {
  return (
    <HeaderRow spec={grid} flush={flush}>
      <Head>Time</Head>
      <Head>Order</Head>
      <Head right>Size</Head>
      <Head right>Price</Head>
      <Head right>Filled</Head>
      <Head>Status</Head>
      <Head right>Tx</Head>
    </HeaderRow>
  )
}

function FillsHeader({ grid, compact, flush }: { grid: ColSpec; compact: boolean; flush?: boolean }) {
  return (
    <HeaderRow spec={grid} flush={flush}>
      <Head>Time</Head>
      {!compact && <Head>Pair</Head>}
      <Head>Side</Head>
      <Head right>Size</Head>
      <Head right>Price</Head>
      <Head right>Total</Head>
      <Head right>{compact ? "Fee (MON)" : "Fee"}</Head>
      <Head />
    </HeaderRow>
  )
}

const typeLabel = (row: OrderHistoryRow) => (row.kind === "limit" ? "Limit" : "Market")

function HistoryOrderRow({ row, compact, grid, board }: { row: OrderHistoryRow; compact: boolean; grid: ColSpec; board: boolean }) {
  if (board) {
    // N-Portfolio-Tables, Order history: the time at 14 px, a plain price ("0.034439 avg") and the Tx link without a pill.
    return (
      <DataRow spec={grid} tall>
        <Cell className="whitespace-nowrap text-fu-text-2">{fmtStamp(row.time)}</Cell>
        <Cell className="min-w-0 gap-2 whitespace-nowrap">
          <SidePill side={row.side} />
          <span className="font-semibold">{typeLabel(row)}</span>
          <span className="text-fu-13 text-fu-text-2">{row.pairLabel}</span>
        </Cell>
        <Cell right className="whitespace-nowrap font-semibold tabular-nums">
          {fmtAmount(row.size)} {baseSymbol(row.pairLabel)}
        </Cell>
        <Cell right className="whitespace-nowrap tabular-nums">
          {fmtRate(row.price)}
          {row.kind === "market" ? " avg" : ""}
        </Cell>
        <Cell right className="tabular-nums">
          {Math.round(row.filledPercent)}%
        </Cell>
        <Cell className="whitespace-nowrap text-fu-text-2">{STATUS_LABEL[row.status]}</Cell>
        <Cell right>
          <TxLink hash={row.txHash} variant="inline" />
        </Cell>
      </DataRow>
    )
  }
  return (
    <DataRow spec={grid}>
      <Cell className="whitespace-nowrap text-fu-13 text-fu-text-2">{fmtStamp(row.time)}</Cell>
      <Cell className="gap-1.5 whitespace-nowrap" title={compact ? row.pairLabel : undefined}>
        <SidePill side={row.side} icon={!compact} />
        <span className="font-semibold">{typeLabel(row)}</span>
        {!compact && <span className="text-fu-13 text-fu-text-2">{row.pairLabel}</span>}
        {compact && <span className="sr-only">{row.pairLabel}</span>}
      </Cell>
      <Cell right className="whitespace-nowrap font-semibold tabular-nums" title={compact ? row.pairLabel : undefined}>
        {fmtAmount(row.size)} {baseSymbol(row.pairLabel)}
      </Cell>
      <Cell right className="whitespace-nowrap font-semibold tabular-nums" title={row.kind === "market" ? "Average price" : undefined}>
        {fmtRate(row.price)}
        {row.kind === "market" && !compact && <span className="ml-[3px] text-fu-13 font-medium text-fu-text-2">avg</span>}
      </Cell>
      <Cell right className="text-fu-13 text-fu-text-2">
        {Math.round(row.filledPercent)}%
      </Cell>
      <Cell className="whitespace-nowrap text-fu-13 text-fu-text-2">{STATUS_LABEL[row.status]}</Cell>
      <Cell right>
        <TxLink hash={row.txHash} variant={compact ? "icon" : "desktop"} />
      </Cell>
    </DataRow>
  )
}

function FillRowView({ row, compact, grid, board }: { row: FillRow; compact: boolean; grid: ColSpec; board: boolean }) {
  if (board) {
    // N-Portfolio-Tables, Fill history: the time at 14 px, bold pair, size and total, a plain price, the fee in grey and a 32 px explorer chip.
    return (
      <DataRow spec={grid} tall>
        <Cell className="whitespace-nowrap text-fu-text-2">{fmtStamp(row.time)}</Cell>
        <Cell className="min-w-0 whitespace-nowrap font-semibold">{row.pairLabel}</Cell>
        <Cell>
          <SidePill side={row.side} />
        </Cell>
        <Cell right className="whitespace-nowrap font-semibold tabular-nums">
          {fmtAmount(row.size)} {baseSymbol(row.pairLabel)}
        </Cell>
        <Cell right className="tabular-nums">
          {fmtRate(row.price)}
        </Cell>
        <Cell right className="whitespace-nowrap font-semibold tabular-nums">
          {fmtAmount(row.total)} {quoteSymbol(row.pairLabel)}
        </Cell>
        <Cell right className="whitespace-nowrap text-fu-text-2 tabular-nums">
          {fmtFee(row.fee)}
        </Cell>
        <Cell>
          <TxLink hash={row.txHash} variant="chip" />
        </Cell>
      </DataRow>
    )
  }
  return (
    <DataRow spec={grid}>
      <Cell className="whitespace-nowrap text-fu-13 text-fu-text-2">{fmtStamp(row.time)}</Cell>
      {!compact && <Cell className="whitespace-nowrap font-semibold">{row.pairLabel}</Cell>}
      <Cell title={compact ? row.pairLabel : undefined}>
        <SidePill side={row.side} icon={!compact} />
        {compact && <span className="sr-only">{row.pairLabel}</span>}
      </Cell>
      <Cell right className="whitespace-nowrap font-semibold tabular-nums" title={compact ? row.pairLabel : undefined}>
        {fmtAmount(row.size)} {baseSymbol(row.pairLabel)}
      </Cell>
      <Cell right className="font-semibold tabular-nums">
        {fmtRate(row.price)}
      </Cell>
      <Cell right className="whitespace-nowrap tabular-nums">
        {fmtAmount(row.total)} {quoteSymbol(row.pairLabel)}
      </Cell>
      <Cell right className="whitespace-nowrap text-fu-text-2 tabular-nums">
        {compact ? fmtFeeShort(row.fee) : fmtFee(row.fee)}
      </Cell>
      <Cell>
        <TxLink hash={row.txHash} variant="icon" />
      </Cell>
    </DataRow>
  )
}

/**
 * `board`: the Portfolio card (N-Portfolio-Tables-Mobile). The card is its own panel, so there is no divider. The labels read "Size",
 * the footer reads "6 Oct 02:04 · Filled 100%" and the link is the plain underlined one.
 */
function HistoryOrderCard({ row, board }: { row: OrderHistoryRow; board?: boolean }) {
  return (
    <div className={cn("flex flex-col", board ? "gap-3" : "gap-2 border-0 border-t border-solid border-fu-line pt-3")}>
      <div className={cn("flex items-center justify-between gap-2", !board && "h-7")}>
        <div className="flex min-w-0 items-center gap-2">
          <TextPill>
            {row.side === "buy" ? "Buy" : "Sell"} · {typeLabel(row)}
          </TextPill>
          <span className="whitespace-nowrap text-fu-15 font-bold text-fu-text">{row.pairLabel}</span>
        </div>
        <span className="whitespace-nowrap text-fu-14 text-fu-text-2">{STATUS_LABEL[row.status]}</span>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Labeled label={board ? "Size" : "Amount"} value={`${fmtAmount(row.size)} ${baseSymbol(row.pairLabel)}`} />
        <Labeled label="Price" value={row.kind === "market" ? `${fmtRate(row.price)} avg` : `${fmtRate(row.price)} ${quoteSymbol(row.pairLabel)}`} />
      </div>
      {board ? (
        <div className="flex items-center justify-between gap-2 text-fu-13 text-fu-text-2">
          <span>
            {fmtStamp(row.time)} · Filled {Math.round(row.filledPercent)}%
          </span>
          <TxLink hash={row.txHash} variant="plain" />
        </div>
      ) : (
        <div className="flex h-11 items-center justify-between text-fu-13 text-fu-text-2">
          <span>{fmtStamp(row.time)}</span>
          <TxLink hash={row.txHash} variant="mobile" />
        </div>
      )}
    </div>
  )
}

function FillCard({ row, board }: { row: FillRow; board?: boolean }) {
  return (
    <div className={cn("flex flex-col", board ? "gap-3" : "gap-2 border-0 border-t border-solid border-fu-line pt-3")}>
      <div className={cn("flex items-center justify-between gap-2", !board && "h-7")}>
        <div className="flex min-w-0 items-center gap-2">
          <TextPill>{row.side === "buy" ? "Buy" : "Sell"}</TextPill>
          <span className="whitespace-nowrap text-fu-15 font-bold text-fu-text">{row.pairLabel}</span>
        </div>
        <span className="whitespace-nowrap text-fu-15 font-semibold text-fu-text">
          {fmtAmount(row.total)} {quoteSymbol(row.pairLabel)}
        </span>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Labeled label={board ? "Size" : "Amount"} value={`${fmtAmount(row.size)} ${baseSymbol(row.pairLabel)}`} />
        <Labeled label="Price" value={fmtRate(row.price)} />
      </div>
      {board ? (
        <div className="flex items-center justify-between gap-2 text-fu-13 text-fu-text-2">
          <span>
            {fmtStamp(row.time)} · Fee {fmtFee(row.fee)}
          </span>
          <TxLink hash={row.txHash} variant="plain" />
        </div>
      ) : (
        <div className="flex h-11 items-center justify-between text-fu-13 text-fu-text-2">
          <span>
            {fmtStamp(row.time)} · Fee {fmtFee(row.fee)}
          </span>
          <TxLink hash={row.txHash} variant="mobile" />
        </div>
      )}
    </div>
  )
}

export type { LimitOrder }
