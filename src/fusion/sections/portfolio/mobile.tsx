"use client"

/**
 * The mobile wallet page (G-Portfolio-Mobile and its state boards): header chip, net worth, change line with range chips and
 * chart, Deposit and Withdraw, section tabs and the section. Only the section list scrolls.
 */
import { type HistoryRange, type Network } from "@/fusion/data"
import { cn } from "@/fusion/lib/cn"
import { MISSING, shortAddress } from "@/fusion/lib/format"
import { TABBAR_SPACE, initialsOf } from "@/fusion/shell"
import { overlays } from "@/fusion/state/overlays"
import { IconArrowUp, IconButton, IconChevronDown, IconQr, IconSync, Skeleton } from "@/fusion/ui"

import { MobileSection, MobileTabs } from "./account-tables"
import { EyeButton, netWorthText, useCopyAddress } from "./cards"
import { MobileHistory } from "./history"
import type { Holdings, Refresher } from "./use-portfolio"
import { NETWORK_NAME, splitDecimals, type SectionId } from "./util"

export interface MobilePortfolioProps {
  address: string | null
  network: Network
  holdings: Holdings
  refresher: Refresher
  hidden: boolean
  onToggleHidden: () => void
  range: HistoryRange
  onRange: (range: HistoryRange) => void
  tab: SectionId
  onTab: (tab: SectionId) => void
  onDeposit: () => void
  onWithdraw: () => void
}

/** Deposit or Withdraw: half the page width, 48px high. The amber one follows the funds. */
function ActionButton({ label, primary, onClick, icon }: { label: string; primary: boolean; onClick: () => void; icon: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "flex h-12 min-w-0 flex-1 items-center justify-center gap-2 rounded-fu-pill border-0 text-fu-15 font-bold",
        primary ? "bg-fu-amber text-fu-ink" : "bg-fu-chip text-fu-text hover:bg-fu-hover"
      )}
    >
      {icon}
      {label}
    </button>
  )
}

export function MobilePortfolio(p: MobilePortfolioProps) {
  const { address, network, holdings, refresher, hidden } = p
  const { copied, copy } = useCopyAddress(address)
  const status = holdings.status
  const depositPrimary = status === "loaded" && holdings.empty
  const spinning = refresher.refreshing || status === "loading"
  const text = netWorthText(holdings.totalUsd, hidden)
  const { head, tail } = splitDecimals(text)

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="flex h-11 flex-none items-center justify-between gap-2">
        {status === "loading" ? (
          <div className="flex items-center gap-3">
            <Skeleton circle w={44} />
            <div className="flex flex-col gap-2">
              <Skeleton w={120} h={12} />
              <Skeleton w={88} h={10} faint />
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => overlays.open("account")}
            aria-label={`Account ${shortAddress(address)}, ${NETWORK_NAME[network]}`}
            aria-haspopup="dialog"
            className="flex min-w-0 items-center gap-3 rounded-[22px] border-0 bg-transparent p-0 text-left text-fu-text"
          >
            <span aria-hidden="true" className="flex h-11 w-11 flex-none items-center justify-center rounded-fu-round bg-fu-chip text-fu-14 font-bold">
              {initialsOf(address)}
            </span>
            <span className="flex min-w-0 flex-col">
              <span className="flex items-center gap-1 text-fu-16 font-bold leading-5">
                {shortAddress(address)}
                <IconChevronDown size={16} strokeWidth={2} className="text-fu-text-2" />
              </span>
              <span className="text-fu-13 leading-4 text-fu-text-2">{NETWORK_NAME[network]}</span>
            </span>
          </button>
        )}
        <div className="flex gap-1">
          <IconButton aria-label={copied ? "Address copied" : "Copy wallet address"} size={44} tone="chip" onClick={copy}>
            <CopyGlyph copied={copied} />
          </IconButton>
          <IconButton aria-label={spinning ? "Refreshing" : "Refresh balances"} aria-busy={spinning} size={44} tone="chip" onClick={refresher.refresh}>
            <IconSync size={20} className={cn(spinning && "fu-spin")} />
          </IconButton>
        </div>
      </header>

      <div className="mt-4 flex flex-none flex-col gap-1">
        <div className="flex h-5 items-center gap-1.5">
          <span className="text-fu-15 leading-5 text-fu-text-2">Net worth</span>
          <EyeButton hidden={hidden} onToggle={p.onToggleHidden} size="inline" />
        </div>
        {status === "loading" ? (
          <div className="flex h-[50px] items-center">
            <Skeleton w={180} h={38} faint className="rounded-fu-sm" />
          </div>
        ) : status === "error" ? (
          <div aria-label="Net worth not available" className="h-[50px] text-[46px] font-extrabold leading-[50px] text-fu-text-2">
            {MISSING}
          </div>
        ) : (
          <div className="h-[50px] text-[46px] font-extrabold leading-[50px] tracking-[-0.02em]">
            {head}
            <span className="text-fu-text-2">{tail}</span>
          </div>
        )}
      </div>

      <MobileHistory range={p.range} onRange={p.onRange} hidden={hidden} status={status} />

      <div className="flex flex-none gap-2 pb-4 pt-3">
        <ActionButton label="Deposit" primary={depositPrimary} onClick={p.onDeposit} icon={<IconQr size={20} />} />
        <ActionButton label="Withdraw" primary={!depositPrimary} onClick={p.onWithdraw} icon={<IconArrowUp size={20} />} />
      </div>

      <MobileTabs tab={p.tab} onTab={p.onTab} />

      <div className="fu-no-scrollbar flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto pt-3" style={{ paddingBottom: TABBAR_SPACE + 26 }}>
        <MobileSection tab={p.tab} hidden={hidden} holdings={holdings} refresher={refresher} />
      </div>
    </div>
  )
}

function CopyGlyph({ copied }: { copied: boolean }) {
  return copied ? (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
  ) : (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="9" y="9" width="11" height="11" rx="3" />
      <path d="M5 15V7a3 3 0 0 1 3-3h8" />
    </svg>
  )
}
