"use client"

/**
 * Search overlay (cross-unit export `SearchOverlay`). Open it with `openSearch({ query })` from `@/fusion/state/overlays`: the top bar field,
 * the "/" key and the mobile header chip do. Desktop is a dialog under the top bar, mobile is a sheet. Boards: G-Search, N-Markets-Search-Mobile.
 *
 * Spot tab: "Top by 24h volume" (the ticker), or the result of a search (1 character filters the loaded rows, 2 or more search the server).
 * Lend tab: the lend markets. The Watchlist chip shows the saved items only. A star adds or removes an item; starred items go first.
 * A row shows the short contract address beside the symbol, because two tokens can use the same symbol.
 */
import * as DialogPrimitive from "@radix-ui/react-dialog"
import * as VisuallyHidden from "@radix-ui/react-visually-hidden"
import { useRouter } from "next/navigation"
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react"

import {
  useLendMarkets,
  useMarketTokens,
  useTicker,
  useToggleWatch,
  useTokenSearch,
  useWatchedAddresses,
  useWatchlist,
  type LendMarket,
  type MarketToken,
} from "@/fusion/data"
import { cn } from "@/fusion/lib/cn"
import { MARKETS_PAGE_SIZE } from "@/fusion/lib/constants"
import { formatPct, MISSING, shortAddress } from "@/fusion/lib/format"
import { useIsDesktop } from "@/fusion/lib/useIsDesktop"
import { overlays, type SearchOverlayProps } from "@/fusion/state/overlays"
import { LIVE_GREY } from "@/fusion/shell/ConnectionSignal"
import { directionOf, IconArrowDown, IconArrowUp, IconClose, IconSearch, IconStar, layerClass, PriceText, Sheet, Spinner, TokenIcon } from "@/fusion/ui"

import { tradeHref } from "./helpers"
import { Star, starLabel } from "./states"
import { useDebounced } from "./use-markets"

// ---------------------------------------------------------------------------------------------------------------
// Data
// ---------------------------------------------------------------------------------------------------------------
type SearchTab = "spot" | "lend"

interface SpotRow {
  kind: "spot"
  key: string
  token: MarketToken
}
interface LendRow {
  kind: "lend"
  key: string
  market: LendMarket
}
type Row = SpotRow | LendRow

interface SearchModel {
  query: string
  setQuery: (value: string) => void
  tab: SearchTab
  setTab: (tab: SearchTab) => void
  favOnly: boolean
  toggleFavOnly: () => void
  rows: Row[]
  searching: boolean
  /** "Top by 24h volume", "Results", "Watchlist" or "Test lending markets". */
  label: string
  /** "13 tokens" or "6 markets". */
  count: string
  emptyText: string
  isFav: (row: Row) => boolean
  toggleStar: (row: Row) => void
  open: (row: Row) => void
}

const includes = (hay: string, needle: string) => hay.toLowerCase().includes(needle)

function useSearchModel(initialQuery: string, onClose: () => void): SearchModel {
  const router = useRouter()
  const [query, setQuery] = useState(initialQuery)
  const [tab, setTab] = useState<SearchTab>("spot")
  const [favOnly, setFavOnly] = useState(false)
  const settled = useDebounced(query, 300)
  const q = settled.trim().toLowerCase()
  const typing = query.trim().toLowerCase() !== q

  const ticker = useTicker().data
  const search = useTokenSearch(q)
  const watchlist = useWatchlist().data
  const watchedSpot = useWatchedAddresses("spot")
  const lend = useLendMarkets().data
  const toggle = useToggleWatch()
  const favTokens = useMarketTokens(
    { tab: "watchlist", addresses: watchedSpot ?? [], sort: "vol", dir: "desc", limit: 100 },
    { enabled: favOnly && tab === "spot" && watchedSpot !== undefined }
  )

  const watchedIds = useMemo(() => new Set((watchlist ?? []).map((i) => i.id)), [watchlist])
  const starred = (kind: "spot" | "lend", address: string) => watchedIds.has(`${kind}:${address.toLowerCase()}`)

  const searchingServer = tab === "spot" && !favOnly && (query.trim().length >= 2) && (typing || search.isPending || search.isPlaceholderData)
  const rows = useMemo<Row[]>(() => {
    let list: Row[]
    if (tab === "spot") {
      let source: MarketToken[]
      if (favOnly) source = (favTokens.data?.items ?? []).filter((t) => !q || includes(t.symbol, q) || includes(t.name, q))
      else if (q) source = search.data ?? []
      else source = (ticker ?? []).slice(0, MARKETS_PAGE_SIZE)
      list = source.map((token) => ({ kind: "spot", key: `spot:${token.address}`, token }))
    } else {
      let source = lend?.markets ?? []
      if (q) source = source.filter((m) => includes(m.symbol, q) || includes(m.name, q))
      if (favOnly) source = source.filter((m) => watchedIds.has(`lend:${m.address.toLowerCase()}`))
      list = source.map((market) => ({ kind: "lend", key: `lend:${market.address}`, market }))
    }
    // Starred items go first, the rest keep their order.
    return list
      .map((row, i) => ({ row, i, fav: row.kind === "spot" ? starred("spot", row.token.address) : starred("lend", row.market.address) }))
      .sort((a, b) => Number(b.fav) - Number(a.fav) || a.i - b.i)
      .map((x) => x.row)
    // `starred` reads `watchedIds`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, favOnly, q, favTokens.data, search.data, ticker, lend, watchedIds])

  const n = rows.length
  const label = favOnly ? "Watchlist" : q ? "Results" : tab === "spot" ? "Top by 24h volume" : "Test lending markets"
  const count = tab === "spot" ? `${n} ${n === 1 ? "token" : "tokens"}` : `${n} ${n === 1 ? "market" : "markets"}`
  const emptyText = favOnly && !q ? "Your watchlist is empty. Star a token to pin it here." : `No results for “${query.trim()}”`

  return {
    query,
    setQuery,
    tab,
    setTab,
    favOnly,
    toggleFavOnly: () => setFavOnly((v) => !v),
    rows,
    searching: searchingServer,
    label,
    count,
    emptyText,
    isFav: (row) => (row.kind === "spot" ? starred("spot", row.token.address) : starred("lend", row.market.address)),
    toggleStar: (row) =>
      toggle.mutate(row.kind === "spot" ? { kind: "spot", address: row.token.address } : { kind: "lend", address: row.market.address }),
    open: (row) => {
      onClose()
      router.push(row.kind === "spot" ? tradeHref(row.token) : `/lend/${row.market.symbol}`)
    },
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Pieces
// ---------------------------------------------------------------------------------------------------------------
const FLAT = "M6 12h12"
const UP = "M12 19V5M6 11l6-6 6 6"
const DOWN = "M12 5v14M6 13l6 6 6-6"

/** The 24h change under the price: arrow and text in the direction colour. A missing value is a grey dash. */
function ChangeLine({ value, className }: { value: number | null; className?: string }) {
  const dir = directionOf(value)
  const path = dir === "up" ? UP : dir === "down" ? DOWN : dir === "flat" ? FLAT : null
  return (
    <span
      className={cn(
        "flex items-center gap-1 text-fu-13 font-semibold leading-4",
        LIVE_GREY,
        dir === "up" && "text-fu-up",
        dir === "down" && "text-fu-down",
        (dir === "flat" || dir === "none") && "text-fu-text-2",
        className
      )}
    >
      {path && (
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d={path} />
        </svg>
      )}
      {value === null ? MISSING : formatPct(value)}
    </span>
  )
}

function MobileChange({ value }: { value: number | null }) {
  if (value === null) return <span className="h-5 text-fu-13 leading-5 text-fu-text-2">{MISSING}</span>
  const dir = directionOf(value)
  const path = dir === "up" ? UP : dir === "down" ? DOWN : FLAT
  return (
    <span
      className={cn(
        "flex h-5 items-center gap-0.5 rounded-fu-pill px-2 text-fu-13 font-semibold leading-5",
        LIVE_GREY,
        dir === "up" && "bg-fu-up-fill text-fu-up",
        dir === "down" && "bg-fu-down-fill text-fu-down",
        dir === "flat" && "bg-fu-chip text-fu-text-2"
      )}
    >
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d={path} />
      </svg>
      {formatPct(value)}
    </span>
  )
}

function lendApy(m: LendMarket): string {
  return formatPct(m.supplyApy, { sign: false })
}
function lendLtv(m: LendMarket): string {
  return `LTV ${formatPct(m.ltv, { sign: false })}`
}

function DesktopRow({ row, selected, model, onHover }: { row: Row; selected: boolean; model: SearchModel; onHover: () => void }) {
  const on = model.isFav(row)
  const symbol = row.kind === "spot" ? row.token.symbol : row.market.symbol
  const address = row.kind === "spot" ? row.token.address : row.market.address
  return (
    <div
      role="option"
      aria-selected={selected}
      onMouseMove={onHover}
      className={cn("flex h-[52px] flex-none items-center gap-3 rounded-fu-row pl-3 pr-2 hover:bg-fu-chip", selected && "bg-fu-chip")}
    >
      <button type="button" onClick={() => model.open(row)} className="flex h-[52px] min-w-0 flex-1 items-center gap-3 border-0 bg-transparent p-0 text-left text-fu-text">
        <TokenIcon
          src={row.kind === "spot" ? row.token.logoUrl : row.market.logoUrl}
          symbol={row.kind === "spot" ? row.token.symbol : row.market.symbol.replace(/^t/, "")}
          size={32}
          monogramTone="strong"
        />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="flex items-baseline gap-2 leading-5">
            <span className="text-fu-14 font-bold">{symbol}</span>
            <span className="font-fu-mono text-fu-12 text-fu-text-2">{shortAddress(address)}</span>
          </span>
          <span className="truncate text-fu-13 leading-4 text-fu-text-2">
            {row.kind === "spot" ? row.token.name : `${row.market.name} · ${lendLtv(row.market)}`}
          </span>
        </span>
        <span className="flex flex-none flex-col items-end">
          {row.kind === "spot" ? (
            <>
              <PriceText value={row.token.price} keepZeros className={cn("text-fu-14 font-semibold leading-5", LIVE_GREY)} />
              <ChangeLine value={row.token.change24h} />
            </>
          ) : (
            <>
              <span className="text-fu-14 font-semibold leading-5">{lendApy(row.market)}</span>
              <span className="text-fu-13 leading-4 text-fu-text-2">Supply APY</span>
            </>
          )}
        </span>
      </button>
      <Star on={on} label={starLabel(symbol, on)} onClick={() => model.toggleStar(row)} size="desktop" />
    </div>
  )
}

function MobileRow({ row, model }: { row: Row; model: SearchModel }) {
  const on = model.isFav(row)
  const symbol = row.kind === "spot" ? row.token.symbol : row.market.symbol
  const address = row.kind === "spot" ? row.token.address : row.market.address
  return (
    <div role="option" aria-selected="false" className="flex h-16 flex-none items-center gap-1 rounded-fu-block pl-2 hover:bg-fu-chip">
      <button type="button" onClick={() => model.open(row)} className="flex h-16 min-w-0 flex-1 items-center gap-3 border-0 bg-transparent p-0 text-left text-fu-text">
        <TokenIcon
          src={row.kind === "spot" ? row.token.logoUrl : row.market.logoUrl}
          symbol={row.kind === "spot" ? row.token.symbol : row.market.symbol.replace(/^t/, "")}
          size={40}
        />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="flex min-w-0 items-baseline gap-2 leading-5">
            <span className="truncate text-fu-16 font-semibold">{symbol}</span>
            <span className="flex-none font-fu-mono text-fu-12 text-fu-text-2">{shortAddress(address)}</span>
          </span>
          <span className="truncate text-fu-13 leading-4 text-fu-text-2">{row.kind === "spot" ? row.token.name : row.market.name}</span>
        </span>
        <span className="flex flex-none flex-col items-end gap-0.5">
          {row.kind === "spot" ? (
            <>
              <PriceText value={row.token.price} className={cn("text-fu-16 font-semibold leading-5", LIVE_GREY)} />
              <MobileChange value={row.token.change24h} />
            </>
          ) : (
            <>
              <span className="text-fu-16 font-semibold leading-5">{lendApy(row.market)}</span>
              <span className="text-fu-13 leading-5 text-fu-text-2">{lendLtv(row.market)}</span>
            </>
          )}
        </span>
      </button>
      <Star on={on} label={starLabel(symbol, on)} onClick={() => model.toggleStar(row)} size="mobile" />
    </div>
  )
}

function SkeletonRows({ layout }: { layout: "desktop" | "mobile" }) {
  const desktop = layout === "desktop"
  return (
    <>
      {[0, 1, 2].map((i) => (
        <div key={i} aria-hidden="true" className={cn("fu-pulse flex flex-none items-center gap-3", desktop ? "h-[52px] pl-3 pr-2" : "h-16 px-2")}>
          <span className={cn("flex-none rounded-fu-round bg-fu-chip", desktop ? "h-8 w-8" : "h-10 w-10")} />
          <span className="flex flex-1 flex-col gap-1.5">
            <span className="h-3 w-16 rounded-fu-pill bg-fu-chip" />
            <span className="h-2.5 w-[104px] rounded-fu-pill bg-fu-chip" />
          </span>
          <span className="flex flex-col items-end gap-1.5">
            <span className="h-3 w-16 rounded-fu-pill bg-fu-chip" />
            <span className="h-2.5 w-12 rounded-fu-pill bg-fu-chip" />
          </span>
          <span className={cn("flex-none", desktop ? "w-8" : "w-11")} />
        </div>
      ))}
    </>
  )
}

function WatchlistChip({ model, size }: { model: SearchModel; size: "desktop" | "mobile" }) {
  return (
    <button
      type="button"
      onClick={model.toggleFavOnly}
      aria-pressed={model.favOnly}
      aria-label={size === "mobile" ? "Show watchlist only" : undefined}
      className={cn(
        "flex flex-none items-center gap-2 rounded-fu-pill border-0 font-semibold text-fu-text",
        size === "desktop" ? "h-10 pl-3 pr-4 text-fu-14" : "h-11 pl-3 pr-4 text-fu-15",
        model.favOnly ? "bg-fu-hover" : "bg-fu-chip hover:bg-fu-hover"
      )}
    >
      <IconStar size={size === "desktop" ? 16 : 18} filled={model.favOnly} />
      Watchlist
    </button>
  )
}

function Empty({ text, height }: { text: string; height: number }) {
  return (
    <div role="status" className="flex flex-none items-center justify-center text-fu-14 text-fu-text-2" style={{ height }}>
      {text}
    </div>
  )
}

// ---------------------------------------------------------------------------------------------------------------
// Desktop dialog
// ---------------------------------------------------------------------------------------------------------------
function Key({ children }: { children: React.ReactNode }) {
  return (
    <span className="flex h-6 min-w-6 items-center justify-center rounded-fu-sm bg-fu-chip px-1.5 text-fu-12 font-semibold text-fu-text">{children}</span>
  )
}

function DesktopSearch({ model, onClose }: { model: SearchModel; onClose: () => void }) {
  const [selected, setSelected] = useState(0)
  const listRef = useRef<HTMLDivElement | null>(null)
  const { rows } = model
  const rowCount = rows.length
  const showSkeleton = model.searching

  // A new list starts at the first row.
  useEffect(() => setSelected(0), [model.tab, model.favOnly, model.query, rowCount])
  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`[data-index="${selected}"]`)?.scrollIntoView({ block: "nearest" })
  }, [selected])

  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault()
      setSelected((s) => (rowCount === 0 ? 0 : Math.min(rowCount - 1, s + 1)))
    } else if (e.key === "ArrowUp") {
      e.preventDefault()
      setSelected((s) => Math.max(0, s - 1))
    } else if (e.key === "Enter") {
      const row = rows[selected]
      if (row && !showSkeleton) {
        e.preventDefault()
        model.open(row)
      }
    }
  }

  const empty = !showSkeleton && rowCount === 0
  return (
    <DialogPrimitive.Root open onOpenChange={(open) => !open && onClose()}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className={cn(layerClass, "fu-overlay fixed inset-0 z-fu-top bg-fu-scrim-dialog")} />
        <DialogPrimitive.Content
          aria-describedby={undefined}
          onKeyDown={onKeyDown}
          className={cn(layerClass, "fu-dialog fixed inset-x-0 top-3 z-fu-top-2 mx-auto flex w-[520px] max-w-[calc(100vw-16px)] flex-col items-center gap-1 rounded-fu-panel bg-fu-panel pt-2 text-fu-text shadow-fu-dialog outline-none")}
        >
          <VisuallyHidden.Root>
            <DialogPrimitive.Title>Search tokens and pairs</DialogPrimitive.Title>
          </VisuallyHidden.Root>
          <label className="flex h-10 w-[420px] max-w-full flex-none items-center gap-2 rounded-fu-pill bg-fu-chip pl-4 pr-2 text-fu-text-2">
            <IconSearch size={18} className="flex-none" />
            <input
              type="text"
              data-no-ring=""
              autoFocus
              autoComplete="off"
              spellCheck={false}
              value={model.query}
              onChange={(e) => model.setQuery(e.target.value)}
              placeholder="Search tokens and pairs"
              aria-label="Search tokens and pairs"
              className="h-10 min-w-0 flex-1 border-0 bg-transparent p-0 text-fu-14 text-fu-text outline-none placeholder:text-fu-text-2"
            />
            <span aria-hidden="true" className="flex h-6 items-center rounded-fu-pill bg-fu-hover px-2 text-fu-12 font-semibold text-fu-text-2">
              esc
            </span>
          </label>
          <div className="flex w-full flex-col gap-1 p-2">
            <div className="flex items-center justify-between gap-2">
              <div role="tablist" aria-label="Search type" className="flex gap-1">
                {(["spot", "lend"] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    role="tab"
                    aria-selected={model.tab === t}
                    onClick={() => model.setTab(t)}
                    className={cn(
                      "h-10 rounded-fu-pill border-0 px-5 text-fu-14 font-semibold",
                      model.tab === t ? "bg-fu-hover text-fu-text" : "bg-fu-chip text-fu-text-2 hover:text-fu-text"
                    )}
                  >
                    {t === "spot" ? "Spot" : "Lend"}
                  </button>
                ))}
              </div>
              <WatchlistChip model={model} size="desktop" />
            </div>
            <div role="status" aria-live="polite" className="flex h-8 items-center justify-between px-3 text-fu-13 text-fu-text-2">
              {showSkeleton ? (
                <span className="flex items-center gap-2">
                  <Spinner size={14} />
                  Searching all tokens
                </span>
              ) : (
                <>
                  <span>{model.label}</span>
                  <span>{model.count}</span>
                </>
              )}
            </div>
            <div ref={listRef} role="listbox" aria-label="Results" className="flex max-h-[364px] flex-col overflow-auto">
              {showSkeleton && <SkeletonRows layout="desktop" />}
              {!showSkeleton &&
                rows.map((row, i) => (
                  <div key={row.key} data-index={i}>
                    <DesktopRow row={row} selected={i === selected} model={model} onHover={() => setSelected(i)} />
                  </div>
                ))}
              {empty && <Empty text={model.emptyText} height={104} />}
            </div>
            <div className="mt-1 flex h-10 items-center gap-4 px-3 text-fu-13 text-fu-text-2">
              <span className="flex items-center gap-2">
                <span className="flex gap-1">
                  <Key>
                    <IconArrowUp size={12} strokeWidth={2.25} />
                  </Key>
                  <Key>
                    <IconArrowDown size={12} strokeWidth={2.25} />
                  </Key>
                </span>
                Navigate
              </span>
              <span className="flex items-center gap-2">
                <Key>
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M20 5v6a3 3 0 0 1-3 3H5M9 10l-4 4 4 4" />
                  </svg>
                </Key>
                Open
              </span>
              <span className="flex items-center gap-2">
                <Key>esc</Key>
                Close
              </span>
            </div>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}

// ---------------------------------------------------------------------------------------------------------------
// Mobile sheet
// ---------------------------------------------------------------------------------------------------------------
function MobileSearch({ model, onClose }: { model: SearchModel; onClose: () => void }) {
  const { rows } = model
  const showSkeleton = model.searching
  const empty = !showSkeleton && rows.length === 0
  return (
    <Sheet open onOpenChange={(open) => !open && onClose()} title="Search" tall className="h-[calc(100dvh-60px)] max-h-none">
      <div className="flex flex-none flex-col gap-2 px-0">
        <label className="fu-well flex h-12 items-center gap-2 rounded-fu-pill bg-fu-chip pl-4 pr-1 text-fu-text-2">
          <IconSearch size={20} className="flex-none" />
          <input
            type="search"
            data-no-ring=""
            autoFocus
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            value={model.query}
            onChange={(e) => model.setQuery(e.target.value)}
            placeholder="Search tokens and pairs"
            aria-label="Search tokens and pairs"
            className="h-11 min-w-0 flex-1 border-0 bg-transparent p-0 text-fu-16 text-fu-text outline-none placeholder:text-fu-text-2 [&::-webkit-search-cancel-button]:hidden"
          />
          {model.query && (
            <button type="button" aria-label="Clear search" onClick={() => model.setQuery("")} className="flex h-10 w-10 flex-none items-center justify-center rounded-fu-round border-0 bg-transparent text-fu-text-2">
              <IconClose size={18} />
            </button>
          )}
        </label>
        <div className="flex items-center justify-between gap-2">
          <div role="tablist" aria-label="Search type" className="flex h-11 rounded-fu-pill bg-fu-chip">
            {(["spot", "lend"] as const).map((t) => (
              <button
                key={t}
                type="button"
                role="tab"
                aria-selected={model.tab === t}
                onClick={() => model.setTab(t)}
                className={cn(
                  "h-11 rounded-fu-pill border-0 px-5 text-fu-15",
                  model.tab === t ? "bg-fu-hover font-bold text-fu-text" : "bg-transparent font-semibold text-fu-text-2 hover:text-fu-text"
                )}
              >
                {t === "spot" ? "Spot" : "Lend"}
              </button>
            ))}
          </div>
          <WatchlistChip model={model} size="mobile" />
        </div>
        <div role="status" aria-live="polite" className="flex h-8 items-center justify-between px-2 text-fu-13 text-fu-text-2">
          {showSkeleton ? (
            <span className="flex items-center gap-2">
              <Spinner size={14} />
              Searching all tokens…
            </span>
          ) : (
            <>
              <span>{model.tab === "lend" ? `${model.label} · ${rows.length}` : model.label}</span>
              <span>{model.tab === "lend" ? "Supply APY" : model.count}</span>
            </>
          )}
        </div>
      </div>
      <div role="listbox" aria-label="Results" className="fu-no-scrollbar -mx-2 -mb-[max(34px,env(safe-area-inset-bottom))] -mt-2 flex min-h-0 flex-1 flex-col overflow-y-auto px-2 pb-[calc(env(safe-area-inset-bottom)+16px)]">
        {showSkeleton && <SkeletonRows layout="mobile" />}
        {!showSkeleton && rows.map((row) => <MobileRow key={row.key} row={row} model={model} />)}
        {empty && <Empty text={model.emptyText} height={104} />}
      </div>
    </Sheet>
  )
}

// ---------------------------------------------------------------------------------------------------------------
// Entry
// ---------------------------------------------------------------------------------------------------------------
/** Search overlay (`overlays.open("search", { query })`). Dialog on desktop, sheet on mobile. */
export function SearchOverlay({ query = "" }: SearchOverlayProps) {
  const desktop = useIsDesktop()
  const onClose = () => overlays.close("search")
  const model = useSearchModel(query, onClose)
  return desktop ? <DesktopSearch model={model} onClose={onClose} /> : <MobileSearch model={model} onClose={onClose} />
}
