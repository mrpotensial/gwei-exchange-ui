"use client"

/**
 * Markets, mobile layout (below 1024px): header, group chips, toolbar (filter, sort and filter, quick buy bar) and the token list.
 * Boards: F-Markets-Mobile, N-Global-LoggedOut-Markets-Mobile, N-Markets-Loading-Mobile, -Error-Mobile, -Filter-Mobile, -Watchlist-Mobile.
 * No page scroll: the list scrolls inside its area and keeps `TABBAR_SPACE` at the bottom.
 */
import Link from "next/link"
import { useRef } from "react"

import type { MarketToken } from "@/fusion/data"
import { formatCompact, formatPct, MISSING } from "@/fusion/lib/format"
import { cn } from "@/fusion/lib/cn"
import { timeAgo, useNow } from "@/fusion/lib/time"
import { LIVE_GREY } from "@/fusion/shell/ConnectionSignal"
import { MobileTopBar } from "@/fusion/shell/MobileHeader"
import { TABBAR_SPACE } from "@/fusion/shell/routes"
import { openSearch } from "@/fusion/state/overlays"
import { directionOf, IconClose, IconFilter, IconSearch, PriceText, TokenIcon } from "@/fusion/ui"

import { mobileSubKind, swapsText, tradeHref } from "./helpers"
import { LowBalanceStatus, QuickBuyBarMobile, QuickBuyButton } from "./quick-buy"
import { useEndReached } from "./scroll"
import { MarketsStats } from "./stats"
import { RowActionsSheet, useRowActions, WatchedStar } from "./row-actions"
import { ErrorPanel, GroupEmpty, LoadingLine, MobileSkeletonRow, NoMatch, StaleBanner, WatchlistEmpty } from "./states"
import type { MarketsUi } from "./types"

function Chips({ ui }: { ui: MarketsUi }) {
  const { params, view } = ui
  const loading = view.state === "loading"
  const tabs: Array<{ value: "all" | "trending" | "new" | "watchlist"; label: string }> = [
    { value: "all", label: "All" },
    { value: "trending", label: "Trending" },
    { value: "new", label: "New" },
    { value: "watchlist", label: "Watchlist" },
  ]
  return (
    <div role="tablist" aria-label="Token groups" className="fu-no-scrollbar fu-row-mask mt-4 flex h-11 flex-none gap-2 overflow-x-auto overflow-y-hidden">
      {tabs.map((t) => {
        const selected = params.tab === t.value
        return (
          <button
            key={t.value}
            type="button"
            role="tab"
            aria-selected={selected}
            onClick={() => ui.update({ tab: t.value })}
            className={cn(
              "flex h-11 flex-none items-center gap-2 whitespace-nowrap rounded-fu-pill border-0 px-3 text-fu-14 font-semibold",
              selected ? "bg-fu-hover text-fu-text" : "bg-fu-chip text-fu-text-2 hover:text-fu-text"
            )}
          >
            {t.label}
            {t.value === "all" && loading && <span aria-hidden="true" className="fu-pulse block h-2.5 w-6 rounded-fu-pill bg-fu-chip" />}
            {t.value === "all" && !loading && view.allCount !== null && <span>{view.allCount}</span>}
          </button>
        )
      })}
    </div>
  )
}

function Toolbar({ ui }: { ui: MarketsUi }) {
  const n = ui.view.changeCount
  const circle = "relative flex h-11 w-11 flex-none items-center justify-center rounded-fu-round border-0 bg-fu-chip text-fu-text hover:bg-fu-hover"

  if (ui.filterOpen) {
    return (
      <div className="mt-3 flex h-11 flex-none items-center gap-2">
        <label className="fu-well flex h-11 min-w-0 flex-1 items-center gap-2 rounded-fu-pill bg-fu-chip pl-3.5 pr-1 text-fu-text-2">
          <IconSearch size={18} className="flex-none" />
          <input
            type="search"
            data-no-ring=""
            autoFocus
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            value={ui.qText}
            onChange={(e) => ui.setQText(e.target.value)}
            placeholder="Filter tokens"
            aria-label="Filter tokens"
            className="h-10 min-w-0 flex-1 border-0 bg-transparent p-0 text-fu-16 text-fu-text outline-none placeholder:text-fu-text-2 [&::-webkit-search-cancel-button]:hidden"
          />
          {ui.qText && (
            <button type="button" aria-label="Clear filter" onClick={() => ui.setQText("")} className="flex h-9 w-9 flex-none items-center justify-center rounded-fu-round border-0 bg-transparent text-fu-text-2">
              <IconClose size={18} />
            </button>
          )}
        </label>
        <button
          type="button"
          onClick={() => {
            ui.setQText("")
            ui.setFilterOpen(false)
          }}
          className="h-11 flex-none rounded-fu-pill border-0 bg-transparent px-3 text-fu-16 font-semibold text-fu-text"
        >
          Cancel
        </button>
      </div>
    )
  }

  return (
    <div className="mt-3 flex h-11 flex-none items-center justify-between gap-2">
      <div className="flex items-center gap-2">
        <button type="button" aria-label="Filter tokens in this list" onClick={() => ui.setFilterOpen(true)} className={circle}>
          <IconSearch size={20} />
        </button>
        <button
          type="button"
          aria-haspopup="dialog"
          aria-label={n > 0 ? `Sort and filter, ${n} active` : "Sort and filter"}
          onClick={() => ui.setSortOpen(true)}
          className={circle}
        >
          <IconFilter size={20} />
          {n > 0 && (
            <span className="absolute right-0 top-0 inline-flex h-4 min-w-4 items-center justify-center rounded-fu-pill bg-fu-text px-1 text-fu-13 font-bold leading-4 text-fu-ink">{n}</span>
          )}
        </button>
      </div>
      <QuickBuyBarMobile />
    </div>
  )
}

function ChangePill({ value }: { value: number | null }) {
  if (value === null) return <span className="h-5 text-fu-13 leading-5 text-fu-text-2">{MISSING}</span>
  const dir = directionOf(value)
  const arrow = dir === "up" ? "M12 19V5M6 11l6-6 6 6" : dir === "down" ? "M12 5v14M6 13l6 6 6-6" : null
  return (
    <span
      className={cn(
        "flex h-5 items-center gap-0.5 rounded-fu-pill px-2 text-fu-13 font-semibold leading-5",
        LIVE_GREY,
        dir === "up" && "bg-fu-up-fill text-fu-up",
        dir === "down" && "bg-fu-down-fill text-fu-down",
        (dir === "flat" || dir === "none") && "bg-fu-chip text-fu-text-2"
      )}
    >
      {arrow && (
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d={arrow} />
        </svg>
      )}
      {formatPct(value)}
    </span>
  )
}

/** The grey line under the symbol follows the sort: "Liq", "MC", "Swaps" or "Vol". */
function subLine(token: MarketToken, kind: ReturnType<typeof mobileSubKind>): string {
  switch (kind) {
    case "liq":
      return `Liq ${formatCompact(token.liquidity)}`
    case "mcap":
      return `MC ${formatCompact(token.marketCap)}`
    case "swaps":
      return `Swaps ${swapsText(token.swaps24h)}`
    default:
      return `Vol ${formatCompact(token.volume24h)}`
  }
}

function Row({ token, kind }: { token: MarketToken; kind: ReturnType<typeof mobileSubKind> }) {
  const actions = useRowActions()
  return (
    <div
      {...actions.handlers}
      className="-mx-2 flex h-16 flex-none select-none items-center gap-3 rounded-fu-block px-2 hover:bg-fu-panel [-webkit-touch-callout:none]"
    >
      <Link href={tradeHref(token)} onClick={actions.consumeClick} draggable={false} className="flex h-16 min-w-0 flex-1 select-none items-center gap-3 [-webkit-touch-callout:none] [-webkit-user-select:none]">
        <TokenIcon src={token.logoUrl} symbol={token.symbol} size={40} />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="flex min-w-0 items-center gap-[5px] text-fu-16 font-semibold leading-5 text-fu-text">
            <span className="truncate">{token.symbol}</span>
            <WatchedStar token={token} />
          </span>
          <span className="truncate text-fu-13 leading-4 text-fu-text-2">{subLine(token, kind)}</span>
        </span>
        <span className="flex flex-none flex-col items-end gap-0.5">
          <PriceText value={token.price} className={cn("text-fu-16 font-semibold leading-5 text-fu-text", LIVE_GREY)} />
          <ChangePill value={token.change24h} />
        </span>
      </Link>
      <QuickBuyButton token={token} layout="mobile" />
      {actions.open && <RowActionsSheet token={token} open={actions.open} onOpenChange={actions.setOpen} />}
    </div>
  )
}

function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`
}

function StatusLine({ children }: { children: string }) {
  return (
    <div role="status" className="flex h-12 flex-none items-center justify-center text-fu-13 text-fu-text-2">
      {children}
    </div>
  )
}

function List({ ui }: { ui: MarketsUi }) {
  const { view, params } = ui
  const scrollRef = useRef<HTMLDivElement | null>(null)
  const sentinel = useEndReached(scrollRef, view.hasMore && !view.loadingMore, view.loadMore, view.rows.length)
  const kind = mobileSubKind(params.sort)
  const loaded = view.rows.length
  const total = view.total ?? loaded
  const q = view.query

  let body: React.ReactNode
  if (view.state === "loading") {
    body = Array.from({ length: 10 }, (_, i) => <MobileSkeletonRow key={i} />)
  } else if (view.filtering && view.searching) {
    // The server search runs: no rows until it answers.
    body = <LoadingLine text="Searching all tokens…" />
  } else if (view.state === "empty") {
    if (view.filtering) body = <NoMatch layout="mobile" text={`No tokens match “${q}”`} actionLabel="Clear filter" onAction={() => ui.setQText("")} />
    else if (view.filtersActive) body = <NoMatch layout="mobile" text="No tokens match these filters" actionLabel="Clear all" onAction={() => ui.clearSortFilter("push")} />
    else if (params.tab === "watchlist") body = <WatchlistEmpty layout="mobile" onSearch={() => openSearch()} />
    else body = <GroupEmpty layout="mobile" tab={params.tab === "trending" || params.tab === "new" ? params.tab : "all"} />
  } else {
    let foot: React.ReactNode = null
    if (view.filtering) foot = <StatusLine>{`${plural(loaded, "token matches", "tokens match")} “${q}”`}</StatusLine>
    else if (view.loadingMore) foot = <LoadingLine text="Loading more tokens…" />
    else if (params.tab === "watchlist") foot = <StatusLine>{`${plural(loaded, "token", "tokens")} in your watchlist`}</StatusLine>
    else if (!view.hasMore && view.filtersActive) foot = <StatusLine>{`${plural(loaded, "token matches", "tokens match")} your filters`}</StatusLine>
    else if (!view.hasMore) foot = <StatusLine>{`All ${total} tokens loaded`}</StatusLine>
    body = (
      <>
        {view.rows.map((t) => (
          <Row key={t.address} token={t} kind={kind} />
        ))}
        {view.loadingMore && <MobileSkeletonRow />}
        {foot}
      </>
    )
  }

  return (
    <div
      ref={scrollRef}
      className="fu-no-scrollbar -mx-2 mt-2 flex min-h-0 flex-1 flex-col overflow-y-auto overflow-x-hidden overscroll-contain px-2"
      style={{ paddingBottom: TABBAR_SPACE }}
    >
      {view.state === "error" ? <ErrorPanel layout="mobile" retrying={view.refreshing} onRetry={view.refresh} primary={ui.tryAgainPrimary} /> : body}
      <div ref={sentinel} aria-hidden="true" className="h-px flex-none" />
    </div>
  )
}

export function MobileMarkets({ ui }: { ui: MarketsUi }) {
  const { view } = ui
  const now = useNow(1000)
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <MobileTopBar />
      <MarketsStats />
      <Chips ui={ui} />
      <Toolbar ui={ui} />
      <LowBalanceStatus />
      {view.stale && (
        <StaleBanner layout="mobile" ageText={view.updatedAt ? timeAgo(view.updatedAt, now) : "a while ago"} retrying={view.refreshing} onRetry={view.refresh} />
      )}
      <List ui={ui} />
    </div>
  )
}
