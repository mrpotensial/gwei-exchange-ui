"use client"

/**
 * `/portfolio`: the wallet page. Boards: G-Portfolio, G-Portfolio-Mobile, N-Portfolio-Empty, N-Portfolio-Loading, N-Portfolio-Tables
 * and their mobile boards. Read `docs/frontend/18-portfolio.md`.
 *
 * Query: `tab=balances|lending|open|fills|orders|transfers` (and `breakdown` on mobile), `wallet=deposit|withdraw` (opens the dialog once).
 * The page gates itself with `RequireSession`. Desktop and mobile are two trees: only the one for the width mounts, so the
 * limit tables and the chart never run twice.
 */
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { useCallback, useEffect, useRef, useState } from "react"

import { useHideBalances, type HistoryRange } from "@/fusion/data"
import { useIsDesktop } from "@/fusion/lib/useIsDesktop"
import { RequireSession } from "@/fusion/shell/RequireSession"
import { openDeposit, openWithdraw } from "@/fusion/state/overlays"

import { AccountTables, type ViewMode } from "./account-tables"
import { BreakdownCard, NetWorthCard, WalletCard } from "./cards"
import { HistoryCard } from "./history"
import { MobilePortfolio } from "./mobile"
import { useHoldings, useRefresh, useWalletContext } from "./use-portfolio"
import { parseSection, type SectionId } from "./util"

/** `/portfolio`. Reads `tab` and `wallet=deposit|withdraw` with `useSearchParams()`. The page gates itself with `RequireSession`. */
export function PortfolioPage() {
  return (
    <RequireSession gate="portfolio">
      <PortfolioContent />
    </RequireSession>
  )
}

function PortfolioContent() {
  const desktop = useIsDesktop()
  const router = useRouter()
  const pathname = usePathname()
  const params = useSearchParams()
  const { address, network } = useWalletContext()
  const hide = useHideBalances()
  const holdings = useHoldings()
  const refresher = useRefresh()
  const [view, setView] = useState<ViewMode>("list")
  const [range, setRange] = useState<HistoryRange>("1w")

  // The tab lives in local state so a click shows at once. The URL follows through `history.replaceState` (Next keeps
  // `useSearchParams` in step), and a change of the URL from outside (back, a link) is taken over by the effect below.
  const urlTab = params.get("tab")
  const [rawTab, setRawTab] = useState<string | null>(urlTab)
  const writtenTab = useRef<string | null>(urlTab)
  useEffect(() => {
    if (urlTab === writtenTab.current) return
    writtenTab.current = urlTab
    setRawTab(urlTab)
  }, [urlTab])
  const tab: SectionId = parseSection(rawTab, desktop)
  const setTab = useCallback((next: SectionId) => {
    const value = next === "balances" ? null : next
    writtenTab.current = value
    setRawTab(value)
    const q = new URLSearchParams(window.location.search)
    if (value === null) q.delete("tab")
    else q.set("tab", value)
    const s = q.toString()
    window.history.replaceState(null, "", s ? `${window.location.pathname}?${s}` : window.location.pathname)
  }, [])

  // `?wallet=deposit|withdraw` opens the dialog once, then the parameter goes away.
  const opened = useRef(false)
  const walletParam = params.get("wallet")
  useEffect(() => {
    if (opened.current || (walletParam !== "deposit" && walletParam !== "withdraw")) return
    opened.current = true
    if (walletParam === "deposit") openDeposit()
    else openWithdraw()
    const q = new URLSearchParams(params.toString())
    q.delete("wallet")
    const s = q.toString()
    router.replace(s ? `${pathname}?${s}` : pathname, { scroll: false })
  }, [walletParam, params, pathname, router])

  const common = {
    address,
    network,
    holdings,
    refresher,
    hidden: hide.hidden,
    onToggleHidden: hide.toggle,
    range,
    onRange: setRange,
    tab,
    onTab: setTab,
    onDeposit: () => openDeposit(),
    onWithdraw: () => openWithdraw(),
  }

  if (!desktop) {
    return (
      <>
        <h1 className="sr-only">Portfolio</h1>
        <MobilePortfolio {...common} />
      </>
    )
  }

  const status = holdings.status
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <h1 className="sr-only">Portfolio</h1>
      <WalletCard address={address} network={network} status={status} empty={holdings.empty} onDeposit={common.onDeposit} onWithdraw={common.onWithdraw} />
      <div className="flex flex-none gap-2" style={{ height: "min(352px, 44vh)" }}>
        <div className="flex w-[480px] flex-none flex-col gap-2">
          <NetWorthCard status={status} totalUsd={holdings.totalUsd} hidden={hide.hidden} onToggleHidden={hide.toggle} />
          <BreakdownCard status={status} count={holdings.tokenCount} />
        </div>
        <HistoryCard range={range} onRange={setRange} hidden={hide.hidden} status={status} />
      </div>
      <AccountTables tab={tab} onTab={setTab} view={view} onView={setView} hidden={hide.hidden} holdings={holdings} refresher={refresher} />
    </div>
  )
}
