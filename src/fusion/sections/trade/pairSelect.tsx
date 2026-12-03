"use client"

/**
 * @deprecated Nothing opens the pair select any more: the pair title in the Trade header is a label, and the order ticket picks
 * each token with the token select (pick any two tokens, as on Raydium and Jupiter). The code and the `pairSelect` overlay stay
 * registered so the list can come back. Do not add new callers.
 *
 * Pair select: a 560 x 560 popover under the pair header button from 1024px (T-PairSelect), the "Select pair" sheet below it
 * (TM-Pair). Spot and Lend tabs, the Watchlist chip (Spot only), search, sortable columns, a star on each pair row, key hints
 * and the status line. Opened with `overlays.open("pairSelect", { base, onSelect })`.
 *
 * Data: the 100 tokens with the most 24h volume (`useMarketTokens`), each shown as its own primary pair; search from 2
 * characters (`useTokenSearch`, 300 ms debounce); the watchlist (`useWatchedAddresses("spot")`); Lend markets (`useLendMarkets`).
 * Sorting runs on the loaded rows.
 */
import { useRouter } from "next/navigation"
import { useCallback, useId, useMemo, useRef, useState, type RefObject } from "react"

import {
  sameAddress,
  useLendMarkets,
  useMarketTokens,
  useNetwork,
  usePrefs,
  useSetPrefs,
  useToken,
  useTokenSearch,
  useToggleWatch,
  useWatchedAddresses,
  type Address,
  type LendMarket,
  type MarketToken,
  type Network,
  type PairRef,
} from "@/fusion/data"
import { ESSENTIAL_TOKENS } from "@/config/tokens"
import { NETWORK_KEY } from "@/fusion/lib/constants"
import { cn } from "@/fusion/lib/cn"
import { formatCompact, formatPct } from "@/fusion/lib/format"
import { useIsDesktop } from "@/fusion/lib/useIsDesktop"
import { tradePath } from "@/fusion/shell"
import { overlays, type PairSelectOverlayProps } from "@/fusion/state/overlays"
import {
  Button,
  ChangeBadge,
  IconArrowDown,
  IconArrowUp,
  IconStar,
  Popover,
  PopoverAnchor,
  PopoverContent,
  PriceText,
  Sheet,
  Skeleton,
  Tabs,
  TokenIcon,
} from "@/fusion/ui"

import { KeyHints, ListStatus, SelectSearch, SheetHeader, StarButton, useDebouncedValue, useListKeys } from "./select-parts"

// ---------------------------------------------------------------------------------------------------------------
// Rows and sorting
// ---------------------------------------------------------------------------------------------------------------
type Tab = "spot" | "lend"
type Dir = "asc" | "desc"
type SpotKey = "pair" | "price" | "chg" | "vol"
type LendKey = "asset" | "supply" | "borrow" | "avail" | "util"
interface Sort<K> {
  key: K
  dir: Dir
}

interface PairRow {
  base: Address
  quote: Address
  pairAddress: Address | null
  symbol: string
  quoteSymbol: string
  name: string
  logo: string | null
  price: string | null
  change: number | null
  volume: string | null
  stable: boolean
}

interface LendRow {
  symbol: string
  name: string
  logo: string | null
  supply: number
  borrow: number
  /** USD that can be borrowed now. */
  availUsd: number | null
  util: number
}

/** A token is a pair row when it is the base of its own primary pair (USDC maps to WMON / USDC and is left out). */
function pairRowsOf(tokens: readonly MarketToken[] | undefined): PairRow[] {
  if (!tokens) return []
  const seen = new Set<string>()
  const out: PairRow[] = []
  for (const t of tokens) {
    const p = t.primaryPair
    if (!p || !sameAddress(p.base, t.address)) continue
    const id = t.address.toLowerCase()
    if (seen.has(id)) continue
    seen.add(id)
    const parts = p.symbol.split("/")
    out.push({
      base: t.address,
      quote: p.quote,
      pairAddress: p.pairAddress ?? null,
      symbol: t.symbol,
      quoteSymbol: parts.length > 1 ? parts[parts.length - 1].trim() || "USDC" : "USDC",
      name: t.name,
      logo: t.logoUrl,
      price: t.price,
      change: t.change24h,
      volume: t.volume24h,
      stable: t.type === "stablecoin",
    })
  }
  return out
}

function lendRowOf(m: LendMarket): LendRow {
  const avail = Number(m.availableLiquidity) * Number(m.priceUsd)
  return {
    symbol: m.symbol,
    name: m.name,
    logo: m.logoUrl,
    supply: m.supplyApy,
    borrow: m.borrowApy,
    availUsd: Number.isFinite(avail) ? avail : null,
    util: m.utilization,
  }
}

function num(v: string | number | null | undefined): number | null {
  if (v === null || v === undefined) return null
  const n = typeof v === "number" ? v : Number(v)
  return Number.isFinite(n) ? n : null
}

/** Stable sort. A row with no value goes last in both directions. */
function sortBy<T>(rows: T[], value: (r: T) => number | string | null, dir: Dir): T[] {
  const sign = dir === "asc" ? 1 : -1
  return rows
    .map((row, index) => ({ row, index, v: value(row) }))
    .sort((a, b) => {
      if (a.v === null && b.v === null) return a.index - b.index
      if (a.v === null) return 1
      if (b.v === null) return -1
      if (typeof a.v === "string" && typeof b.v === "string") return a.v.localeCompare(b.v) * sign || a.index - b.index
      return a.v === b.v ? a.index - b.index : ((a.v as number) < (b.v as number) ? -1 : 1) * sign
    })
    .map((e) => e.row)
}

const SPOT_VALUE: Record<SpotKey, (r: PairRow) => number | string | null> = {
  pair: (r) => r.symbol.toLowerCase(),
  price: (r) => num(r.price),
  chg: (r) => r.change,
  vol: (r) => num(r.volume),
}

const LEND_VALUE: Record<LendKey, (r: LendRow) => number | string | null> = {
  asset: (r) => r.symbol.toLowerCase(),
  supply: (r) => r.supply,
  borrow: (r) => r.borrow,
  avail: (r) => r.availUsd,
  util: (r) => r.util,
}

/** Name columns sort A to Z first. Number columns sort high to low first. */
const firstDir = (key: string): Dir => (key === "pair" || key === "asset" ? "asc" : "desc")

function nextSort<K extends string>(cur: Sort<K>, key: K): Sort<K> {
  return cur.key === key ? { key, dir: cur.dir === "asc" ? "desc" : "asc" } : { key, dir: firstDir(key) }
}

function usdcOf(network: Network): Address {
  const tokens = ESSENTIAL_TOKENS[NETWORK_KEY[network]] ?? ESSENTIAL_TOKENS["monad-mainnet"]
  return tokens.USDC.address.toLowerCase() as Address
}

/** Monogram of a test reserve without its "t" prefix: tWETH gives "WE" (the boards). */
const lendMono = (symbol: string) => symbol.replace(/^t(?=[A-Z])/, "")
const pct = (v: number) => formatPct(v, { sign: false })
const pct1 = (v: number) => formatPct(v, { sign: false, decimals: 1 })
const usdCompact = (v: number | null) => formatCompact(v === null ? null : v.toFixed(2), { precise: true })

// ---------------------------------------------------------------------------------------------------------------
// Model
// ---------------------------------------------------------------------------------------------------------------
type Status =
  | { kind: "rows" }
  | { kind: "loading" }
  | { kind: "error"; text: string; retry: () => void }
  | { kind: "text"; text: string; searching?: boolean }

function usePairSelect(props: Partial<PairSelectOverlayProps>) {
  const router = useRouter()
  const network = useNetwork()
  const [tab, setTab] = useState<Tab>("spot")
  const [favOnly, setFavOnly] = useState(false)
  const [query, setQuery] = useState("")
  const [spotSort, setSpotSort] = useState<Sort<SpotKey>>({ key: "vol", dir: "desc" })
  const [lendSort, setLendSort] = useState<Sort<LendKey>>({ key: "supply", dir: "desc" })
  const debounced = useDebouncedValue(query, 300)
  const q = query.trim()
  const dq = debounced.trim()
  const onSpot = tab === "spot"
  const fav = onSpot && favOnly

  const watched = useWatchedAddresses("spot")
  const watchedSet = useMemo(() => new Set((watched ?? []).map((a) => a.toLowerCase())), [watched])
  const toggleWatch = useToggleWatch()

  const list = useMarketTokens(fav ? { tab: "watchlist", addresses: watched ?? [], sort: "vol", dir: "desc", limit: 100 } : { sort: "vol", dir: "desc", limit: 100 })
  // One character filters the loaded rows; two or more search the server.
  const serverSearch = onSpot && !fav && q.length >= 2
  const search = useTokenSearch(onSpot && !fav && dq.length >= 2 ? dq : "")
  const lend = useLendMarkets()

  const searching = serverSearch && (dq !== q || search.isPlaceholderData || (search.isFetching && search.data === undefined))

  const spotRows = useMemo(() => {
    let rows: PairRow[]
    if (fav) {
      const needle = q.toLowerCase()
      rows = pairRowsOf(list.data?.items).filter((r) => watchedSet.has(r.base.toLowerCase()) && (!needle || r.symbol.toLowerCase().includes(needle) || r.name.toLowerCase().includes(needle)))
    } else if (serverSearch) {
      rows = searching ? [] : pairRowsOf(search.data)
    } else if (q.length === 1) {
      const needle = q.toLowerCase()
      rows = pairRowsOf(list.data?.items).filter((r) => r.symbol.toLowerCase().includes(needle))
    } else {
      rows = pairRowsOf(list.data?.items)
    }
    return sortBy(rows, SPOT_VALUE[spotSort.key], spotSort.dir)
  }, [fav, q, list.data, watchedSet, serverSearch, searching, search.data, spotSort])

  const lendRows = useMemo(() => {
    const needle = q.toLowerCase()
    const rows = (lend.data?.markets ?? []).map(lendRowOf).filter((r) => !needle || r.symbol.toLowerCase().includes(needle))
    return sortBy(rows, LEND_VALUE[lendSort.key], lendSort.dir)
  }, [lend.data, q, lendSort])

  let status: Status = { kind: "rows" }
  if (onSpot) {
    if (searching) status = { kind: "text", text: "Searching", searching: true }
    else if (serverSearch && search.isError && !search.data) status = { kind: "error", text: "Couldn't load markets", retry: () => void search.refetch() }
    else if (!serverSearch && list.data === undefined && list.isError) status = { kind: "error", text: "Couldn't load markets", retry: () => void list.refetch() }
    else if (!serverSearch && list.data === undefined) status = { kind: "loading" }
    else if (spotRows.length === 0) {
      if (q) status = { kind: "text", text: `No pairs match “${q}”.` }
      else if (fav) status = { kind: "text", text: "Your watchlist is empty. Star a pair to pin it here." }
      else status = { kind: "text", text: "No tokens yet" }
    }
  } else {
    if (lend.data === undefined && lend.isError) status = { kind: "error", text: "Couldn’t load lending markets.", retry: () => void lend.refetch() }
    else if (lend.data === undefined) status = { kind: "loading" }
    else if (lendRows.length === 0 && q) status = { kind: "text", text: `No markets match “${q}”.` }
  }

  const close = useCallback(() => overlays.close("pairSelect"), [])

  // Recent pairs (Spot), newest first: a pick moves the pair to the front.
  const prefs = usePrefs()
  const setPrefs = useSetPrefs()
  const recentPairs = useMemo(() => prefs.data?.recentPairs ?? [], [prefs.data])
  /** Token info for a Recent chip from the rows already loaded. `null`: the chip looks it up itself. */
  const known = useMemo(() => {
    const map = new Map<string, { symbol: string; logo: string | null }>()
    for (const t of list.data?.items ?? []) map.set(t.address.toLowerCase(), { symbol: t.symbol, logo: t.logoUrl })
    for (const t of search.data ?? []) map.set(t.address.toLowerCase(), { symbol: t.symbol, logo: t.logoUrl })
    return map
  }, [list.data, search.data])
  const recent = useMemo(() => recentPairs.map((ref) => ({ ref, token: known.get(ref.base.toLowerCase()) ?? null })), [recentPairs, known])

  const pickRef = useCallback(
    (pair: PairRef) => {
      const ref = { base: pair.base, quote: pair.quote, pairAddress: pair.pairAddress ?? null }
      setPrefs.mutate({ recentPairs: [ref, ...recentPairs.filter((p) => !(sameAddress(p.base, ref.base) && sameAddress(p.quote, ref.quote)))] })
      if (props.onSelect) props.onSelect(ref)
      else router.push(tradePath(ref.base, { quote: sameAddress(ref.quote, usdcOf(network)) ? null : ref.quote }))
      close()
    },
    [props, router, network, close, setPrefs, recentPairs]
  )
  const pickPair = useCallback((r: PairRow) => pickRef({ base: r.base, quote: r.quote, pairAddress: r.pairAddress }), [pickRef])

  const pickLend = useCallback(
    (r: LendRow) => {
      close()
      router.push(`/lend/${encodeURIComponent(r.symbol)}`)
    },
    [router, close]
  )

  const count = status.kind === "rows" ? (onSpot ? spotRows.length : lendRows.length) : 0
  const pickIndex = useCallback(
    (i: number) => {
      if (onSpot) {
        const r = spotRows[i]
        if (r) pickPair(r)
      } else {
        const r = lendRows[i]
        if (r) pickLend(r)
      }
    },
    [onSpot, spotRows, lendRows, pickPair, pickLend]
  )
  const keys = useListKeys(count, pickIndex, `${tab}|${q}|${fav}|${spotSort.key}${spotSort.dir}|${lendSort.key}${lendSort.dir}`, q.length > 0)

  const toggleStar = useCallback((base: Address) => toggleWatch.mutate({ kind: "spot", address: base }), [toggleWatch])

  return {
    tab,
    setTab: (t: Tab) => {
      setTab(t)
      keys.setActive(-1)
    },
    favOnly: fav,
    toggleFav: () => setFavOnly((v) => !v),
    query,
    setQuery,
    placeholder: onSpot ? "Search pairs" : "Search markets",
    spotSort,
    sortSpot: (k: SpotKey) => setSpotSort((s) => nextSort(s, k)),
    lendSort,
    sortLend: (k: LendKey) => setLendSort((s) => nextSort(s, k)),
    spotRows,
    lendRows,
    status,
    current: props.base ?? null,
    isWatched: (base: Address) => watchedSet.has(base.toLowerCase()),
    toggleStar,
    pickPair,
    pickRef,
    recent,
    pickLend,
    keys,
    close,
  }
}

type Model = ReturnType<typeof usePairSelect>

// ---------------------------------------------------------------------------------------------------------------
// Shared bits
// ---------------------------------------------------------------------------------------------------------------
const SORT_NAMES: Record<SpotKey | LendKey, string> = {
  pair: "Pair",
  price: "Price",
  chg: "24h",
  vol: "Volume",
  asset: "Asset",
  supply: "Supply APY",
  borrow: "Borrow APY",
  avail: "Available",
  util: "Utilization",
}

function SortArrow({ dir, size }: { dir: Dir; size: number }) {
  return dir === "desc" ? <IconArrowDown size={size} /> : <IconArrowUp size={size} />
}

function WatchlistChip({ on, onToggle, mobile }: { on: boolean; onToggle: () => void; mobile?: boolean }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={on}
      aria-label="Show watchlist only"
      className={cn(
        "flex flex-none cursor-pointer items-center gap-2 rounded-fu-pill border-0 pl-3 pr-4 font-semibold text-fu-text hover:bg-fu-hover",
        mobile ? "h-11 text-fu-15" : "h-9 text-fu-14",
        on ? "bg-fu-hover" : "bg-fu-chip"
      )}
    >
      <IconStar size={18} filled={on} />
      Watchlist
    </button>
  )
}

const TAB_ITEMS = [
  { value: "spot" as const, label: "Spot" },
  { value: "lend" as const, label: "Lend" },
]

function rowId(listId: string, i: number) {
  return `${listId}-o${i}`
}

// ---------------------------------------------------------------------------------------------------------------
// Desktop popover (T-PairSelect)
// ---------------------------------------------------------------------------------------------------------------
const SPOT_GRID = "grid grid-cols-[32px_152px_minmax(0,1fr)_88px_minmax(0,1fr)] items-center gap-x-3 px-3"
const LEND_GRID = "grid grid-cols-[minmax(0,1fr)_96px_88px_80px_76px] items-center gap-x-3 px-3"

/** The pair header button. The Trade page marks it with `data-trade-pair-trigger` (`#trade-pair-button` until then). */
function triggerEl(): HTMLElement | null {
  if (typeof document === "undefined") return null
  return document.querySelector<HTMLElement>("[data-trade-pair-trigger]") ?? document.getElementById("trade-pair-button")
}

/** Where the board puts the button (x 16, y 80, 220 x 56): the popover then sits at top 140, left 80. */
function triggerRect(): DOMRect {
  const el = triggerEl()
  return el ? el.getBoundingClientRect() : new DOMRect(16, 80, 220, 56)
}

function SortHeader({ name, sorted, dir, align, onClick }: { name: string; sorted: boolean; dir: Dir; align: "start" | "end"; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={`Sort by ${name}`}
      onClick={onClick}
      className={cn(
        "-mx-2 flex h-7 cursor-pointer items-center gap-1 whitespace-nowrap rounded-fu-pill border-0 bg-transparent px-2 text-fu-13 hover:bg-fu-chip hover:text-fu-text",
        align === "end" ? "justify-end" : "justify-start",
        sorted ? "font-semibold text-fu-text" : "font-medium text-fu-text-2"
      )}
    >
      {sorted && <SortArrow dir={dir} size={14} />}
      {name}
    </button>
  )
}

function DesktopSkeleton() {
  return (
    <div role="status" aria-busy="true" aria-label="Loading pairs" className="flex min-h-0 flex-1 flex-col overflow-hidden">
      {Array.from({ length: 8 }, (_, i) => (
        <div key={i} className={cn(SPOT_GRID, "h-12 flex-none")}>
          <Skeleton circle w={18} faint className="mx-auto" />
          <span className="flex items-center gap-2">
            <Skeleton circle w={24} />
            <Skeleton w={88} />
          </span>
          <Skeleton w={64} className="justify-self-end" />
          <Skeleton w={64} h={20} faint className="justify-self-end" />
          <Skeleton w={56} faint className="justify-self-end" />
        </div>
      ))}
    </div>
  )
}

function StatusArea({ m, mobile }: { m: Model; mobile?: boolean }) {
  const s = m.status
  const cls = mobile ? "gap-2 px-8 pb-4 text-fu-15 leading-[22px]" : "text-fu-14"
  if (s.kind === "error")
    return (
      <ListStatus
        className={cls}
        text={s.text}
        action={
          <Button size="sm" variant="secondary" onClick={s.retry}>
            Try again
          </Button>
        }
      />
    )
  if (s.kind === "text") return <ListStatus className={cls} text={s.text} searching={s.searching} />
  return null
}

function PairPopover({ m }: { m: Model }) {
  const listId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const anchor = useMemo<RefObject<{ getBoundingClientRect: () => DOMRect }>>(() => ({ current: { getBoundingClientRect: triggerRect } }), [])
  const onSpot = m.tab === "spot"
  const active = m.keys.active
  return (
    <Popover open onOpenChange={(o) => !o && m.close()}>
      <PopoverAnchor virtualRef={anchor} />
      <PopoverContent
        aria-label="Select pair"
        side="bottom"
        align="start"
        sideOffset={12}
        alignOffset={64}
        width={560}
        padding={12}
        style={{ height: 560 }}
        className="flex flex-col gap-2 bg-fu-panel shadow-[0_8px_24px_rgba(0,0,0,0.4)]"
        onOpenAutoFocus={(e) => {
          e.preventDefault()
          inputRef.current?.focus()
        }}
        onCloseAutoFocus={(e) => {
          e.preventDefault()
          triggerEl()?.focus()
        }}
        onInteractOutside={(e) => {
          // A press on the pair button is the button's own toggle, not an outside click.
          const el = triggerEl()
          if (el && e.target instanceof Node && el.contains(e.target)) e.preventDefault()
        }}
      >
        <div className="flex h-9 flex-none items-center justify-between">
          <Tabs size={36} aria-label="Market type" items={TAB_ITEMS} value={m.tab} onValueChange={m.setTab} />
          {onSpot && <WatchlistChip on={m.favOnly} onToggle={m.toggleFav} />}
        </div>
        <SelectSearch
          size="popover"
          value={m.query}
          onValueChange={m.setQuery}
          placeholder={m.placeholder}
          inputRef={inputRef}
          onKeyDown={m.keys.onKeyDown}
          controls={listId}
          activeDescendant={active >= 0 ? rowId(listId, active) : undefined}
        />
        {onSpot ? (
          <div className={cn(SPOT_GRID, "h-7 flex-none text-fu-13 font-medium text-fu-text-2")}>
            <span />
            {(["pair", "price", "chg", "vol"] as const).map((k) => (
              <SortHeader key={k} name={SORT_NAMES[k]} sorted={m.spotSort.key === k} dir={m.spotSort.dir} align={k === "pair" ? "start" : "end"} onClick={() => m.sortSpot(k)} />
            ))}
          </div>
        ) : (
          <div className={cn(LEND_GRID, "h-7 flex-none text-fu-13 font-medium text-fu-text-2")}>
            {(["asset", "supply", "borrow", "avail", "util"] as const).map((k) => (
              <SortHeader key={k} name={SORT_NAMES[k]} sorted={m.lendSort.key === k} dir={m.lendSort.dir} align={k === "asset" ? "start" : "end"} onClick={() => m.sortLend(k)} />
            ))}
          </div>
        )}
        {m.status.kind === "loading" ? (
          <DesktopSkeleton />
        ) : m.status.kind !== "rows" ? (
          <StatusArea m={m} />
        ) : (
          <div id={listId} role="listbox" aria-label={onSpot ? "Pairs" : "Lending markets"} className="flex min-h-0 flex-1 flex-col overflow-y-auto">
            {onSpot
              ? m.spotRows.map((r, i) => {
                  const selected = sameAddress(r.base, m.current)
                  const starred = m.isWatched(r.base)
                  const label = `${r.symbol} / ${r.quoteSymbol}`
                  return (
                    <div
                      key={r.base}
                      id={rowId(listId, i)}
                      ref={m.keys.rowRef(i)}
                      role="option"
                      aria-selected={selected}
                      onClick={() => m.pickPair(r)}
                      onMouseMove={() => active !== i && m.keys.setActive(i)}
                      className={cn(
                        SPOT_GRID,
                        "h-12 flex-none cursor-pointer rounded-fu-row text-fu-14",
                        selected ? "bg-fu-hover" : i === active ? "bg-fu-chip" : "bg-transparent hover:bg-fu-chip"
                      )}
                    >
                      <StarButton size={32} on={starred} pairLabel={label} onToggle={() => m.toggleStar(r.base)} />
                      <span className="flex min-w-0 items-center gap-2">
                        <TokenIcon src={r.logo} symbol={r.symbol} size={24} monogramTone="strong" />
                        <span className="truncate whitespace-nowrap font-bold">
                          {r.symbol} <span className="font-medium text-fu-text-2">/ {r.quoteSymbol}</span>
                        </span>
                      </span>
                      <PriceText value={r.price} keepZeros className="text-right font-semibold" />
                      <span className="flex justify-end">
                        <ChangeBadge value={r.change} neutral={r.stable} size="md" className="gap-0.5" />
                      </span>
                      <span className="text-right text-fu-text-2">{formatCompact(r.volume)}</span>
                    </div>
                  )
                })
              : m.lendRows.map((r, i) => (
                  <div
                    key={r.symbol}
                    id={rowId(listId, i)}
                    ref={m.keys.rowRef(i)}
                    role="option"
                    aria-selected={false}
                    aria-label={`${r.symbol}, ${r.name}. Supply APY ${pct(r.supply)}, Borrow APY ${pct(r.borrow)}, Available ${usdCompact(r.availUsd)}, Utilization ${pct1(r.util)}`}
                    onClick={() => m.pickLend(r)}
                    onMouseMove={() => active !== i && m.keys.setActive(i)}
                    className={cn(LEND_GRID, "h-12 flex-none cursor-pointer rounded-fu-row text-fu-14 hover:bg-fu-chip", i === active ? "bg-fu-chip" : "bg-transparent")}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <TokenIcon src={r.logo} symbol={lendMono(r.symbol)} size={24} monogramTone="strong" />
                      <span className="truncate whitespace-nowrap font-bold">{r.symbol}</span>
                    </span>
                    <span className="text-right font-semibold">{pct(r.supply)}</span>
                    <span className="text-right">{pct(r.borrow)}</span>
                    <span className="text-right">{usdCompact(r.availUsd)}</span>
                    <span className="text-right text-fu-text-2">{pct1(r.util)}</span>
                  </div>
                ))}
          </div>
        )}
        <KeyHints className="h-6" />
      </PopoverContent>
    </Popover>
  )
}

// ---------------------------------------------------------------------------------------------------------------
// Mobile sheet (TM-Pair)
// ---------------------------------------------------------------------------------------------------------------
const SPOT_CHIPS: ReadonlyArray<{ key: SpotKey; label: string }> = [
  { key: "pair", label: "Pair" },
  { key: "price", label: "Price" },
  { key: "chg", label: "24h" },
  { key: "vol", label: "Volume" },
]
const LEND_CHIPS: ReadonlyArray<{ key: LendKey; label: string }> = [
  { key: "asset", label: "Asset" },
  { key: "supply", label: "Supply" },
  { key: "borrow", label: "Borrow" },
  { key: "util", label: "Utilization" },
]

function SortChip({ label, name, sorted, dir, onClick }: { label: string; name: string; sorted: boolean; dir: Dir; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={sorted ? `Sorted by ${name}, ${dir === "desc" ? "descending" : "ascending"}` : `Sort by ${name}`}
      className={cn(
        "flex h-11 flex-none cursor-pointer items-center gap-1 rounded-fu-pill border-0 px-3 text-fu-14 hover:bg-fu-hover",
        sorted ? "bg-fu-hover font-bold text-fu-text" : "bg-transparent font-semibold text-fu-text-2"
      )}
    >
      {label}
      {sorted && <SortArrow dir={dir} size={12} />}
    </button>
  )
}

function MobileSkeleton() {
  return (
    <div role="status" aria-busy="true" aria-label="Loading pairs" className="flex flex-col">
      {Array.from({ length: 8 }, (_, i) => (
        <div key={i} className="flex h-16 items-center gap-3 px-2">
          <Skeleton circle w={40} />
          <span className="flex flex-1 flex-col gap-1.5">
            <Skeleton w={104} />
            <Skeleton w={64} h={10} faint />
          </span>
          <span className="flex flex-col items-end gap-1.5">
            <Skeleton w={64} />
            <Skeleton w={56} h={10} faint />
          </span>
          <span className="w-11" />
        </div>
      ))}
    </div>
  )
}

function Stat({ label, value, big }: { label: string; value: string; big?: boolean }) {
  return (
    <span className={cn("flex h-5 items-baseline gap-1 font-semibold leading-5", big ? "text-[16px]" : "text-fu-13")}>
      <span className="text-fu-13 font-normal text-fu-text-2">{label}</span>
      {value}
    </span>
  )
}

/** A Recent chip (mobile): the base token, like the token list chips. Every pair here is against USDC, so the quote is left out. */
function RecentPairChip({ pairRef, token, onPick }: { pairRef: PairRef; token: { symbol: string; logo: string | null } | null; onPick: (p: PairRef) => void }) {
  const lookup = useToken(token ? null : pairRef.base)
  const t = token ?? (lookup.data ? { symbol: lookup.data.symbol, logo: lookup.data.logoUrl } : null)
  // A chip waits for its token: the raw address never shows while the list loads.
  if (!t) return null
  return (
    <button
      type="button"
      onClick={() => onPick(pairRef)}
      className="flex h-11 flex-none cursor-pointer items-center gap-2 rounded-fu-pill border-0 bg-fu-chip pl-2 pr-4 text-fu-15 font-semibold text-fu-text hover:bg-fu-hover"
    >
      <TokenIcon src={t.logo} symbol={t.symbol} size={28} monogramTone="strong" />
      {t.symbol}
    </button>
  )
}

function PairSheet({ m }: { m: Model }) {
  const listId = useId()
  const onSpot = m.tab === "spot"
  const active = m.keys.active
  return (
    <Sheet open onOpenChange={(o) => !o && m.close()} title="Select pair" tall className="h-[calc(100dvh-56px)]" header={<SheetHeader title="Select pair" />}>
      {/* The list runs to the bottom edge of the sheet (same as the token list): the wrapper cancels the sheet's 34px
          home-indicator padding and the list scrolls that room in at its end, so no row is cut off above an empty strip. */}
      <div className="-mx-4 -mt-2 flex min-h-0 flex-1 flex-col" style={{ marginBottom: "calc(-1 * max(34px, env(safe-area-inset-bottom)))" }}>
        <div className="flex flex-none items-center justify-between gap-2 px-4 pb-2 pt-1">
          <Tabs
            size={44}
            aria-label="Market type"
            items={TAB_ITEMS}
            value={m.tab}
            onValueChange={m.setTab}
            className="gap-0 rounded-fu-pill bg-fu-chip [&>button[aria-selected=true]]:font-bold [&>button]:px-5"
          />
          {onSpot && <WatchlistChip mobile on={m.favOnly} onToggle={m.toggleFav} />}
        </div>
        <div className="flex-none px-4 pb-2">
          <SelectSearch
            size="sheet"
            value={m.query}
            onValueChange={m.setQuery}
            placeholder={m.placeholder}
            onKeyDown={m.keys.onKeyDown}
            controls={listId}
            activeDescendant={active >= 0 ? rowId(listId, active) : undefined}
            // Spot: a "Paste" button for a token address, the same as the token list. Lend has no addresses to paste.
            paste={onSpot}
            className={onSpot ? undefined : "pr-4"}
          />
        </div>
        {onSpot && !m.favOnly && m.query.trim() === "" && m.recent.length > 0 && (
          // Same as "Recent" in the token list: the last pairs you opened, newest first; the row scrolls sideways.
          <div className="flex flex-none flex-col gap-2 px-4 pb-2 pt-1">
            <span id={`${listId}-recent`} className="text-fu-13 font-semibold leading-5 text-fu-text-2">
              Recent
            </span>
            <div role="group" aria-labelledby={`${listId}-recent`} className="fu-no-scrollbar fu-row-mask -mx-4 flex gap-2 overflow-x-auto px-4">
              {m.recent.map((c) => (
                <RecentPairChip key={`${c.ref.base}|${c.ref.quote}`} pairRef={c.ref} token={c.token} onPick={m.pickRef} />
              ))}
            </div>
          </div>
        )}
        <div role="group" aria-label={onSpot ? "Sort pairs" : "Sort markets"} className="flex h-11 flex-none items-center gap-1 px-4">
          {onSpot
            ? SPOT_CHIPS.map((c) => (
                <SortChip key={c.key} label={c.label} name={c.key === "vol" ? "volume" : SORT_NAMES[c.key]} sorted={m.spotSort.key === c.key} dir={m.spotSort.dir} onClick={() => m.sortSpot(c.key)} />
              ))
            : LEND_CHIPS.map((c) => (
                <SortChip key={c.key} label={c.label} name={SORT_NAMES[c.key]} sorted={m.lendSort.key === c.key} dir={m.lendSort.dir} onClick={() => m.sortLend(c.key)} />
              ))}
        </div>
        {m.status.kind === "loading" ? (
          <div className="min-h-0 flex-1 overflow-hidden px-2">
            <MobileSkeleton />
          </div>
        ) : m.status.kind !== "rows" ? (
          <StatusArea m={m} mobile />
        ) : (
          <div id={listId} role="listbox" aria-label={onSpot ? "Pairs" : "Lending markets"} className="fu-no-scrollbar min-h-0 flex-1 overflow-y-auto px-2 pb-[calc(8px_+_max(34px,env(safe-area-inset-bottom)))]">
            {onSpot
              ? m.spotRows.map((r, i) => {
                  const selected = sameAddress(r.base, m.current)
                  const label = `${r.symbol} / ${r.quoteSymbol}`
                  return (
                    <div
                      key={r.base}
                      id={rowId(listId, i)}
                      ref={m.keys.rowRef(i)}
                      role="option"
                      aria-selected={selected}
                      onClick={() => m.pickPair(r)}
                      className={cn("flex h-16 cursor-pointer items-center gap-3 rounded-[14px] px-2 [@media(hover:hover)]:hover:bg-fu-chip", selected || i === active ? "bg-fu-chip" : "bg-transparent")}
                    >
                      <TokenIcon src={r.logo} symbol={r.symbol} size={40} />
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="truncate whitespace-nowrap text-[16px] font-semibold leading-5">{label}</span>
                        <span className="truncate whitespace-nowrap text-fu-13 text-fu-text-2">Vol {formatCompact(r.volume)}</span>
                      </span>
                      <span className="flex flex-none flex-col items-end gap-0.5">
                        <PriceText value={r.price} currency="" keepZeros className="text-[16px] font-semibold leading-5" />
                        <ChangeBadge value={r.change} neutral={r.stable} size="sm" />
                      </span>
                      {/* -mr-3: the 20px star ends on the 16px page edge, like the search field and Watchlist above; the 44px tap area stays. */}
                      <StarButton size={44} on={m.isWatched(r.base)} pairLabel={label} onToggle={() => m.toggleStar(r.base)} className="-mr-3" />
                    </div>
                  )
                })
              : m.lendRows.map((r, i) => (
                  <div
                    key={r.symbol}
                    id={rowId(listId, i)}
                    ref={m.keys.rowRef(i)}
                    role="option"
                    aria-selected={false}
                    aria-label={`${r.symbol}, ${r.name}. Supply APY ${pct(r.supply)}, Borrow APY ${pct(r.borrow)}, Available ${usdCompact(r.availUsd)}, Utilization ${pct1(r.util)}`}
                    onClick={() => m.pickLend(r)}
                    className={cn("flex h-16 cursor-pointer items-center gap-3 rounded-[14px] px-2 [@media(hover:hover)]:hover:bg-fu-chip", i === active ? "bg-fu-chip" : "bg-transparent")}
                  >
                    <TokenIcon src={r.logo} symbol={lendMono(r.symbol)} size={40} />
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate whitespace-nowrap text-[16px] font-semibold leading-5">{r.symbol}</span>
                      <span className="truncate whitespace-nowrap text-fu-13 text-fu-text-2">Available {usdCompact(r.availUsd)}</span>
                    </span>
                    <span className="flex flex-none flex-col items-end gap-0.5">
                      <Stat big label="Supply" value={pct(r.supply)} />
                      <Stat label="Borrow" value={pct(r.borrow)} />
                    </span>
                  </div>
                ))}
          </div>
        )}
      </div>
    </Sheet>
  )
}

// ---------------------------------------------------------------------------------------------------------------
// Overlay
// ---------------------------------------------------------------------------------------------------------------
/** Pair select (`overlays.open("pairSelect", { base, onSelect })`). The host mounts it only while it is open. */
/** @deprecated See the file note: nothing opens the pair select. */
export function PairSelectOverlay(props: Partial<PairSelectOverlayProps>) {
  const m = usePairSelect(props)
  const desktop = useIsDesktop()
  return desktop ? <PairPopover m={m} /> : <PairSheet m={m} />
}
