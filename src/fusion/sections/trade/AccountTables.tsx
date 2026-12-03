"use client"

/**
 * Account tables: Balances, Lending (N-Lend-Positions), Open orders and History. Desktop is the 180px panel under the chart (12px top, 4px bottom, so two 40px rows fit); on
 * mobile it is the "Tables" section. The tab and the History sub tab live in the URL (`?tab=`, `?hsub=`), so a link opens the table.
 * Open orders and History belong to the limit unit (`OpenOrdersTable`, `OrderHistoryTable`). Open orders hides when the limit service is
 * off. History lists the market orders and fills of the portfolio service in mock mode.
 * "No balances yet" and "No lending activity" are the empty states. A value with no data is the dash.
 */
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react"

import {
  getMode,
  isEnabled,
  useFaucetAvailability,
  useIdentity,
  useLendPosition,
  usePortfolioBalances,
  type BalanceRow,
  type LendPosition,
  type PairRef,
  type ReserveBalance,
} from "@/fusion/data"
import { cn } from "@/fusion/lib/cn"
import { MISSING, formatAmount, formatPct, formatPrice, formatUsd } from "@/fusion/lib/format"
import { hfTier, formatHf } from "@/fusion/lib/hf"
import { NATIVE_ADDRESS } from "@/fusion/lib/constants"
import { TABBAR_SPACE, tradePath } from "@/fusion/shell/routes"
import { openDeposit, openLogin, openWithdraw } from "@/fusion/state/overlays"
import { Button, DimNumber, IconButton, IconRefreshSmall, Segmented, Skeleton, TokenIcon } from "@/fusion/ui"
import type { Address } from "@/fusion/data/types"

import { InOrdersNote } from "../limit/funds"
import { useRefreshOrders } from "../limit/hooks"
import { OpenOrdersTable, OrderHistoryTable } from "../limit/tables"
import { useNetwork } from "@/fusion/data"
import { wmonAddress } from "./lib"

export type AccountTab = "balances" | "lending" | "open" | "history"
export type HistorySubTab = "orders" | "fills"

/**
 * The tab and the History sub tab. The URL (`?tab=`, `?hsub=`) sets them on entry, and every change writes back with
 * `history.replaceState`, so a tab switch needs no server round trip. A hidden tab falls back to Balances.
 * `defaultTab` is the tab without `?tab=`: Balances on Trade, Lending on the Lend market page.
 */
export function useAccountTab(defaultTab: AccountTab = "balances"): { tab: AccountTab; hsub: HistorySubTab; setTab: (t: AccountTab) => void; setHsub: (s: HistorySubTab) => void; limitOn: boolean; historyOn: boolean } {
  const params = useSearchParams()
  const limitOn = isEnabled("limit")
  const historyOn = getMode("portfolio") === "mock"
  const urlTab = params.get("tab")
  const urlHsub = params.get("hsub")
  const parse = (raw: string | null): AccountTab => (raw === "lending" || raw === "open" || raw === "history" || raw === "balances" ? raw : defaultTab)
  const [tabState, setTabState] = useState<AccountTab>(() => parse(urlTab))
  const [hsub, setHsubState] = useState<HistorySubTab>(urlHsub === "fills" ? "fills" : "orders")
  // A new link (another `?tab=`) wins over the local choice. The value this hook wrote itself is not a new link: skip its echo.
  const writtenTab = useRef<string | null>(urlTab)
  const writtenHsub = useRef<string | null>(urlHsub)
  useEffect(() => {
    if (urlTab === writtenTab.current) return
    writtenTab.current = urlTab
    setTabState(parse(urlTab))
  }, [urlTab])
  useEffect(() => {
    if (urlHsub === writtenHsub.current) return
    writtenHsub.current = urlHsub
    setHsubState(urlHsub === "fills" ? "fills" : "orders")
  }, [urlHsub])
  const hiddenTab = (tabState === "open" && !limitOn) || (tabState === "history" && !historyOn)
  const tab: AccountTab = hiddenTab ? "balances" : tabState
  const write = useCallback((patch: Record<string, string | null>) => {
    const next = new URLSearchParams(window.location.search)
    for (const [k, v] of Object.entries(patch)) {
      if (v === null) next.delete(k)
      else next.set(k, v)
      if (k === "tab") writtenTab.current = v
      if (k === "hsub") writtenHsub.current = v
    }
    const qs = next.toString()
    // `null` as the state: the Next router syncs `useSearchParams()` only for a state that is not its own (see markets/params.ts).
    window.history.replaceState(null, "", qs ? `${window.location.pathname}?${qs}` : window.location.pathname)
  }, [])
  return {
    tab,
    hsub,
    limitOn,
    historyOn,
    setTab: (t) => {
      setTabState(t)
      write({ tab: t === defaultTab ? null : t, hsub: t === "history" && hsub === "fills" ? "fills" : null })
    },
    setHsub: (s) => {
      setHsubState(s)
      write({ hsub: s === "orders" ? null : s })
    },
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Data
// ---------------------------------------------------------------------------------------------------------------
function useBalanceRows() {
  const q = usePortfolioBalances()
  const { status } = useIdentity()
  const rows = (q.data?.rows ?? []).filter((r) => Number(r.balance) > 0)
  const loading = status === "loading" || (q.isPending && q.fetchStatus !== "idle")
  return { q, rows, loading, loggedOut: status !== "loggedIn" && status !== "loading" }
}

interface LendLine {
  key: string
  symbol: string
  logoUrl: string | null
  kind: "Supplied" | "Borrowed"
  amount: string
  value: string
  apy: number
  mode: string
  action: "Withdraw" | "Repay"
  href: string
}

function lendLines(position: LendPosition | undefined): LendLine[] {
  const out: LendLine[] = []
  for (const r of position?.reserves ?? ([] as ReserveBalance[])) {
    if (Number(r.supplied) > 0) {
      out.push({
        key: `s-${r.symbol}`,
        symbol: r.symbol,
        logoUrl: null,
        kind: "Supplied",
        amount: r.supplied,
        value: r.suppliedUsd,
        apy: r.supplyApy,
        mode: r.collateral === "on" ? "Collateral on" : r.collateral === "off" ? "Collateral off" : "",
        action: "Withdraw",
        href: `/lend/${r.symbol}?action=withdraw`,
      })
    }
    if (Number(r.borrowed) > 0) {
      out.push({
        key: `b-${r.symbol}`,
        symbol: r.symbol,
        logoUrl: null,
        kind: "Borrowed",
        amount: r.borrowed,
        value: r.borrowedUsd,
        apy: r.borrowApy,
        mode: "Variable rate",
        action: "Repay",
        href: `/lend/${r.symbol}?action=repay`,
      })
    }
  }
  return out
}

function useTradeAction() {
  const router = useRouter()
  const network = useNetwork()
  return (address: Address) => {
    const base = address.toLowerCase() === NATIVE_ADDRESS.toLowerCase() ? wmonAddress(network) : address
    router.push(tradePath(base))
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Pieces
// ---------------------------------------------------------------------------------------------------------------
/**
 * "No balances yet" with Deposit and Get test tokens. Shared by the Balances table and the Lite swap card (N-Trade-EmptyWallet).
 * Deposit is the one amber button here. A visitor with no session sees `LoggedOutPanel` instead of the tabs, so the ticket's
 * "Log in to trade" stays the only amber button of the view.
 */
export function EmptyWalletNote({ layout }: { layout: "desktop" | "mobile" }) {
  const mobile = layout === "mobile"
  return (
    <div className={cn("flex items-center justify-center", mobile ? "flex-col gap-4 px-2 pb-3 pt-5 text-center" : "min-h-0 flex-1 gap-4")}>
      <span className={cn("font-bold", mobile ? "text-fu-15 leading-5" : "text-fu-14")}>No balances yet</span>
      <EmptyWalletButtons mobile={mobile} />
    </div>
  )
}

/** Deposit (the one amber button) and Get test tokens (hidden when the faucet is off). */
function EmptyWalletButtons({ mobile }: { mobile: boolean }) {
  const faucet = useFaucetAvailability().enabled
  return (
    <div className="flex items-center gap-2">
      <Button variant="primary" size="md" className={mobile ? "h-11 px-6 text-fu-15" : "px-5"} onClick={() => openDeposit()}>
        Deposit
      </Button>
      {faucet && (
        <Button asChild variant="secondary" size="md" className={mobile ? "h-11 px-5 text-fu-15 font-semibold" : "px-5 font-semibold"}>
          <Link href="/faucet">Get test tokens</Link>
        </Button>
      )}
    </div>
  )
}

/**
 * The empty wallet note under the Lite swap card (N-Trade-EmptyWallet: "In Lite, the same note shows under the swap card"). It shows only
 * for a session with a loaded wallet that holds nothing. A visitor with no session, a loading wallet and a wallet error show nothing.
 */
export function LiteEmptyWallet({ layout }: { layout: "desktop" | "mobile" }) {
  const { q, rows, loading, loggedOut } = useBalanceRows()
  if (loggedOut || loading || (q.isError && !q.data) || !q.data || rows.length > 0) return null
  const mobile = layout === "mobile"
  return (
    <section aria-label="Empty wallet" className={cn("flex flex-none flex-col rounded-fu-panel bg-fu-panel", mobile ? "mx-4 mt-2" : "w-[440px] max-w-full gap-4 p-6")}>
      {mobile ? (
        <EmptyWalletNote layout="mobile" />
      ) : (
        <>
          <span className="text-fu-15 font-bold leading-5">No balances yet</span>
          <EmptyWalletButtons mobile={false} />
        </>
      )}
    </section>
  )
}

function WalletGlyph({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 7h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM4 7V6a2 2 0 0 1 2-2h10M16 13.5h.01" />
    </svg>
  )
}

/**
 * The account area of a visitor with no session (N-Global-LoggedOut, N-Global-LoggedOut-Mobile): one block in place of the tabs.
 * Desktop has no button, because the ticket's "Log in to trade" is the amber button of the view. The mobile Tables section has no
 * other amber button, so it carries "Log in or sign up".
 */
function LoggedOutPanel({ layout }: { layout: "desktop" | "mobile" }) {
  const mobile = layout === "mobile"
  return (
    <div className={cn("flex items-center", mobile ? "min-h-0 flex-1 flex-col justify-center gap-5 px-2 text-center" : "justify-center gap-4")}>
      <span aria-hidden="true" className={cn("flex flex-none items-center justify-center rounded-fu-round text-fu-text", mobile ? "h-14 w-14" : "h-12 w-12")}>
        <WalletGlyph size={mobile ? 24 : 22} />
      </span>
      <div className={cn("flex flex-col", mobile ? "gap-2" : "gap-0.5")}>
        <h2 className={cn("m-0", mobile ? "text-[22px] font-bold leading-7 tracking-[-0.01em]" : "text-fu-16 font-semibold leading-6")}>Log in to see balances and orders</h2>
        <p className={cn("m-0 text-fu-text-2", mobile ? "text-fu-15 leading-5" : "text-fu-14 leading-5")}>Your balances, open orders and lending positions show here.</p>
      </div>
      {mobile && (
        <Button variant="primary" className="h-[52px] self-stretch text-fu-17 font-extrabold" onClick={() => openLogin({ reason: "other" })}>
          Log in or sign up
        </Button>
      )}
    </div>
  )
}

function ListError({ text, onRetry }: { text: string; onRetry: () => void }) {
  return (
    <div role="alert" className="flex min-h-0 flex-1 items-center justify-center gap-4 text-fu-14">
      <span className="font-semibold">{text}</span>
      <Button variant="secondary" size="xs" onClick={onRetry}>
        Try again
      </Button>
    </div>
  )
}

const BAL_COLS = "minmax(140px,1.6fr) 1fr 1fr 188px"
const LEND_COLS = "minmax(150px,1.6fr) 1fr 1fr 0.7fr 1fr 112px"

function HeaderRow({ cols, labels }: { cols: string; labels: Array<{ text: string; right?: boolean }> }) {
  return (
    <div className="grid h-9 flex-none items-center gap-x-4 rounded-[10px] bg-[color:var(--fu-table-head,var(--panel))] px-2 text-fu-13 text-fu-text-2" style={{ gridTemplateColumns: cols }}>
      {labels.map((l, i) => (
        <span key={i} className={cn(l.right && "text-right")}>
          {l.text}
        </span>
      ))}
    </div>
  )
}

const ROW = "grid h-10 flex-none items-center gap-x-4 rounded-fu-sm px-2 hover:bg-fu-chip"
const ACTION = "flex h-7 items-center rounded-fu-pill border-0 bg-fu-chip px-3 text-fu-13 font-semibold text-fu-text hover:bg-fu-hover"

function SkeletonRows({ cols, label }: { cols: string; label: string }) {
  return (
    <div role="status" aria-busy="true" aria-label={label} className="flex min-h-0 flex-1 flex-col">
      {[0, 1].map((i) => (
        <div key={i} className="grid h-10 flex-none items-center gap-x-4 px-2" style={{ gridTemplateColumns: cols }}>
          <div className="flex items-center gap-3">
            <Skeleton circle w={28} faint />
            <Skeleton w={64} h={8} faint />
          </div>
          <Skeleton w={64} h={8} faint className="justify-self-end" />
          <Skeleton w={56} h={8} faint className="justify-self-end" />
          <span />
        </div>
      ))}
    </div>
  )
}

function BalancesDesktop() {
  const { q, rows, loading } = useBalanceRows()
  const trade = useTradeAction()
  if (loading) {
    return (
      <>
        <HeaderRow cols={BAL_COLS} labels={[{ text: "Asset" }, { text: "Balance", right: true }, { text: "Value", right: true }, { text: "" }]} />
        <SkeletonRows cols={BAL_COLS} label="Loading balances" />
      </>
    )
  }
  if (q.isError && !q.data) return <ListError text="Couldn’t load balances." onRetry={() => void q.refetch()} />
  if (rows.length === 0) return <EmptyWalletNote layout="desktop" />
  return (
    <>
      <HeaderRow cols={BAL_COLS} labels={[{ text: "Asset" }, { text: "Balance", right: true }, { text: "Value", right: true }, { text: "" }]} />
      <div role="table" aria-label="Balances" className="flex min-h-0 flex-1 flex-col overflow-y-auto">
        {rows.map((r) => (
          <BalanceRowDesktop key={r.token.address} row={r} onTrade={() => trade(r.token.address)} />
        ))}
      </div>
    </>
  )
}

function BalanceRowDesktop({ row, onTrade }: { row: BalanceRow; onTrade: () => void }) {
  const inOrders = Number(row.inOrders) > 0
  return (
    <div role="row" className={ROW} style={{ gridTemplateColumns: BAL_COLS }}>
      <div className="flex min-w-0 items-center gap-3">
        <TokenIcon src={row.token.logoUrl} symbol={row.token.symbol} size={28} />
        <span className="font-bold">{row.token.symbol}</span>
        <span className="truncate text-fu-13 text-fu-text-2">{row.token.name}</span>
      </div>
      <div className="flex min-w-0 flex-col items-end justify-center">
        <span className="whitespace-nowrap font-semibold leading-[18px]">
          <DimNumber text={formatAmount(row.balance, { minDecimals: 2, maxDecimals: 6 })} />
        </span>
        {inOrders && <InOrdersNote amount={row.inOrders} className="leading-4" />}
      </div>
      <div className="text-right">{row.usd != null ? formatUsd(row.usd) : MISSING}</div>
      <div className="flex justify-end gap-1">
        <button type="button" aria-label={`Trade ${row.token.symbol}`} onClick={onTrade} className={ACTION}>
          Trade
        </button>
        <button type="button" aria-label={`Withdraw ${row.token.symbol}`} onClick={() => openWithdraw({ token: row.token.address })} className={ACTION}>
          Withdraw
        </button>
      </div>
    </div>
  )
}

function LendingDesktop() {
  const q = useLendPosition()
  const lines = lendLines(q.data)
  if (q.isPending && q.fetchStatus !== "idle") {
    return (
      <>
        <HeaderRow cols={LEND_COLS} labels={[{ text: "Asset" }, { text: "Amount", right: true }, { text: "Value", right: true }, { text: "APY", right: true }, { text: "" }, { text: "" }]} />
        <SkeletonRows cols={LEND_COLS} label="Loading lending positions" />
      </>
    )
  }
  if (q.isError && !q.data) return <ListError text="Couldn’t load lending positions." onRetry={() => void q.refetch()} />
  if (lines.length === 0) {
    return (
      <div className="flex min-h-0 flex-1 items-center justify-center gap-6">
        <span className="flex flex-col gap-0.5">
          <span className="font-bold">No lending activity</span>
          <span className="text-fu-13 text-fu-text-2">Assets you supply or borrow will appear here.</span>
        </span>
        <Button asChild variant="secondary" size="sm" className="font-semibold">
          <Link href="/lend">Go to Lending</Link>
        </Button>
      </div>
    )
  }
  return (
    <>
      <HeaderRow cols={LEND_COLS} labels={[{ text: "Asset" }, { text: "Amount", right: true }, { text: "Value", right: true }, { text: "APY", right: true }, { text: "" }, { text: "" }]} />
      <div role="table" aria-label="Lending" className="flex min-h-0 flex-1 flex-col overflow-y-auto">
        {lines.map((l) => (
          <div key={l.key} role="row" className={ROW} style={{ gridTemplateColumns: LEND_COLS }}>
            <div className="flex min-w-0 items-center gap-3">
              <TokenIcon src={l.logoUrl} symbol={l.symbol} size={28} />
              <span className="font-bold">{l.symbol}</span>
              <span className="whitespace-nowrap text-fu-13 text-fu-text-2">{l.kind}</span>
            </div>
            <div className="text-right font-semibold">{formatAmount(l.amount, { minDecimals: 2, maxDecimals: 6 })}</div>
            <div className="text-right">{formatUsd(l.value)}</div>
            <div className="text-right">{formatPct(l.apy, { sign: false })}</div>
            <div className="text-right text-fu-13 text-fu-text-2">{l.mode}</div>
            <div className="flex justify-end">
              <Link href={l.href} className={ACTION}>
                {l.action}
              </Link>
            </div>
          </div>
        ))}
      </div>
    </>
  )
}

/** "Can borrow $87.50 · Health factor 2.00" in the tab row of the Lending tab. */
function LendSummary() {
  const q = useLendPosition()
  if (!q.data || lendLines(q.data).length === 0) return null
  const t = hfTier(q.data.healthFactor)
  return (
    <span className="flex flex-none items-center gap-1 whitespace-nowrap text-fu-13 text-fu-text-2">
      Can borrow <span className="font-semibold text-fu-text">{formatUsd(q.data.canBorrow)}</span>
      <span className="px-1">·</span>
      Health factor{" "}
      <span className="font-semibold" style={{ color: t.color }}>
        {formatHf(q.data.healthFactor)}
      </span>
    </span>
  )
}

// ---------------------------------------------------------------------------------------------------------------
// Desktop panel
// ---------------------------------------------------------------------------------------------------------------
/** `defaultTab`: the tab without `?tab=` in the URL. The Lend market page passes "lending". */
export function AccountPanelDesktop({ pair, defaultTab = "balances" }: { pair?: PairRef; defaultTab?: AccountTab } = {}) {
  const { tab, hsub, setTab, setHsub, limitOn, historyOn } = useAccountTab(defaultTab)
  const { status } = useIdentity()
  const balances = usePortfolioBalances()
  const lend = useLendPosition()
  const refreshOrders = useRefreshOrders()
  const items: Array<{ value: AccountTab; label: string }> = [
    { value: "balances", label: "Balances" },
    { value: "lending", label: "Lending" },
    ...(limitOn ? ([{ value: "open", label: "Open orders" }] as const) : []),
    ...(historyOn ? ([{ value: "history", label: "History" }] as const) : []),
  ]
  const refresh = () => {
    if (tab === "balances") void balances.refetch()
    else if (tab === "lending") void lend.refetch()
    else refreshOrders()
  }
  if (status !== "loggedIn" && status !== "loading") {
    return (
      <section aria-label="Account" className="flex h-[180px] flex-none flex-col justify-center rounded-fu-panel bg-fu-panel px-4 py-3">
        <LoggedOutPanel layout="desktop" />
      </section>
    )
  }
  return (
    <section aria-label="Account" className="flex h-[180px] flex-none flex-col gap-2 rounded-fu-panel bg-fu-panel px-4 pb-1 pt-3">
      <div className="flex h-8 flex-none items-center gap-2">
        <div className="fu-no-scrollbar min-w-0 flex-1 overflow-x-auto">
          <div role="group" aria-label="Account tables" className="flex w-max items-center gap-1">
            {items.map((t) => (
              <button
                key={t.value}
                type="button"
                aria-pressed={tab === t.value}
                onClick={() => setTab(t.value)}
                className={cn(
                  "h-8 whitespace-nowrap rounded-fu-pill border-0 px-4 text-fu-14 font-semibold",
                  tab === t.value ? "bg-fu-hover text-fu-text" : "bg-transparent text-fu-text-2 hover:bg-fu-chip hover:text-fu-text"
                )}
              >
                {t.label}
              </button>
            ))}
            {tab === "history" && (
              <>
                <span aria-hidden="true" className="mx-1 h-4 w-px flex-none bg-fu-line-strong" />
                <Segmented
                  size="sm"
                  aria-label="History view"
                  value={hsub}
                  onValueChange={setHsub}
                  options={[
                    { value: "orders", label: "Orders" },
                    { value: "fills", label: "Fills" },
                  ]}
                  itemClassName="h-7 px-3 text-fu-13"
                />
              </>
            )}
          </div>
        </div>
        {tab === "lending" && <LendSummary />}
        <IconButton aria-label={tab === "balances" || tab === "lending" ? "Refresh balances" : "Refresh orders"} size={32} onClick={refresh}>
          <IconRefreshSmall size={18} />
        </IconButton>
      </div>
      {tab === "balances" && <BalancesDesktop />}
      {tab === "lending" && <LendingDesktop />}
      {tab === "open" && <OpenOrdersTable layout="desktop" pair={pair} />}
      {tab === "history" && <OrderHistoryTable layout="desktop" sub={hsub} pair={pair} />}
    </section>
  )
}

// ---------------------------------------------------------------------------------------------------------------
// Mobile section
// ---------------------------------------------------------------------------------------------------------------
function CardTitle({ title, onRefresh, children }: { title: string; onRefresh?: () => void; children?: ReactNode }) {
  return (
    <div className="flex h-11 flex-none items-center justify-between">
      <span className="text-fu-15 font-bold">{title}</span>
      {children ??
        (onRefresh && (
          <IconButton aria-label="Refresh" size={44} tone="chip" onClick={onRefresh}>
            <IconRefreshSmall size={20} />
          </IconButton>
        ))}
    </div>
  )
}

function SendIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M21 4L3 11l6 2.2L11 20l3.2-4.2L19 19z" />
      <path d="M9 13.2L21 4" />
    </svg>
  )
}

const M_CHIP = "flex h-11 items-center justify-center rounded-fu-pill border-0 bg-fu-chip text-fu-text hover:bg-fu-hover"

function BalancesMobile() {
  const { q, rows, loading } = useBalanceRows()
  const trade = useTradeAction()
  if (loading) {
    // N-Trade-Loading-Mobile: two skeleton rows in the card, with no title row.
    return (
      <section aria-label="Balances" className="flex flex-none flex-col rounded-fu-panel bg-fu-panel px-4 pb-6 pt-2">
        <div role="status" aria-busy="true" aria-label="Loading balances" className="flex flex-col">
          {[0, 1].map((i) => (
            <div key={i} className="flex h-16 items-center gap-3">
              <Skeleton circle w={40} faint />
              <div className="flex flex-1 flex-col gap-2">
                <Skeleton w={64} h={8} faint />
                <Skeleton w={54} h={8} faint />
              </div>
              <div className="flex flex-col items-end gap-2">
                <Skeleton w={80} h={8} faint />
                <Skeleton w={48} h={8} faint />
              </div>
            </div>
          ))}
        </div>
      </section>
    )
  }
  return (
    <section aria-label="Balances" className="flex flex-none flex-col rounded-fu-panel bg-fu-panel px-4 pb-3 pt-1">
      <CardTitle title="Balances" onRefresh={() => void q.refetch()} />
      {q.isError && !q.data ? (
        <div role="alert" className="flex items-center justify-between gap-3 py-4 text-fu-14">
          <span className="font-semibold">Couldn’t load balances.</span>
          <Button variant="secondary" size="sm" onClick={() => void q.refetch()}>
            Try again
          </Button>
        </div>
      ) : rows.length === 0 ? (
        <EmptyWalletNote layout="mobile" />
      ) : (
        <>
          <div className="-mx-2 flex h-9 items-center justify-between rounded-[10px] bg-[color:var(--fu-table-head,var(--panel))] px-2 text-fu-13 text-fu-text-2">
            <span>Asset</span>
            <span className="mr-[130px]">Balance</span>
          </div>
          {rows.map((r) => (
            <div key={r.token.address} className="flex h-[72px] items-center gap-3">
              <TokenIcon src={r.token.logoUrl} symbol={r.token.symbol} size={40} />
              <div className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-fu-16 font-bold leading-5">{r.token.symbol}</span>
                <span className="text-fu-13 leading-4 text-fu-text-2">{r.price ? formatPrice(r.price).text : MISSING}</span>
              </div>
              <div className="flex flex-col items-end">
                <span className="whitespace-nowrap text-fu-16 font-semibold leading-5">
                  <DimNumber text={formatAmount(r.balance, { minDecimals: 2, maxDecimals: 6 })} />
                </span>
                <span className="text-fu-13 leading-4 text-fu-text-2">{r.usd != null ? formatUsd(r.usd) : MISSING}</span>
                {Number(r.inOrders) > 0 && <InOrdersNote amount={r.inOrders} className="leading-4" />}
              </div>
              <div className="flex flex-none gap-1">
                <button type="button" aria-label={`Trade ${r.token.symbol}`} onClick={() => trade(r.token.address)} className={cn(M_CHIP, "px-4 text-fu-14 font-semibold")}>
                  Trade
                </button>
                <button type="button" aria-label={`Withdraw ${r.token.symbol}`} onClick={() => openWithdraw({ token: r.token.address })} className={cn(M_CHIP, "w-11")}>
                  <SendIcon />
                </button>
              </div>
            </div>
          ))}
        </>
      )}
    </section>
  )
}

function LendingMobile() {
  const q = useLendPosition()
  const lines = lendLines(q.data)
  const t = hfTier(q.data?.healthFactor)
  const loading = q.isPending && q.fetchStatus !== "idle"
  return (
    <section aria-label="Lending" className="flex flex-none flex-col rounded-fu-panel bg-fu-panel px-4 pb-3 pt-1">
      <CardTitle title="Lending" onRefresh={() => void q.refetch()} />
      {loading ? (
        <div role="status" aria-busy="true" aria-label="Loading" className="flex flex-col gap-2 py-2">
          <Skeleton w="100%" h={56} className="rounded-fu-block" />
          <Skeleton w="100%" h={56} className="rounded-fu-block" faint />
        </div>
      ) : q.isError && !q.data ? (
        <div role="alert" className="flex items-center justify-between gap-3 py-4 text-fu-14">
          <span className="font-semibold">Couldn’t load lending positions.</span>
          <Button variant="secondary" size="sm" onClick={() => void q.refetch()}>
            Try again
          </Button>
        </div>
      ) : lines.length === 0 ? (
        <div className="flex flex-col items-center gap-4 px-2 pb-3 pt-5 text-center">
          <div className="flex flex-col gap-1">
            <span className="text-fu-15 font-bold leading-5">No lending activity</span>
            <span className="text-fu-13 leading-[18px] text-fu-text-2">Assets you supply or borrow will appear here.</span>
          </div>
          <Button asChild variant="secondary" size="lg" className="font-semibold">
            <Link href="/lend">Go to Lending</Link>
          </Button>
        </div>
      ) : (
        <>
          <div className="mt-1 grid grid-cols-2 gap-2">
            <div className="flex h-14 flex-col justify-center rounded-fu-block px-3">
              <span className="text-fu-13 leading-4 text-fu-text-2">Can borrow</span>
              <span className="text-fu-17 font-bold">{formatUsd(q.data?.canBorrow)}</span>
            </div>
            <div className="flex h-14 flex-col justify-center rounded-fu-block px-3">
              <span className="text-fu-13 leading-4 text-fu-text-2">Health factor</span>
              <span className="text-fu-17 font-bold" style={{ color: t.color }}>
                {formatHf(q.data?.healthFactor)}
              </span>
            </div>
          </div>
          {lines.map((l, i) => (
            <div key={l.key} className="flex flex-col">
              {i > 0 && <div className="mt-3 h-px bg-fu-line" />}
              <div className="mt-1 flex h-[72px] items-center gap-3">
                <TokenIcon src={l.logoUrl} symbol={l.symbol} size={40} />
                <div className="flex min-w-0 flex-1 flex-col">
                  <span className="text-fu-16 font-bold leading-5">{l.symbol}</span>
                  <span className="text-fu-13 leading-4 text-fu-text-2">
                    {l.kind} · {formatPct(l.apy, { sign: false })} APY{l.kind === "Borrowed" ? ", variable" : ""}
                  </span>
                </div>
                <div className="flex flex-col items-end">
                  <span className="text-fu-16 font-semibold leading-5">
                    <DimNumber text={formatAmount(l.amount, { minDecimals: 2, maxDecimals: 6 })} />
                  </span>
                  <span className="text-fu-13 leading-4 text-fu-text-2">{formatUsd(l.value)}</span>
                </div>
              </div>
              <Link href={l.href} aria-label={`${l.action} ${l.symbol}`} className={cn(M_CHIP, "text-fu-15 font-semibold")}>
                {l.action}
              </Link>
            </div>
          ))}
        </>
      )}
    </section>
  )
}

/** The mobile "Tables" section: a scrolling row of table tabs and one table. */
export function TablesMobile({ pair }: { pair?: PairRef } = {}) {
  const { tab, hsub, setTab, setHsub, limitOn, historyOn } = useAccountTab()
  const { status } = useIdentity()
  const items: Array<{ value: AccountTab; label: string }> = [
    { value: "balances", label: "Balances" },
    { value: "lending", label: "Lending" },
    ...(limitOn ? ([{ value: "open", label: "Open orders" }] as const) : []),
    ...(historyOn ? ([{ value: "history", label: "History" }] as const) : []),
  ]
  if (status !== "loggedIn" && status !== "loading") return <LoggedOutPanel layout="mobile" />
  return (
    <div className="mt-2 flex min-h-0 flex-1 flex-col gap-2">
      <div
        role="tablist"
        aria-label="Account tables"
        className="fu-no-scrollbar fu-row-mask flex h-11 flex-none gap-1 overflow-x-auto"
      >
        {items.map((t) => (
          <button
            key={t.value}
            type="button"
            role="tab"
            aria-selected={tab === t.value}
            onClick={() => setTab(t.value)}
            className={cn(
              "h-11 flex-none rounded-fu-pill border-0 px-3 text-fu-14 font-semibold",
              tab === t.value ? "bg-fu-hover text-fu-text" : "bg-fu-chip text-fu-text-2 hover:bg-fu-hover"
            )}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div className="fu-no-scrollbar flex min-h-0 flex-1 flex-col overflow-y-auto" style={{ paddingBottom: TABBAR_SPACE }}>
        {tab === "balances" && <BalancesMobile />}
        {tab === "lending" && <LendingMobile />}
        {tab === "open" && <OpenOrdersTable layout="mobile" pair={pair} />}
        {tab === "history" && <OrderHistoryTable layout="mobile" sub={hsub} onSubChange={setHsub} pair={pair} />}
      </div>
    </div>
  )
}
