"use client"

/**
 * The desktop cards of the Portfolio page: wallet card, net worth card, breakdown card. The mobile page reuses the small parts
 * (`EyeButton`, `useCopyAddress`, `BreakdownBody`).
 */
import { useCallback, useEffect, useRef, useState } from "react"

import { usePortfolioBreakdown, type BreakdownItem } from "@/fusion/data"
import { cn } from "@/fusion/lib/cn"
import { MISSING, formatUsd, shortAddress } from "@/fusion/lib/format"
import { initialsOf } from "@/fusion/shell"
import { Button, IconButton, IconCheck, IconCopy, IconQr, IconArrowUp, Skeleton, TokenIcon, copyText, toast } from "@/fusion/ui"

import type { PageStatus } from "./use-portfolio"
import { DOTS_BIG, NETWORK_NAME, OTHER_COLOUR, allocationColours, splitDecimals } from "./util"
import type { Network } from "@/fusion/data"

// ---------------------------------------------------------------------------------------------------------------
// Copy
// ---------------------------------------------------------------------------------------------------------------
/** Copies the address, shows the check for 2 seconds and the "Address copied" toast. */
export function useCopyAddress(address: string | null) {
  const [copied, setCopied] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current)
    },
    [],
  )
  const copy = useCallback(async () => {
    if (!address) return
    const ok = await copyText(address)
    if (!ok) return
    setCopied(true)
    toast.success({ title: "Address copied", duration: 2000 })
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => setCopied(false), 2000)
  }, [address])
  return { copied, copy }
}

// ---------------------------------------------------------------------------------------------------------------
// Eye
// ---------------------------------------------------------------------------------------------------------------
/** Hide or show balances. `size` 32 on desktop and 44 on mobile. */
export function EyeButton({ hidden, onToggle, size }: { hidden: boolean; onToggle: () => void; size: 32 | 44 | "inline" }) {
  if (size === "inline") {
    // Mobile: a bare 18px icon beside "Net worth". The ::before box gives it a 44px tap area.
    return (
      <button
        type="button"
        aria-label={hidden ? "Show balances" : "Hide balances"}
        aria-pressed={hidden}
        onClick={onToggle}
        className="relative flex h-5 w-5 flex-none items-center justify-center border-0 bg-transparent p-0 text-fu-text-2 before:absolute before:-inset-3 before:content-[''] hover:text-fu-text"
      >
        <EyeGlyph hidden={hidden} size={18} />
      </button>
    )
  }
  return (
    <IconButton aria-label={hidden ? "Show balances" : "Hide balances"} aria-pressed={hidden} size={size} tone="chip" onClick={onToggle}>
      <EyeGlyph hidden={hidden} size={size === 44 ? 20 : 18} />
    </IconButton>
  )
}

function EyeGlyph({ hidden, size }: { hidden: boolean; size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
      <circle cx="12" cy="12" r="3" />
      <path d={hidden ? "M4 4l16 16" : "M12 12h.01"} />
    </svg>
  )
}

// ---------------------------------------------------------------------------------------------------------------
// Wallet card
// ---------------------------------------------------------------------------------------------------------------
export interface WalletCardProps {
  address: string | null
  network: Network
  status: PageStatus
  /** The wallet holds nothing of value: Deposit is the amber button. */
  empty: boolean
  onDeposit: () => void
  onWithdraw: () => void
}

/** Avatar, short address, copy, network name, Deposit (left) and Withdraw (right). The amber button follows the funds. */
export function WalletCard({ address, network, status, empty, onDeposit, onWithdraw }: WalletCardProps) {
  const { copied, copy } = useCopyAddress(address)
  const loading = status === "loading"
  // Withdraw is the primary button when the wallet has funds. An empty wallet and a failed load keep Deposit primary only when empty.
  const depositPrimary = status === "loaded" && empty
  return (
    <section aria-label="Wallet" className="flex h-[72px] flex-none items-center justify-between gap-4 rounded-fu-panel bg-fu-panel px-4">
      <div className="flex min-w-0 items-center gap-3">
        {loading ? (
          <>
            <Skeleton circle w={40} />
            <div className="flex flex-col gap-2">
              <Skeleton w={120} h={12} />
              <Skeleton w={88} h={10} faint />
            </div>
          </>
        ) : (
          <>
            <span aria-hidden="true" className="flex h-10 w-10 flex-none items-center justify-center rounded-fu-round bg-fu-chip text-fu-14 font-bold">
              {initialsOf(address)}
            </span>
            <div className="flex min-w-0 flex-col">
              <div className="flex h-6 items-center gap-1">
                <span className="text-fu-16 font-bold">{shortAddress(address)}</span>
                <IconButton aria-label={copied ? "Address copied" : "Copy wallet address"} size={24} tone="ghost" onClick={copy}>
                  {copied ? <IconCheck size={14} strokeWidth={2.25} className="text-fu-text" /> : <IconCopy size={14} />}
                </IconButton>
              </div>
              <span className="text-fu-13 leading-4 text-fu-text-2">{NETWORK_NAME[network]}</span>
            </div>
          </>
        )}
      </div>
      <div className="flex items-center gap-2">
        <Button
          variant={depositPrimary ? "primary" : "secondary"}
          size="md"
          className={cn("gap-2", depositPrimary ? "pl-5 pr-6" : "pl-3 pr-4")}
          leadingIcon={<IconQr size={18} />}
          onClick={onDeposit}
        >
          Deposit
        </Button>
        <Button
          variant={depositPrimary ? "secondary" : "primary"}
          size="md"
          className={cn(depositPrimary ? "gap-2 pl-3 pr-4" : "px-6")}
          leadingIcon={depositPrimary ? <IconArrowUp size={18} /> : undefined}
          onClick={onWithdraw}
        >
          Withdraw
        </Button>
      </div>
    </section>
  )
}

// ---------------------------------------------------------------------------------------------------------------
// Net worth
// ---------------------------------------------------------------------------------------------------------------
/** The text of the big number: "$397.53", "$••••••" hidden, a dash with no price. */
export function netWorthText(totalUsd: string | null, hidden: boolean): string {
  if (hidden) return DOTS_BIG
  return totalUsd === null ? MISSING : formatUsd(totalUsd)
}

export function NetWorthCard({ status, totalUsd, hidden, onToggleHidden }: { status: PageStatus; totalUsd: string | null; hidden: boolean; onToggleHidden: () => void }) {
  const text = netWorthText(totalUsd, hidden)
  const { head, tail } = splitDecimals(text)
  return (
    <section aria-label="Net worth" className="flex h-28 flex-none flex-col justify-between rounded-fu-panel bg-fu-panel px-5 py-4">
      <div className="flex h-8 items-center justify-between">
        <span className="text-fu-16 font-bold">Net worth</span>
        {status === "loaded" && <EyeButton hidden={hidden} onToggle={onToggleHidden} size={32} />}
      </div>
      {status === "loading" ? (
        <div className="flex h-12 items-center">
          <Skeleton w={200} h={40} faint className="rounded-fu-sm" />
        </div>
      ) : status === "error" ? (
        <div aria-label="Net worth not available" className="flex h-12 items-center text-fu-44 font-extrabold text-fu-text-2">
          {MISSING}
        </div>
      ) : (
        <div className="flex h-12 items-center text-fu-44 font-extrabold">
          {head}
          <span className="text-fu-text-2">{tail}</span>
        </div>
      )}
    </section>
  )
}

// ---------------------------------------------------------------------------------------------------------------
// Breakdown
// ---------------------------------------------------------------------------------------------------------------
function tokensDetected(count: number): string {
  return `${count} ${count === 1 ? "token" : "tokens"} detected`
}

interface AllocationItem {
  key: string
  symbol: string
  logo: string | null
  percent: number
  colour: string
  isOther: boolean
  otherCount: number
}

function allocationItems(items: readonly BreakdownItem[]): AllocationItem[] {
  const colours = allocationColours(items.filter((i) => !i.isOther).map((i) => i.symbol))
  return items.map((i) => ({
    key: i.symbol,
    symbol: i.symbol,
    logo: i.row?.token.logoUrl ?? null,
    percent: i.percent,
    colour: i.isOther ? OTHER_COLOUR : colours[i.symbol],
    isOther: i.isOther,
    otherCount: i.otherCount,
  }))
}

function pctText(p: number): string {
  return `${p.toFixed(1)}%`
}

/** The allocation bar and the rows. `mobile` uses the 56px rows and one column. */
export function BreakdownBody({ status, mobile }: { status: PageStatus; mobile?: boolean }) {
  const breakdown = usePortfolioBreakdown()
  const items = allocationItems(breakdown?.items ?? [])
  const rowHeight = mobile ? "h-14" : "h-12"

  if (status === "loading") {
    return (
      <>
        <Skeleton w="100%" h={12} faint />
        <div className="flex flex-col gap-1">
          {[0, 1].map((i) => (
            <div key={i} className={cn("rounded-fu-block bg-fu-panel", rowHeight)} />
          ))}
        </div>
      </>
    )
  }
  if (status === "error") {
    return (
      <>
        <div aria-hidden="true" className="h-3 flex-none rounded-fu-pill bg-fu-panel" />
        <span className="text-fu-14 leading-5 text-fu-text-2">Not available</span>
      </>
    )
  }
  if (items.length === 0) {
    return (
      <>
        <div aria-hidden="true" className="h-3 flex-none rounded-fu-pill bg-fu-panel" />
        <span className="text-fu-14 leading-5 text-fu-text-2">No tokens yet</span>
      </>
    )
  }
  const label = `Allocation: ${items.map((i) => `${i.symbol} ${pctText(i.percent)}`).join(", ")}`
  return (
    <>
      <div role="img" aria-label={label} className="flex h-3 flex-none gap-0.5">
        {items.map((i) => (
          <div key={i.key} className="min-w-1 rounded-fu-pill" style={{ width: `${i.percent.toFixed(1)}%`, background: i.colour }} />
        ))}
      </div>
      <div className={cn("grid min-h-0 content-start gap-1", !mobile && items.length > 2 ? "grid-cols-2" : "grid-cols-1")}>
        {items.map((i) => (
          <div key={i.key} className={cn("flex items-center gap-3 rounded-fu-block bg-fu-panel px-3", rowHeight)}>
            <span aria-hidden="true" className="h-2 w-2 flex-none rounded-fu-round" style={{ background: i.colour }} />
            {i.isOther ? (
              <span aria-hidden="true" className={cn("flex flex-none items-center justify-center rounded-fu-round bg-fu-chip text-fu-12 font-bold text-fu-text-2", mobile ? "h-8 w-8" : "h-7 w-7")}>
                +{i.otherCount}
              </span>
            ) : (
              <TokenIcon src={i.logo} symbol={i.symbol} size={mobile ? 32 : 28} />
            )}
            <span className="min-w-0 flex-1 truncate font-bold">{i.symbol}</span>
            <span className="text-right font-semibold">{pctText(i.percent)}</span>
          </div>
        ))}
      </div>
    </>
  )
}

export function BreakdownCard({ status, count }: { status: PageStatus; count: number }) {
  return (
    <section aria-label="Breakdown" className="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden rounded-fu-panel px-5 py-4">
      <div className="flex h-8 flex-none items-center justify-between">
        <span className="text-fu-16 font-bold">Breakdown</span>
        {status === "loading" ? <Skeleton w={104} h={10} faint /> : status === "loaded" && count > 0 ? <span className="text-fu-13 text-fu-text-2">{tokensDetected(count)}</span> : null}
      </div>
      <BreakdownBody status={status} />
    </section>
  )
}

export { tokensDetected }
