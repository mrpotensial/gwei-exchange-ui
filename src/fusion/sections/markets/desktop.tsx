"use client"

/**
 * Markets, desktop layout (1024px and wider): header, tabs and toolbar, and the token table on the page.
 * Boards: F-Markets, N-Markets-Loading, -Error, -Filter, -Watchlist, -QuickBuy-States. The table has its own scroll area.
 */
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useRef, useSyncExternalStore, type MouseEvent } from "react"

import { formatAmount, formatCompact, formatPct, MISSING } from "@/fusion/lib/format"
import { cn } from "@/fusion/lib/cn"
import { timeAgo, useNow } from "@/fusion/lib/time"
import type { MarketSort, MarketToken } from "@/fusion/data"
import { LIVE_GREY } from "@/fusion/shell/ConnectionSignal"
import { openSearch } from "@/fusion/state/overlays"
import {
  Button,
  ChangeBadge,
  CopyButton,
  IconArrowDown,
  IconArrowUp,
  IconButton,
  IconClose,
  IconFilter,
  IconRefresh,
  IconSearch,
  IconStar,
  PriceText,
  Skeleton,
  Spark,
  TableScroll,
  Tabs,
  Td,
  THead,
  TokenIcon,
  Tr,
  type TabItem,
} from "@/fusion/ui"

import { COLUMNS, swapsText, tradeHref, type ColumnDef, type ColumnKey } from "./helpers"
import { QuickBuyBar, QuickBuyButton, useQuickBuy } from "./quick-buy"
import { useEndReached } from "./scroll"
import { MarketsStats } from "./stats"
import { ErrorPanel, GroupEmpty, LoadingLine, NoMatch, SkeletonTableRow, StaleBanner, TokenStar, WatchlistEmpty } from "./states"
import type { MarketsUi } from "./types"
import { defaultDirFor } from "./params"

function MarketsRefresh({ view }: { view: MarketsUi["view"] }) {
  const now = useNow()
  const loading = view.state === "loading"
  const updatedAt = (view.state === "rows" || view.state === "empty") && !view.stale ? view.updatedAt : null
  return (
    <div className="flex h-10 flex-none items-center gap-2 whitespace-nowrap text-fu-13 text-fu-text-2">
      {updatedAt !== null && <span>Updated {timeAgo(updatedAt, now)}</span>}
      <IconButton
        aria-label={loading ? "Loading markets" : "Refresh markets"}
        aria-busy={loading || view.refreshing || undefined}
        tone="chip"
        size={40}
        disabled={loading}
        onClick={view.refresh}
        className={loading ? "cursor-progress text-fu-text-2 opacity-100" : undefined}
      >
        <IconRefresh size={18} className={loading || view.refreshing ? "fu-spin" : undefined} />
      </IconButton>
    </div>
  )
}

// ---------------------------------------------------------------------------------------------------------------
// Tabs and toolbar
// ---------------------------------------------------------------------------------------------------------------
function GroupTabs({ ui }: { ui: MarketsUi }) {
  const { params, view } = ui
  const loading = view.state === "loading"
  const allLabel = loading ? (
    <>
      All
      <span aria-hidden="true" className="fu-pulse block h-2.5 w-6 rounded-fu-pill bg-fu-chip" />
    </>
  ) : (
    "All"
  )
  const items: TabItem<string>[] = [
    { value: "all", label: allLabel, count: !loading && view.allCount !== null ? view.allCount : undefined },
    { value: "trending", label: "Trending" },
    { value: "new", label: "New" },
    {
      value: "watchlist",
      label: (
        <span className="-ml-1 flex items-center gap-2">
          <IconStar size={16} filled={params.tab === "watchlist"} />
          Watchlist
        </span>
      ),
    },
  ]
  return (
    <Tabs
      items={items}
      value={params.tab}
      onValueChange={(v) => ui.update({ tab: v as typeof params.tab })}
      aria-label="Token groups"
      size={40}
    />
  )
}

function FilterField({ ui }: { ui: MarketsUi }) {
  return (
    <label className="fu-well flex h-10 w-[140px] flex-none cursor-text xl:w-[200px] items-center gap-2 rounded-fu-pill bg-fu-chip px-4 text-fu-text-2">
      <IconSearch size={18} className="flex-none" />
      <input
        type="text"
        data-no-ring=""
        autoComplete="off"
        spellCheck={false}
        value={ui.qText}
        onChange={(e) => ui.setQText(e.target.value)}
        placeholder="Filter tokens"
        aria-label="Filter tokens"
        className="h-10 min-w-0 flex-1 border-0 bg-transparent p-0 text-fu-14 text-fu-text outline-none placeholder:text-fu-text-2"
      />
      {ui.qText && (
        <button
          type="button"
          aria-label="Clear filter"
          onClick={() => ui.setQText("")}
          className="-mr-2 flex h-6 w-6 flex-none items-center justify-center rounded-fu-round border-0 bg-transparent text-fu-text-2 hover:text-fu-text"
        >
          <IconClose size={14} />
        </button>
      )}
    </label>
  )
}

function SortFilterButton({ ui }: { ui: MarketsUi }) {
  const n = ui.view.changeCount
  return (
    <Button
      variant="secondary"
      size="md"
      aria-haspopup="dialog"
      aria-label={n > 0 ? `Sort and filter, ${n} active` : "Sort and filter"}
      leadingIcon={<IconFilter size={16} />}
      onClick={() => ui.setSortOpen(true)}
      className={n > 0 ? "pr-3" : undefined}
    >
      Sort and filter
      {n > 0 && (
        <span className="flex h-5 min-w-5 items-center justify-center rounded-fu-pill bg-fu-text px-1.5 text-fu-12 font-bold text-fu-ink">{n}</span>
      )}
    </Button>
  )
}

function Toolbar({ ui }: { ui: MarketsUi }) {
  return (
    <div className="flex flex-none items-center justify-between gap-2 pb-3">
      <GroupTabs ui={ui} />
      <div className="flex items-center gap-2">
        <MarketsRefresh view={ui.view} />
        <QuickBuyBar />
        <FilterField ui={ui} />
        <SortFilterButton ui={ui} />
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------------------------------------------
// Table
// ---------------------------------------------------------------------------------------------------------------
interface TableColumns {
  /** Columns that show, in order. */
  defs: ColumnDef[]
  grid: string
  minWidth: number
  spark: boolean
}

const WIDE_QUERY = "(min-width: 1152px)"

/**
 * The Token and Buy cells stay in view when extra columns make the table scroll sideways.
 * The negative margins keep the content where the grid puts it, and the padding gives the sticky cell room for its fill.
 * The cells fill the row height so scrolled content cannot show above or below them.
 * `group/row` on the row gives the cells the hover fill of the row, and `overflow-clip` keeps the row corners round (clip does not break sticky).
 */
const STICKY_LEFT = "sticky left-0 z-[1] -ml-4 -mr-4 self-stretch bg-fu-ground pl-4 pr-4 group-hover/row:bg-fu-panel"
// In the header bar the sticky cells paint the bar colour so the bar stays one piece while scrolling sideways.
const HEAD_STICKY = "bg-[color:var(--fu-table-head)]"
const STICKY_RIGHT = "sticky right-0 z-[1] -ml-4 -mr-4 self-stretch bg-fu-ground pl-4 pr-4 group-hover/row:bg-fu-panel"

function useMinWidth(query: string): boolean {
  return useSyncExternalStore(
    (notify) => {
      const mq = window.matchMedia(query)
      mq.addEventListener("change", notify)
      return () => mq.removeEventListener("change", notify)
    },
    () => window.matchMedia(query).matches,
    () => true
  )
}

/** The columns of the table: the visible set, the 7d column only when it has a source, and the grid template of the boards. */
function useColumns(ui: MarketsUi): TableColumns {
  // Below about 1150px the 7d column drops to keep the sideways scroll short. The Token and Buy cells are sticky, so Buy always shows.
  const wide = useMinWidth(WIDE_QUERY)
  const showSpark = ui.columns.has("spark") && ui.sparkSource && wide
  const defs = COLUMNS.filter((c) => (c.key === "spark" ? showSpark : ui.columns.has(c.key)))
  const nums = defs.filter((c) => c.key !== "spark")
  const extra = Math.max(0, nums.length - 5)
  const grid = [wide ? "minmax(240px,2.2fr)" : "minmax(200px,2.2fr)", ...nums.map(() => "1fr"), ...(showSpark ? ["120px"] : []), "96px"].join(" ")
  // 1152 with the 7d column, 1016 without it, 944 below 1152px (1024px viewport: the scroll area is 992px wide).
  const minWidth = (showSpark ? 1152 : wide ? 1016 : 944) + 80 * extra
  return { defs, grid, minWidth, spark: showSpark }
}

function SortHeader({
  label,
  sort,
  align = "right",
  ui,
  className,
}: {
  label: string
  sort?: MarketSort
  align?: "left" | "right"
  ui: MarketsUi
  className?: string
}) {
  const { params } = ui
  const alignCls = align === "right" ? "justify-end" : "justify-start"
  if (!sort) {
    return (
      <div role="columnheader" className={cn("flex min-w-0 items-center truncate text-fu-13 font-medium text-fu-text-2", alignCls, className)}>
        {label}
      </div>
    )
  }
  const active = params.sort === sort
  const dir = params.dir
  const next = () => {
    if (active) {
      // Same column: the other direction. A column with one direction (Swaps) keeps it.
      if (sort === "swaps") return
      ui.update({ dir: dir === "desc" ? "asc" : "desc" })
    } else {
      ui.update({ sort, dir: defaultDirFor(sort) })
    }
  }
  return (
    <div
      role="columnheader"
      aria-sort={active ? (dir === "asc" ? "ascending" : "descending") : "none"}
      className={cn("flex min-w-0 items-center text-fu-13", alignCls, active ? "font-semibold text-fu-text" : "font-medium text-fu-text-2", className)}
    >
      <button
        type="button"
        onClick={next}
        aria-label={active ? `Sorted by ${label}, ${dir === "desc" ? "highest first" : "lowest first"}` : `Sort by ${label}`}
        className={cn(
          "inline-flex items-center gap-1 whitespace-nowrap border-0 bg-transparent p-0 hover:text-fu-text",
          active ? "font-semibold text-fu-text" : "font-medium text-fu-text-2"
        )}
      >
        {active && (dir === "asc" ? <IconArrowUp size={14} /> : <IconArrowDown size={14} />)}
        {label}
      </button>
    </div>
  )
}

const dash = <span className="text-fu-text-2">{MISSING}</span>

function textCell(value: string | null, formatted: (v: string) => string): React.ReactNode {
  return value === null ? dash : <span>{formatted(value)}</span>
}

function intCell(n: number | null): React.ReactNode {
  return n === null ? dash : <span>{formatAmount(n, { maxDecimals: 0 })}</span>
}

function cellFor(key: ColumnKey, t: MarketToken, spark: number[] | undefined): React.ReactNode {
  switch (key) {
    case "price":
      return <PriceText value={t.price} keepZeros className={cn("font-semibold", LIVE_GREY)} />
    case "chg":
      return <ChangeBadge value={t.change24h} className={LIVE_GREY} />
    case "vol":
      return textCell(t.volume24h, (v) => formatCompact(v))
    case "vchg":
      return t.volumeChange24h === null ? dash : <span>{formatPct(t.volumeChange24h)}</span>
    case "liq":
      return textCell(t.liquidity, (v) => formatCompact(v))
    case "mcap":
      return textCell(t.marketCap, (v) => formatCompact(v))
    case "swaps":
      return t.swaps24h === null ? dash : <span>{swapsText(t.swaps24h)}</span>
    case "makers":
      return intCell(t.makers24h)
    case "age":
      return t.ageDays === null ? dash : <span>{Math.floor(t.ageDays)}d</span>
    case "sec":
      return t.security === null ? dash : <span>{t.security}</span>
    case "spark": {
      // A row with no series leaves the cell blank (a dash would read as a value).
      if (!spark || spark.length < 2) return null
      const trend = t.change24h === null ? "flat" : t.change24h > 0 ? "up" : t.change24h < 0 ? "down" : "flat"
      return <Spark series={spark} trend={trend} width={104} height={32} pad={6} />
    }
    default:
      return null
  }
}

function TokenCell({ token }: { token: MarketToken }) {
  return (
    <div className="flex min-w-0 items-center gap-2">
      <Link href={tradeHref(token)} className="flex min-w-0 items-center gap-3 rounded-fu-sm">
        <TokenIcon src={token.logoUrl} symbol={token.symbol} size={32} monogramTone="strong" />
        <span className="flex min-w-0 flex-col">
          <span className="text-fu-14 font-bold leading-5 text-fu-text">{token.symbol}</span>
          <span className="truncate text-fu-13 leading-4 text-fu-text-2">{token.name}</span>
        </span>
      </Link>
      <CopyButton value={token.address} label={`Copy ${token.symbol} address`} resetMs={2000} />
    </div>
  )
}

function TokenRow({ token, cols, spark }: { token: MarketToken; cols: TableColumns; spark: number[] | undefined }) {
  const router = useRouter()
  const href = tradeHref(token)
  // A select on a control inside the row must not also open Trade.
  const open = (e: MouseEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest("a, button, input")) return
    router.push(href)
  }
  return (
    <Tr height={56} onClick={open} className="group/row overflow-clip">
      <Td className={cn("gap-2", STICKY_LEFT)} interactive>
        <TokenStar token={token} size="desktop" />
        <TokenCell token={token} />
      </Td>
      {cols.defs.map((c) => {
        return (
          <Td key={c.key} align="right" className="justify-end">
            {cellFor(c.key, token, spark)}
          </Td>
        )
      })}
      <Td align="right" interactive className={cn("justify-end", STICKY_RIGHT)}>
        <QuickBuyButton token={token} layout="desktop" />
      </Td>
    </Tr>
  )
}

function Table({ ui, cols }: { ui: MarketsUi; cols: TableColumns }) {
  const { view } = ui
  const qb = useQuickBuy()
  const scrollRef = useRef<HTMLDivElement | null>(null)
  const sentinel = useEndReached(scrollRef, view.hasMore && !view.loadingMore, view.loadMore, view.rows.length)
  const skeletonWidths = cols.defs.filter((c) => c.key !== "spark").map((c) => (c.key === "price" ? 72 : c.key === "chg" ? 56 : c.key === "vol" ? 64 : c.key === "liq" || c.key === "mcap" ? 56 : 48))
  return (
    <TableScroll
      ref={scrollRef}
      cols={cols.grid}
      minWidth={cols.minWidth}
      headerTone="ground"
      aria-label="Tokens"
      rowCount={view.rows.length}
      onScroll={qb.lowFor ? qb.closeLow : undefined}
    >
      <THead>
        <SortHeader label="Token" sort="name" align="left" ui={ui} className={cn(STICKY_LEFT, HEAD_STICKY, "rounded-l-[10px]")} />
        {cols.defs.map((c) => (
          <SortHeader key={c.key} label={c.label} sort={c.sort} ui={ui} />
        ))}
        <div aria-hidden="true" className={cn(STICKY_RIGHT, HEAD_STICKY, "rounded-r-[10px]")} />
      </THead>
      {view.state === "loading"
        ? Array.from({ length: 10 }, (_, i) => <SkeletonTableRow key={i} widths={skeletonWidths} spark={cols.spark} buy />)
        : view.rows.map((t) => <TokenRow key={t.address} token={t} cols={cols} spark={view.sparks[t.address.toLowerCase()]} />)}
      {view.loadingMore && (
        <>
          <SkeletonTableRow widths={skeletonWidths} spark={cols.spark} buy />
          <SkeletonTableRow widths={skeletonWidths} spark={cols.spark} buy />
          <LoadingLine text="Loading more tokens…" />
        </>
      )}
      {view.state === "empty" && <NoRows ui={ui} />}
      <Footer ui={ui} />
      <div ref={sentinel} aria-hidden="true" className="h-px" />
    </TableScroll>
  )
}

/** The list has no row: no match for the text, no match for the filters, or an empty group. */
function NoRows({ ui }: { ui: MarketsUi }) {
  const { view, params } = ui
  if (view.filtering) {
    return <NoMatch layout="desktop" text={`No tokens match “${view.query}”`} actionLabel="Clear filter" onAction={() => ui.setQText("")} />
  }
  if (view.filtersActive) {
    return <NoMatch layout="desktop" text="No tokens match these filters" actionLabel="Clear all" onAction={() => ui.clearSortFilter("push")} />
  }
  if (params.tab === "watchlist") return <WatchlistEmpty layout="desktop" onSearch={() => openSearch()} />
  return <GroupEmpty layout="desktop" tab={params.tab === "trending" || params.tab === "new" ? params.tab : "all"} />
}

// ---------------------------------------------------------------------------------------------------------------
// Footer
// ---------------------------------------------------------------------------------------------------------------
function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`
}

function FooterLink({ onClick, children }: { onClick: () => void; children: string }) {
  return (
    <button type="button" onClick={onClick} className="h-7 rounded-fu-pill border-0 bg-transparent px-3 text-fu-13 font-semibold text-fu-text hover:bg-fu-chip">
      {children}
    </button>
  )
}

/**
 * The status line at the end of the list: loading, "Load more", the filter counts. It sits inside the table scroll area, after
 * the last row, so the rows use the full height. With every token loaded and no filter, the list ends on its last row.
 */
function Footer({ ui }: { ui: MarketsUi }) {
  const { view, params } = ui
  const loaded = view.rows.length
  const total = view.total ?? loaded
  let text: string | null = null
  let action: React.ReactNode = null

  if (view.state === "loading") {
    return (
      <div aria-live="polite" className="flex h-10 flex-none items-center justify-center">
        <LoadingLine text="Loading tokens…" height={40} />
      </div>
    )
  }
  if (view.filtering) {
    if (view.searching) {
      return (
        <div aria-live="polite" className="flex h-10 flex-none items-center justify-center">
          <LoadingLine text="Searching all tokens…" height={40} />
        </div>
      )
    }
    if (loaded > 0) {
      text = `${plural(loaded, "token matches", "tokens match")} “${view.query}”`
      action = <FooterLink onClick={() => ui.setQText("")}>Clear filter</FooterLink>
    }
  } else if (view.state === "rows" || view.state === "empty") {
    if (params.tab === "watchlist") {
      if (loaded > 0) text = `${plural(loaded, "token", "tokens")} in your watchlist`
    } else if (view.filtersActive) {
      if (view.hasMore) {
        text = `Showing ${loaded} of ${total} matches`
        action = <FooterLink onClick={view.loadMore}>Load more</FooterLink>
      } else {
        text = `${plural(loaded, "token matches", "tokens match")} your filters`
        action = <FooterLink onClick={() => ui.clearSortFilter("push")}>Clear all</FooterLink>
      }
    } else if (view.hasMore) {
      text = `Showing ${loaded} of ${total} tokens`
      action = <FooterLink onClick={view.loadMore}>Load more</FooterLink>
    }
  }
  if (!text && !action) return null
  return (
    <div aria-live="polite" className="flex h-10 flex-none items-center justify-center gap-3 text-fu-13 text-fu-text-2">
      {text && <span>{text}</span>}
      {action}
    </div>
  )
}

// ---------------------------------------------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------------------------------------------
function Body({ ui }: { ui: MarketsUi }) {
  const { view } = ui
  const cols = useColumns(ui)
  const now = useNow(1000)
  if (view.state === "error") {
    return <ErrorPanel layout="desktop" retrying={view.refreshing} onRetry={view.refresh} primary={ui.tryAgainPrimary} />
  }
  const empty = view.state === "empty" && !view.filtersActive && !view.filtering && ui.params.tab === "watchlist"
  const bareEmpty = empty || (view.state === "empty" && !view.filtering && !view.filtersActive && (ui.params.tab === "trending" || ui.params.tab === "new"))
  return (
    <>
      {view.stale && <StaleBanner layout="desktop" ageText={view.updatedAt ? timeAgo(view.updatedAt, now) : "a while ago"} retrying={view.refreshing} onRetry={view.refresh} />}
      {bareEmpty ? <NoRows ui={ui} /> : <Table ui={ui} cols={cols} />}
    </>
  )
}

export function DesktopMarkets({ ui }: { ui: MarketsUi }) {
  return (
    <>
      <MarketsStats desktop />
      <div className="flex min-h-0 flex-1 flex-col rounded-fu-panel p-2">
        <Toolbar ui={ui} />
        <Body ui={ui} />
      </div>
    </>
  )
}
