"use client"

/**
 * Token select: the "Select token" dialog from 1024px (N-Trade-TokenSelect, 440 x 640) and the tall sheet below it
 * (G-TokenSelect-Mobile). Recent chips, "Your tokens" (balance above 0, amount and USD), "All tokens" (badge, price, 24h),
 * the contract address with a copy button on desktop rows, the badge legend and the key hints.
 * Opened with `overlays.open("tokenSelect", { side, selected, exclude, onSelect })`. `overlays.tsx` re-exports it.
 *
 * Data: `usePortfolioBalances` (Your tokens, native MON), `useMarketTokens` (the 100 tokens with the most 24h volume),
 * `useTokenSearch` (2 characters or more, 300 ms debounce), `usePrefs` and `useSetPrefs` (Recent, newest first, max 6),
 * `useMonUsd` (the MON price when the wallet holds no MON).
 */
import * as DialogPrimitive from "@radix-ui/react-dialog"
import * as VisuallyHidden from "@radix-ui/react-visually-hidden"
import { useCallback, useId, useMemo, useRef, useState, type ReactNode } from "react"

import { WMON_ADDRESSES } from "@/config/tokens"
import {
  sameAddress,
  useMarketTokens,
  useMonUsd,
  useNetwork,
  usePortfolioBalances,
  usePrefs,
  useSetPrefs,
  useToken,
  useTokenSearch,
  useTradeView,
  type Address,
  type MarketToken,
  type Token,
  type TokenBadge as TokenBadgeKind,
} from "@/fusion/data"
import { NATIVE_ADDRESS, NETWORK_KEY } from "@/fusion/lib/constants"
import { cn } from "@/fusion/lib/cn"
import { formatAmount, formatUsd, shortAddress } from "@/fusion/lib/format"
import { useIsDesktop } from "@/fusion/lib/useIsDesktop"
import { overlays, type TokenSelectOverlayProps, type TokenSelectSide } from "@/fusion/state/overlays"
import {
  Badge,
  Button,
  ChangeText,
  CopyButton,
  IconButton,
  IconChevronDown,
  IconClose,
  IconInfo,
  layerClass,
  PriceText,
  Sheet,
  Skeleton,
  TokenIcon,
} from "@/fusion/ui"

import { KeyHints, ListStatus, SelectSearch, SheetHeader, TokenBadge, useDebouncedValue, useListKeys } from "./select-parts"

// ---------------------------------------------------------------------------------------------------------------
// Rows
// ---------------------------------------------------------------------------------------------------------------
interface TokenRow {
  token: Token
  /** Your tokens: amount and USD. All tokens: price and 24h change. */
  held: boolean
  amount: string | null
  usd: string | null
  price: string | null
  change: number | null
}

const RECENT_MAX = 6
const ADDRESS_QUERY = /^0x[0-9a-f]{6,}$/i

const SIDE_TEXT: Record<TokenSelectSide, string> = {
  pay: "Pick the token you pay with.",
  receive: "Pick the token you receive.",
  base: "Pick the token to trade.",
  quote: "Pick the token to price the pair in.",
  other: "Pick a token.",
}

const LEGEND: ReadonlyArray<{ kind: TokenBadgeKind; text: string }> = [
  { kind: "verified", text: "On the Gwei reviewed list" },
  { kind: "known", text: "Listed, not yet reviewed" },
  { kind: "unknown", text: "No listing data" },
]

/** Native MON when the balances do not list it. */
const NATIVE_MON: Token = {
  address: NATIVE_ADDRESS as Address,
  symbol: "MON",
  name: "Monad",
  decimals: 18,
  logoUrl: "/coins/MON.png",
  isNative: true,
  isTest: false,
  badge: null,
}

function matches(t: Token, needle: string): boolean {
  if (!needle) return true
  return t.symbol.toLowerCase().includes(needle) || t.name.toLowerCase().includes(needle) || (!t.isNative && t.address.toLowerCase().includes(needle))
}

function asToken(t: MarketToken): Token {
  return { address: t.address, symbol: t.symbol, name: t.name, decimals: t.decimals, logoUrl: t.logoUrl, isNative: t.isNative, isTest: t.isTest, badge: t.badge }
}

// ---------------------------------------------------------------------------------------------------------------
// Model
// ---------------------------------------------------------------------------------------------------------------
function useTokenSelect(props: Partial<TokenSelectOverlayProps>) {
  const network = useNetwork()
  const [query, setQuery] = useState("")
  const [legendOpen, setLegendOpen] = useState(false)
  const debounced = useDebouncedValue(query, 300)
  const q = query.trim()
  const dq = debounced.trim()
  const needle = q.toLowerCase()

  const balances = usePortfolioBalances()
  const market = useMarketTokens({ sort: "vol", dir: "desc", limit: 100 })
  const serverSearch = q.length >= 2
  const search = useTokenSearch(dq.length >= 2 ? dq : "")
  const monUsd = useMonUsd()
  const prefs = usePrefs()
  const setPrefs = useSetPrefs()

  // Lite shows both tokens of the pair: the swap card flips the two sides when the user picks the token of the other side (board
  // N-Trade-TokenSelect lists the current token of the other side too). Pro keeps hiding what the ticket excludes (the base token).
  const { view } = useTradeView()
  const excluded = useMemo(() => new Set(view === "lite" ? [] : (props.exclude ?? []).map((a) => a.toLowerCase())), [props.exclude, view])
  const isExcluded = useCallback((a: string) => excluded.has(a.toLowerCase()), [excluded])

  const wmon = (WMON_ADDRESSES[NETWORK_KEY[network]] ?? WMON_ADDRESSES["monad-mainnet"]).toLowerCase()
  const wmonRow = market.data?.items.find((t) => t.address.toLowerCase() === wmon)
  const native = balances.data?.rows.find((r) => r.token.isNative)?.token ?? NATIVE_MON

  const heldAll = useMemo<TokenRow[]>(
    () =>
      (balances.data?.rows ?? [])
        .filter((r) => Number(r.balance) > 0 && !isExcluded(r.token.address))
        .map((r) => ({ token: r.token, held: true, amount: r.balance, usd: r.usd, price: r.price, change: null })),
    [balances.data, isExcluded]
  )
  const heldSet = useMemo(() => new Set(heldAll.map((r) => r.token.address.toLowerCase())), [heldAll])

  const searching = serverSearch && (dq !== q || search.isPlaceholderData || (search.isFetching && search.data === undefined))

  const yourRows = useMemo(() => heldAll.filter((r) => matches(r.token, needle)), [heldAll, needle])

  const allRows = useMemo<TokenRow[]>(() => {
    const source: MarketToken[] = serverSearch ? (searching ? [] : (search.data ?? [])) : (market.data?.items ?? []).filter((t) => matches(t, needle))
    const rows: TokenRow[] = []
    const seen = new Set<string>()
    const nativeOffered = !heldSet.has(native.address.toLowerCase()) && !isExcluded(native.address) && matches(native, needle)
    if (nativeOffered && (!serverSearch || !searching)) {
      rows.push({ token: native, held: false, amount: null, usd: null, price: monUsd.data ?? null, change: wmonRow?.change24h ?? null })
      seen.add(native.address.toLowerCase())
    }
    for (const t of source) {
      const id = t.address.toLowerCase()
      if (seen.has(id) || heldSet.has(id) || isExcluded(t.address)) continue
      seen.add(id)
      rows.push({ token: asToken(t), held: false, amount: null, usd: null, price: t.price, change: t.change24h })
    }
    return rows
  }, [serverSearch, searching, search.data, market.data, needle, heldSet, native, isExcluded, monUsd.data, wmonRow])

  /** Token info for a Recent chip from the lists already loaded. `null`: the chip looks it up itself. */
  const known = useMemo(() => {
    const map = new Map<string, Token>()
    for (const t of market.data?.items ?? []) map.set(t.address.toLowerCase(), asToken(t))
    for (const t of search.data ?? []) map.set(t.address.toLowerCase(), asToken(t))
    for (const r of balances.data?.rows ?? []) map.set(r.token.address.toLowerCase(), r.token)
    map.set(native.address.toLowerCase(), native)
    return map
  }, [market.data, search.data, balances.data, native])

  const recent = useMemo(
    () => (prefs.data?.recentTokens ?? []).filter((a) => !isExcluded(a)).map((a) => ({ address: a, token: known.get(a.toLowerCase()) ?? null })),
    [prefs.data, isExcluded, known]
  )

  const pick = useCallback(
    (address: Address) => {
      const prev = prefs.data?.recentTokens ?? []
      setPrefs.mutate({ recentTokens: [address, ...prev.filter((a) => !sameAddress(a, address))].slice(0, RECENT_MAX) })
      props.onSelect?.(address)
      overlays.close("tokenSelect")
    },
    [prefs.data, setPrefs, props]
  )

  const flat = useMemo(() => [...yourRows, ...allRows], [yourRows, allRows])
  const pickIndex = useCallback((i: number) => {
    const r = flat[i]
    if (r) pick(r.token.address)
  }, [flat, pick])
  const keys = useListKeys(flat.length, pickIndex, q, q.length > 0)

  const allLoading = !serverSearch && market.data === undefined && !market.isError
  const allError = !serverSearch ? market.data === undefined && market.isError : search.isError && search.data === undefined && !searching
  const empty = q.length > 0 && !searching && !allError && flat.length === 0

  return {
    side: props.side ?? "other",
    selected: props.selected ?? null,
    query,
    setQuery,
    hasQuery: q.length > 0,
    legendOpen,
    toggleLegend: () => setLegendOpen((v) => !v),
    recent,
    yourRows,
    allRows,
    searching,
    allLoading,
    allError,
    retry: () => void (serverSearch ? search.refetch() : market.refetch()),
    empty,
    emptyText: ADDRESS_QUERY.test(q) ? "No listed token has this address." : `No tokens match “${q}”.`,
    pick,
    keys,
    close: () => overlays.close("tokenSelect"),
  }
}

type Model = ReturnType<typeof useTokenSelect>

// ---------------------------------------------------------------------------------------------------------------
// Shared bits
// ---------------------------------------------------------------------------------------------------------------
function rowId(listId: string, i: number) {
  return `${listId}-o${i}`
}

/** A Recent chip whose token is not in a loaded list: look it up by address. */
function useChipToken(address: Address, token: Token | null): Token | null {
  const lookup = useToken(token ? null : address)
  return token ?? (lookup.data ? asToken(lookup.data) : null)
}

function RecentChip({ address, token, mobile, onPick }: { address: Address; token: Token | null; mobile?: boolean; onPick: (a: Address) => void }) {
  const t = useChipToken(address, token)
  // A chip waits for its token: the raw address never shows while the list loads.
  if (!t) return null
  const symbol = t.symbol
  return (
    <button
      type="button"
      onClick={() => onPick(address)}
      className={cn(
        "flex flex-none cursor-pointer items-center rounded-fu-pill border-0 bg-fu-chip font-semibold text-fu-text hover:bg-fu-hover",
        mobile ? "h-11 gap-2 pl-2 pr-4 text-fu-15" : "h-8 gap-1 pl-1 pr-2.5 text-fu-13"
      )}
    >
      <TokenIcon src={t.logoUrl} symbol={symbol} size={mobile ? 28 : 20} monogramTone="strong" />
      {symbol}
    </button>
  )
}

function RowSkeleton({ mobile }: { mobile?: boolean }) {
  return (
    <div className={cn("flex flex-none items-center gap-3 px-3", mobile ? "h-16" : "h-14")}>
      <Skeleton circle w={mobile ? 40 : 36} />
      <span className="flex flex-1 flex-col gap-1.5">
        <Skeleton w={72} />
        <Skeleton w={96} h={10} faint />
      </span>
      <span className="flex flex-col items-end gap-1.5">
        <Skeleton w={64} />
        <Skeleton w={40} h={10} faint />
      </span>
    </div>
  )
}

function RowValues({ r, mobile }: { r: TokenRow; mobile?: boolean }) {
  const top = mobile ? "text-[16px] font-semibold leading-[22px]" : "h-[22px] text-fu-15 font-semibold leading-[22px]"
  const bottom = mobile ? "text-fu-13 leading-[18px]" : "h-5 text-fu-13 leading-5"
  if (r.held)
    return (
      <span className="flex flex-none flex-col items-end">
        <span className={top}>{formatAmount(r.amount, { minDecimals: 2, maxDecimals: 4 })}</span>
        <span className={cn(bottom, "text-fu-text-2")}>{formatUsd(r.usd)}</span>
      </span>
    )
  return (
    <span className="flex flex-none flex-col items-end">
      <PriceText value={r.price} keepZeros className={top} />
      <ChangeText value={r.change} className={bottom} />
    </span>
  )
}

function TokenRowView({ r, i, listId, m, mobile }: { r: TokenRow; i: number; listId: string; m: Model; mobile?: boolean }) {
  const selected = sameAddress(r.token.address, m.selected)
  const active = m.keys.active === i
  const t = r.token
  return (
    <div
      id={rowId(listId, i)}
      ref={m.keys.rowRef(i)}
      role="option"
      aria-selected={selected}
      aria-label={`${t.symbol}, ${t.name}`}
      onClick={() => m.pick(t.address)}
      onMouseMove={mobile ? undefined : () => !active && m.keys.setActive(i)}
      className={cn(
        "group flex flex-none cursor-pointer items-center gap-3 px-3",
        mobile ? "h-16 rounded-2xl [@media(hover:hover)]:hover:bg-fu-chip" : "h-14 rounded-fu-block hover:bg-fu-chip",
        selected || active ? "bg-fu-chip" : "bg-transparent"
      )}
    >
      <TokenIcon src={t.logoUrl} symbol={t.symbol} size={mobile ? 40 : 36} monogramTone="strong" />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className={cn("flex items-center gap-2", mobile ? "" : "h-[22px]")}>
          <span className={cn("truncate font-bold", mobile ? "text-[16px] leading-[22px]" : "text-fu-15")}>{t.symbol}</span>
          <TokenBadge kind={t.badge} small={!mobile} />
        </span>
        {mobile ? (
          <span className="truncate text-fu-13 leading-[18px] text-fu-text-2">{t.name}</span>
        ) : (
          <span className="flex h-5 min-w-0 items-center gap-1.5 text-fu-13 text-fu-text-2">
            <span className="min-w-0 truncate">{t.name}</span>
            {!t.isNative && (
              <span
                className={cn("flex flex-none items-center gap-0.5 font-fu-mono text-fu-12", active ? "visible" : "invisible group-focus-within:visible group-hover:visible")}
                onClick={(e) => e.stopPropagation()}
              >
                {shortAddress(t.address)}
                <CopyButton value={t.address} label={`Copy ${t.symbol} address`} size={24} iconSize={14} />
              </span>
            )}
          </span>
        )}
      </span>
      <RowValues r={r} mobile={mobile} />
    </div>
  )
}

function TokenList({ m, listId, mobile, before }: { m: Model; listId: string; mobile?: boolean; before?: ReactNode }) {
  const label = mobile ? "px-3 pb-2 text-fu-13 font-semibold leading-5 text-fu-text-2" : "flex h-7 flex-none items-center px-3 text-fu-13 font-semibold text-fu-text-2"
  const allLabel = mobile ? "px-3 pb-2 pt-2 text-fu-13 font-semibold leading-5 text-fu-text-2" : "flex h-9 flex-none items-end px-3 pb-2 text-fu-13 font-semibold text-fu-text-2"
  const statusCls = cn("h-40 flex-none px-8", mobile ? "text-fu-15 leading-[22px]" : "text-fu-14")
  const yourCount = m.yourRows.length
  return (
    <div
      id={listId}
      role="listbox"
      aria-label="Tokens"
      className={cn("flex min-h-0 flex-1 flex-col overflow-y-auto", mobile ? "fu-no-scrollbar px-2 pb-[calc(16px_+_max(34px,env(safe-area-inset-bottom)))]" : "px-2 pb-2")}
    >
      {before}
      {yourCount > 0 && (
        <div role="group" aria-label="Your tokens" className={cn("flex flex-none flex-col", mobile && "pb-2")}>
          <span aria-hidden="true" className={label}>
            Your tokens
          </span>
          {m.yourRows.map((r, i) => (
            <TokenRowView key={r.token.address} r={r} i={i} listId={listId} m={m} mobile={mobile} />
          ))}
        </div>
      )}
      {m.allRows.length > 0 && (
        <div role="group" aria-label="All tokens" className={cn("flex flex-none flex-col", mobile && "pb-2")}>
          <span aria-hidden="true" className={allLabel}>
            All tokens
          </span>
          {m.allRows.map((r, i) => (
            <TokenRowView key={r.token.address} r={r} i={yourCount + i} listId={listId} m={m} mobile={mobile} />
          ))}
        </div>
      )}
      {m.allLoading && (
        <div role="status" aria-busy="true" aria-label="Loading tokens" className="flex flex-none flex-col">
          {m.allRows.length === 0 && (
            <span aria-hidden="true" className={allLabel}>
              All tokens
            </span>
          )}
          {[0, 1, 2, 3].map((k) => (
            <RowSkeleton key={k} mobile={mobile} />
          ))}
        </div>
      )}
      {m.searching && <ListStatus className={statusCls} text="Searching" searching />}
      {m.allError && (
        <ListStatus
          className={statusCls}
          text="Couldn't load markets"
          action={
            <Button size="sm" variant="secondary" onClick={m.retry}>
              Try again
            </Button>
          }
        />
      )}
      {m.empty && <ListStatus className={statusCls} text={m.emptyText} />}
    </div>
  )
}

function Legend({ m, mobile }: { m: Model; mobile?: boolean }) {
  const id = useId()
  return (
    <div className={mobile ? "rounded-fu-panel py-1 pl-4 pr-2" : "rounded-fu-block pl-4 pr-1"}>
      <button
        type="button"
        onClick={m.toggleLegend}
        aria-expanded={m.legendOpen}
        aria-controls={id}
        className={cn(
          "flex w-full cursor-pointer items-center justify-between rounded-fu-pill border-0 bg-transparent p-0 font-semibold text-fu-text",
          mobile ? "h-11 text-fu-15" : "h-10 text-fu-14"
        )}
      >
        <span className="flex items-center gap-2">
          <IconInfo size={mobile ? 18 : 16} />
          What do the badges mean?
        </span>
        <span className={cn("flex items-center justify-center text-fu-text-2 transition-transform motion-reduce:transition-none", mobile ? "h-9 w-9" : "h-8 w-8", m.legendOpen && "rotate-180")}>
          <IconChevronDown size={16} />
        </span>
      </button>
      {m.legendOpen && (
        <dl id={id} className={cn("m-0 flex flex-col gap-2", mobile ? "pb-3 pt-1 text-fu-14" : "pb-3 text-fu-13 leading-5")}>
          {LEGEND.map((g) => (
            <div key={g.kind} className="flex items-center gap-3">
              <dt className="flex-none">
                <Badge kind={g.kind} className={cn(mobile ? "w-24" : "h-5 w-[92px] text-fu-12 [&>svg]:h-3 [&>svg]:w-3")} />
              </dt>
              <dd className="m-0 text-fu-text-2">{g.text}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------------------------------------------
// Desktop dialog (N-Trade-TokenSelect)
// ---------------------------------------------------------------------------------------------------------------
function TokenDialog({ m }: { m: Model }) {
  const listId = useId()
  const descId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const active = m.keys.active
  return (
    <DialogPrimitive.Root open onOpenChange={(o) => !o && m.close()}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className={cn(layerClass, "fu-overlay fixed inset-0 z-fu-top bg-fu-scrim-dialog")} />
        <div className={cn(layerClass, "pointer-events-none fixed inset-0 z-fu-top-2 flex items-center justify-center p-4")}>
          <DialogPrimitive.Content
            aria-describedby={descId}
            onOpenAutoFocus={(e) => {
              e.preventDefault()
              inputRef.current?.focus()
            }}
            className="fu-dialog pointer-events-auto flex max-h-full w-[440px] max-w-full flex-col overflow-hidden rounded-fu-panel bg-fu-panel text-fu-text shadow-fu-dialog outline-none"
            style={{ height: 640 }}
          >
            <div className="flex h-16 flex-none items-center justify-between gap-2 pl-6 pr-3">
              <DialogPrimitive.Title className="m-0 text-fu-20 font-bold text-fu-text">Select token</DialogPrimitive.Title>
              <DialogPrimitive.Close asChild>
                <IconButton aria-label="Close" size={40} tone="chip">
                  <IconClose size={20} />
                </IconButton>
              </DialogPrimitive.Close>
            </div>
            <VisuallyHidden.Root>
              <DialogPrimitive.Description id={descId}>{SIDE_TEXT[m.side]}</DialogPrimitive.Description>
            </VisuallyHidden.Root>
            <div className="flex-none px-4 pb-3">
              <SelectSearch
                size="dialog"
                clearable
                value={m.query}
                onValueChange={m.setQuery}
                placeholder="Search name or paste address"
                paste
                inputRef={inputRef}
                onKeyDown={m.keys.onKeyDown}
                controls={listId}
                activeDescendant={active >= 0 ? rowId(listId, active) : undefined}
              />
            </div>
            {!m.hasQuery && m.recent.length > 0 && (
              <div role="group" aria-label="Recent tokens" className="flex flex-none flex-wrap gap-1 px-4 pb-3">
                {m.recent.map((c) => (
                  <RecentChip key={c.address} address={c.address} token={c.token} onPick={m.pick} />
                ))}
              </div>
            )}
            <TokenList m={m} listId={listId} />
            <div className="flex-none px-4 pt-2">
              <Legend m={m} />
            </div>
            <KeyHints className="h-10" />
          </DialogPrimitive.Content>
        </div>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}

// ---------------------------------------------------------------------------------------------------------------
// Mobile sheet (G-TokenSelect-Mobile)
// ---------------------------------------------------------------------------------------------------------------
function TokenSheet({ m }: { m: Model }) {
  const listId = useId()
  const recentId = useId()
  const active = m.keys.active
  const recent =
    !m.hasQuery && m.recent.length > 0 ? (
      <div className="flex flex-none flex-col gap-2 px-2 pb-4">
        <span id={recentId} className="px-1 text-fu-13 font-semibold leading-5 text-fu-text-2">
          Recent
        </span>
        <div role="group" aria-labelledby={recentId} className="fu-no-scrollbar fu-row-mask -mx-2 flex gap-2 overflow-x-auto px-2">
          {m.recent.map((c) => (
            <RecentChip key={c.address} mobile address={c.address} token={c.token} onPick={m.pick} />
          ))}
        </div>
      </div>
    ) : null
  return (
    <Sheet open onOpenChange={(o) => !o && m.close()} title="Select token" tall className="h-[calc(100dvh-56px)]" header={<SheetHeader title="Select token" />}>
      {/* The list runs to the bottom edge of the sheet: the wrapper cancels the sheet's 34px home-indicator padding and the list
          scrolls that room in at its end, so no row is cut off above an empty strip. */}
      <div className="-mx-4 -mt-2 flex min-h-0 flex-1 flex-col" style={{ marginBottom: "calc(-1 * max(34px, env(safe-area-inset-bottom)))" }}>
        <div className="flex-none px-4 pb-3 pt-2">
          <SelectSearch
            size="sheet"
            clearable
            value={m.query}
            onValueChange={m.setQuery}
            placeholder="Search name or paste address"
            paste
            onKeyDown={m.keys.onKeyDown}
            controls={listId}
            activeDescendant={active >= 0 ? rowId(listId, active) : undefined}
          />
        </div>
        {/* No "What do the badges mean?" row on mobile (owner, 28 Nov): the list runs to the bottom of the sheet. */}
        <TokenList m={m} listId={listId} mobile before={recent} />
      </div>
    </Sheet>
  )
}

// ---------------------------------------------------------------------------------------------------------------
// Overlay
// ---------------------------------------------------------------------------------------------------------------
/** Token select (`overlays.open("tokenSelect", { side, selected, exclude, onSelect })`). Calls `onSelect` once, then closes. */
export function TokenSelectOverlay(props: Partial<TokenSelectOverlayProps>) {
  const m = useTokenSelect(props)
  const desktop = useIsDesktop()
  return desktop ? <TokenDialog m={m} /> : <TokenSheet m={m} />
}
