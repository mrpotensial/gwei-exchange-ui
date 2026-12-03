"use client"

import { useEffect, useRef, useState } from "react"

import { useRateHistory, type LendMarket } from "@/fusion/data"
import { cn } from "@/fusion/lib/cn"
import { formatFixed } from "@/fusion/lib/format"
import { HealthFactor, IconCheck, IconChevronDown, IconWallet, Popover, PopoverContent, PopoverTrigger, Segmented, Skeleton, Tabs, ErrorState, Button } from "@/fusion/ui"

import { AccountPanelDesktop } from "../trade/AccountTables"
import { useDetail, type ChartTab } from "./controller"
import { MarketDetails, ModelChart } from "./ModelChart"
import {
  AmountChips,
  AmountWell,
  CollateralSwitch,
  MarketLogo,
  PrimaryButton,
  RiskAck,
  StatusBanner,
  UtilizationBar,
  pct,
  useOptimalUtilization,
  reserveLine,
} from "./parts"
import { RatesChart } from "./RatesChart"
import { ORDER_OF } from "./order"

// ---------------------------------------------------------------------------------------------------------------
// Market header
// ---------------------------------------------------------------------------------------------------------------
function MarketRow({ market, selected, onPick }: { market: LendMarket; selected: boolean; onPick: () => void }) {
  return (
    <button
      type="button"
      role="option"
      aria-selected={selected}
      onClick={onPick}
      className={cn("flex h-12 items-center gap-3 rounded-[12px] border-0 pl-2 pr-3 text-left text-fu-text", selected ? "bg-fu-hover" : "bg-transparent hover:bg-fu-chip")}
    >
      <MarketLogo market={market} size={32} />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-fu-14 font-bold">{market.symbol}</span>
        <span className="truncate text-fu-13 text-fu-text-2">{market.name}</span>
      </span>
      <span className="flex flex-col items-end">
        <span className="text-fu-13 text-fu-text-2">Supply APY</span>
        <span className="text-fu-14 font-semibold">{pct(market.supplyApy)}</span>
      </span>
      <span className="flex w-[18px] justify-center text-fu-text">{selected && <IconCheck size={16} />}</span>
    </button>
  )
}

function MarketHeader() {
  const d = useDetail()
  const { market } = d
  const [open, setOpen] = useState(false)
  const markets = ORDER_OF(d.data.markets)
  const optimal = useOptimalUtilization(market.symbol)
  return (
    <section aria-label="Market" className="relative flex h-[124px] flex-none flex-col justify-between rounded-fu-panel bg-fu-panel px-4 py-4">
      <div className="flex h-14 items-center gap-5 xl:gap-8">
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger asChild>
            <button
              type="button"
              aria-haspopup="listbox"
              aria-label={`Switch market, ${market.symbol}`}
              className={cn("flex h-14 flex-none items-center gap-3 rounded-[12px] border-0 pr-3 text-left text-fu-text hover:bg-fu-hover", open ? "bg-fu-hover" : "bg-transparent")}
            >
              <MarketLogo market={market} size={36} />
              <span className="flex flex-col">
                <span className="text-fu-18 font-bold leading-[22px]">{market.symbol}</span>
                <span className="text-fu-13 font-medium text-fu-text-2">{market.name}</span>
              </span>
              <span className="flex text-fu-text-2">
                <IconChevronDown size={20} />
              </span>
            </button>
          </PopoverTrigger>
          <PopoverContent align="start" alignOffset={-4} sideOffset={0} width={380}>
            <div role="listbox" aria-label="Lending markets" className="flex flex-col gap-0.5">
              {markets.map((m) => (
                <MarketRow
                  key={m.symbol}
                  market={m}
                  selected={m.symbol === market.symbol}
                  onPick={() => {
                    setOpen(false)
                    d.selectMarket(m.symbol)
                  }}
                />
              ))}
            </div>
          </PopoverContent>
        </Popover>
        {[
          ["Supply APY", pct(market.supplyApy)],
          ["Borrow APY", pct(market.borrowApy)],
        ].map(([label, value]) => (
          <div key={label} className="flex h-14 flex-none flex-col justify-center">
            <span className="whitespace-nowrap text-fu-13 text-fu-text-2">{label}</span>
            <span className="whitespace-nowrap text-fu-28 font-bold">{value}</span>
          </div>
        ))}
        <div className="min-w-0 flex-1" />
      </div>
      <div className="flex h-6 items-center gap-4 text-fu-13">
        <span className="whitespace-nowrap text-fu-text-2">
          Utilization <span className="font-semibold text-fu-text">{`${formatFixed(market.utilization, 1)}%`}</span>
        </span>
        <UtilizationBar className="w-60" utilization={market.utilization} optimal={optimal} label={`Utilization ${formatFixed(market.utilization, 1)}%, optimal ${optimal}%`} />
        {/* Below 1280 the bar's tick marks optimal, so the bar keeps its width beside the longer "Total supplied" line. */}
        <span className="hidden whitespace-nowrap text-fu-text-2 xl:inline">{`Optimal ${optimal}%`}</span>
        <div className="flex-1" />
        <span className="whitespace-nowrap text-fu-text-2">{reserveLine(market)}</span>
      </div>
    </section>
  )
}

// ---------------------------------------------------------------------------------------------------------------
// Chart card
// ---------------------------------------------------------------------------------------------------------------
function ChartCard() {
  const d = useDetail()
  const { market, tab, range } = d
  const history = useRateHistory(market.symbol, range)
  const points = history.data ?? []
  return (
    <section aria-label="Rates and interest model" className="flex min-h-0 flex-1 flex-col gap-3 rounded-fu-panel bg-fu-panel p-4">
      <div className="flex h-8 flex-none items-center justify-between gap-2">
        <Tabs
          aria-label="Chart view"
          size={32}
          value={tab}
          onValueChange={(v: ChartTab) => d.setTab(v)}
          items={[
            { value: "rates", label: "Rates" },
            { value: "model", label: "Interest model" },
            { value: "details", label: "Details" },
          ]}
        />
        <div className="flex items-center gap-3">
          {d.rateNote && (
            <span role="status" className="flex h-7 items-center gap-2 whitespace-nowrap rounded-fu-pill bg-fu-chip px-3 text-fu-13 font-semibold">
              <span className="fu-spin box-border h-3 w-3 rounded-fu-round border-2 border-solid border-fu-hover border-t-fu-text" />
              Rate update pending, about 5 minutes
            </span>
          )}
        </div>
      </div>
      {tab === "rates" &&
        (history.isPending ? (
          <div className="min-h-0 flex-1 rounded-fu-block bg-fu-chip-faint" aria-busy="true" aria-label="Loading rates" />
        ) : (
          <RatesChart points={points} range={range} market={market} />
        ))}
      {tab === "model" && <ModelChart market={market} />}
      {tab === "details" && <MarketDetails market={market} />}
    </section>
  )
}

// ---------------------------------------------------------------------------------------------------------------
// Right column
// ---------------------------------------------------------------------------------------------------------------
function LoggedOutPosition() {
  return (
    <section aria-label="Your position" className="flex flex-none items-center gap-3 rounded-fu-panel bg-fu-panel p-4">
      <span aria-hidden="true" className="flex h-10 w-10 flex-none items-center justify-center rounded-fu-round bg-fu-chip text-fu-text">
        <IconWallet size={20} />
      </span>
      <span className="flex flex-col">
        <span className="text-fu-16 font-bold">Your position</span>
        <span className="text-fu-14 text-fu-text-2">Log in to see your position.</span>
      </span>
    </section>
  )
}

function PositionCard() {
  const d = useDetail()
  const { position: p, market } = d
  const status = d.data.positionStatus
  if (status === "off") return <LoggedOutPosition />
  if (status === "loading") {
    return (
      <section aria-label="Your position" aria-busy="true" className="flex h-[188px] flex-none flex-col justify-around rounded-fu-panel bg-fu-panel p-4">
        <Skeleton w={120} h={16} />
        <Skeleton w="100%" />
        <Skeleton w="100%" />
        <Skeleton w="60%" />
      </section>
    )
  }
  if (status === "error") {
    return (
      <section aria-label="Your position" className="flex flex-none flex-col rounded-fu-panel bg-fu-panel p-4">
        <span className="flex h-6 items-center text-fu-16 font-bold">Your position</span>
        <ErrorState title="Couldn’t load your position." className="px-0 py-4" action={<Button variant="secondary" onClick={() => d.data.retryPosition()}>Try again</Button>} />
      </section>
    )
  }
  return (
    <section aria-label="Your position" className="flex flex-none flex-col gap-1 rounded-fu-panel bg-fu-panel p-4">
      <span className="flex h-6 items-center text-fu-16 font-bold">Your position</span>
      {p.isNew ? (
        <div className="flex h-11 items-center text-fu-text-2">Nothing supplied yet</div>
      ) : (
        <>
          <div className="flex h-11 items-center justify-between gap-3">
            <span className="text-fu-text-2">Supplied</span>
            {p.hasSupply ? (
              <span className="flex flex-col items-end">
                <span className="font-bold">{p.supplyText}</span>
                <span className="text-fu-13 text-fu-text-2">{p.supplyUsd}</span>
              </span>
            ) : (
              <span className="font-bold">{p.supplyEmpty}</span>
            )}
          </div>
          {p.hasSwitch && (
            <>
              <div className="flex h-8 items-center justify-between gap-3">
                <span id="collat-label" className="text-fu-text-2">
                  Use as collateral
                </span>
                <CollateralSwitch labelledBy="collat-label" />
              </div>
              {p.locked && <p className="m-0 mb-1 text-fu-13 leading-[18px] text-fu-text-2">{p.lockText}</p>}
            </>
          )}
          {p.hasBorrow ? (
            <div className="flex h-11 items-center justify-between gap-3">
              <span className="text-fu-text-2">Borrowed</span>
              <span className="flex flex-col items-end">
                <span className="font-bold">{p.borrowText}</span>
                <span className="text-fu-13 text-fu-text-2">{p.borrowUsd}</span>
              </span>
            </div>
          ) : (
            <div className="flex h-8 items-center justify-between">
              <span className="text-fu-text-2">Borrowed</span>
              <span className="font-bold">{p.borrowText}</span>
            </div>
          )}
        </>
      )}
      <div className="flex h-8 items-center justify-between">
        <span className="text-fu-text-2">Can borrow</span>
        <span className="font-bold">{p.canBorrowText}</span>
      </div>
      {p.backed && <p className="m-0 text-fu-13 leading-[18px] text-fu-text-2">{p.backedText}</p>}
      <span className="sr-only">{market.symbol}</span>
    </section>
  )
}

const ACTION_OPTIONS = [
  { value: "supply", label: "Supply" },
  { value: "withdraw", label: "Withdraw" },
  { value: "borrow", label: "Borrow" },
  { value: "repay", label: "Repay" },
] as const

function ActionPanel() {
  const d = useDetail()
  const { view } = d
  const status = d.data.positionStatus
  const formRef = useRef<HTMLDivElement>(null)
  // The box gates the button, so when it appears the projected health factor scrolls into view right above it.
  useEffect(() => {
    const form = formRef.current
    if (view.needsAck && form) form.scrollTop = form.scrollHeight
  }, [view.needsAck])
  if (status === "loading") {
    return (
      <section aria-label="Lend and borrow" aria-busy="true" className="flex min-h-0 flex-1 flex-col gap-3 rounded-fu-panel bg-fu-panel p-4">
        <Skeleton w="100%" h={44} />
        <Skeleton w="100%" h={84} className="rounded-fu-block" />
        <Skeleton w="100%" h={32} faint />
        <div className="flex-1" />
        <Skeleton w="100%" h={48} />
      </section>
    )
  }
  const loggedIn = d.loggedIn
  return (
    <section aria-label="Lend and borrow" className="flex min-h-0 flex-1 flex-col gap-3 rounded-fu-panel bg-fu-panel p-4">
      {/* A short screen scrolls the form, never the box or the button. -m-1 p-1 leaves room for the focus rings. */}
      <div ref={formRef} className="fu-no-scrollbar -m-1 flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto overscroll-contain p-1">
        <Segmented
          aria-label="Action"
          semantics="tablist"
          stretch
          size="md"
          value={d.action}
          onValueChange={d.setAction}
          disabled={view.busy}
          options={ACTION_OPTIONS}
          className="h-11 gap-1"
          itemClassName="h-9 min-w-0 basis-0 px-1 text-fu-14 font-bold"
        />
        <AmountWell loggedOut={!loggedIn} />
        {loggedIn && (
          <>
            <AmountChips />
            <StatusBanner banner={view.banner} href={d.explorerHref} />
            {view.showHealth && <HealthFactor variant="meter" value={view.health.now} next={view.health.next} className="bg-transparent" />}
          </>
        )}
      </div>
      {loggedIn && <RiskAck />}
      {loggedIn ? <PrimaryButton view={view} onClick={d.submit} /> : <PrimaryButton view={{ ...view, ok: true, busy: false }} label={d.loginLabel} onClick={d.openLogin} />}
    </section>
  )
}

export function DesktopDetail() {
  return (
    <div className="hidden min-h-0 flex-1 gap-2 lg:flex">
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <MarketHeader />
        <ChartCard />
        {/* The Trade account panel, open on Lending. Its Withdraw and Repay link to `/lend/{market}?action=`, which moves the form. */}
        <AccountPanelDesktop defaultTab="lending" />
      </div>
      <aside className="flex min-h-0 w-[360px] flex-none flex-col gap-2">
        <PositionCard />
        <ActionPanel />
      </aside>
    </div>
  )
}

