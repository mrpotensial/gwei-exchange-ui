"use client"

import Link from "next/link"

import { useRateHistory, type LendMarket } from "@/fusion/data"
import { cn } from "@/fusion/lib/cn"
import { formatFixed } from "@/fusion/lib/format"
import { formatHf, hfTier, liquidationDropText } from "@/fusion/lib/hf"
import { useIsDesktop } from "@/fusion/lib/useIsDesktop"
import { Button, ErrorState, IconCheck, IconChevronDown, IconChevronLeft, IconWallet, Segmented, Sheet, Skeleton } from "@/fusion/ui"

import { useDetail, type ChartTab } from "./controller"
import { VERB, type LendAction } from "./engine"
import { MarketDetails, ModelChart } from "./ModelChart"
import { ORDER_OF } from "./order"
import { AmountChips, AmountWell, CollateralSwitch, HealthRow, MarketLogo, PrimaryButton, RiskAck, SheetRow, StatusBanner, UtilizationBar, pct, useOptimalUtilization } from "./parts"
import { RatesChart } from "./RatesChart"

// ---------------------------------------------------------------------------------------------------------------
// Nav
// ---------------------------------------------------------------------------------------------------------------
/** Back button and the market (a picker button). `market` is null on the not found page. */
export function MobileNav({ market, symbol, name, logoUrl, onPicker, more }: { market?: Pick<LendMarket, "symbol" | "name" | "logoUrl"> | null; symbol?: string; name?: string; logoUrl?: string | null; onPicker?: () => void; /** Show the chevron although the picker is not available yet (loading and error states). */ more?: boolean }) {
  const sym = market?.symbol ?? symbol
  const label = market?.name ?? name
  return (
    <header className="flex h-11 flex-none items-center gap-3">
      <Link href="/lend" aria-label="Back to lend markets" className="flex h-11 w-11 flex-none items-center justify-center rounded-fu-round bg-fu-chip text-fu-text hover:bg-fu-hover">
        <IconChevronLeft size={20} />
      </Link>
      {sym ? (
        <button
          type="button"
          onClick={onPicker}
          disabled={!onPicker}
          aria-haspopup="dialog"
          aria-label={`Switch market, ${sym}`}
          className="-ml-1 flex h-11 min-w-0 flex-1 items-center gap-3 rounded-fu-pill border-0 bg-transparent pl-1 pr-2 text-left text-fu-text hover:bg-fu-chip disabled:hover:bg-transparent"
        >
          <MarketLogo market={{ symbol: sym, logoUrl: market?.logoUrl ?? logoUrl ?? null }} size={32} />
          <span className="flex min-w-0 flex-col">
            <span className="flex items-center gap-1 text-fu-17 font-bold leading-[22px]">
              {sym}
              {(onPicker || more) && <IconChevronDown size={18} className="text-fu-text-2" />}
            </span>
            <span className="truncate text-fu-13 leading-4 text-fu-text-2">{label}</span>
          </span>
        </button>
      ) : (
        <div className="flex-1" />
      )}
    </header>
  )
}

// ---------------------------------------------------------------------------------------------------------------
// Page sections
// ---------------------------------------------------------------------------------------------------------------
function Rates({ market }: { market: LendMarket }) {
  const util = `${formatFixed(market.utilization, 1)}%`
  const optimal = useOptimalUtilization(market.symbol)
  return (
    <section aria-label="Market rates" className="flex flex-none flex-col gap-3 rounded-fu-panel bg-fu-panel p-4">
      <div className="flex gap-8">
        {[
          ["Supply APY", pct(market.supplyApy)],
          ["Borrow APY", pct(market.borrowApy)],
        ].map(([label, value]) => (
          <div key={label} className="flex flex-col">
            <span className="text-fu-13 text-fu-text-2">{label}</span>
            <span className="text-fu-36 font-bold">{value}</span>
          </div>
        ))}
      </div>
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between text-fu-13 text-fu-text-2">
          <span>
            Utilization <span className="font-semibold text-fu-text">{util}</span>
          </span>
          <span>{`Optimal ${optimal}%`}</span>
        </div>
        <UtilizationBar utilization={market.utilization} optimal={optimal} label={`Utilization ${util}, optimal ${optimal} percent`} />
      </div>
    </section>
  )
}

const CHART_TABS: ReadonlyArray<[ChartTab, string]> = [
  ["rates", "Rates"],
  ["model", "Interest model"],
  ["details", "Details"],
]
/** Height of the rates plot. The section body is this plus the 20px date row, the same for all three tabs. */
const PLOT_H = 230

/**
 * The chart section, like the Trade chart: no card, one slim 32px row of text tabs ("Rates · Interest model · Details") and the
 * view under it. Every tab fills the same height, so switching never moves the position card and nothing needs a scroll. The page
 * scroller clips at the 16px page edge, so the plot (inset 6px inside RatesChart) is pulled left by 6px to start on that edge; the
 * right keeps its 6px so the end dots are not cut.
 */
function ChartSection() {
  const d = useDetail()
  const { market, range, tab } = d
  const history = useRateHistory(market.symbol, range)
  const points = history.data ?? []
  return (
    <section aria-label="Rates and market details" className="flex flex-none flex-col gap-1 pt-0.5">
      <div className="flex h-8 flex-none items-center justify-between gap-2">
        <div role="tablist" aria-label="Chart view" className="-ml-2 flex h-8">
          {CHART_TABS.map(([v, label]) => (
            <button
              key={v}
              type="button"
              role="tab"
              aria-selected={tab === v}
              onClick={() => d.setTab(v)}
              className={cn("h-8 border-0 bg-transparent px-2 text-fu-14", tab === v ? "font-bold text-fu-text" : "font-semibold text-fu-text-2")}
            >
              {label}
            </button>
          ))}
        </div>
        {d.rateNote && (
          <span role="status" className="flex h-7 flex-none items-center gap-2 rounded-fu-pill bg-fu-chip px-3 text-fu-13 font-semibold">
            <span className="fu-spin box-border h-3 w-3 rounded-fu-round border-2 border-solid border-fu-hover border-t-fu-text" />
            Rate update pending
          </span>
        )}
      </div>
      <div role="tabpanel" aria-label={CHART_TABS.find(([v]) => v === tab)?.[1]} className={cn("flex flex-none flex-col", tab === "rates" && "-ml-1.5")} style={{ height: PLOT_H + 20 }}>
        {tab === "rates" &&
          (history.isPending ? <div className="flex-1 rounded-fu-block bg-fu-chip-faint" aria-busy="true" /> : <RatesChart mobile points={points} range={range} market={market} height={PLOT_H} />)}
        {tab === "model" && <ModelChart market={market} mobile fit />}
        {tab === "details" && <MarketDetails market={market} mobile fit />}
      </div>
    </section>
  )
}

function PositionCard() {
  const d = useDetail()
  const { position: p } = d
  const status = d.data.positionStatus
  if (status === "off") {
    return (
      <section aria-label="Your position" className="flex flex-none items-center gap-3 rounded-fu-panel bg-fu-panel p-4">
        <span aria-hidden="true" className="flex h-10 w-10 flex-none items-center justify-center rounded-fu-round bg-fu-chip text-fu-text">
          <IconWallet size={20} />
        </span>
        <span className="flex flex-col">
          <span className="text-fu-16 font-semibold leading-[22px]">Your position</span>
          <span className="text-fu-14 text-fu-text-2">Log in to see your position.</span>
        </span>
      </section>
    )
  }
  if (status === "loading") return <div aria-busy="true" aria-label="Loading your position" className="h-[150px] flex-none rounded-fu-panel bg-fu-panel" />
  if (status === "error") {
    return (
      <section aria-label="Your position" className="flex-none rounded-fu-panel bg-fu-panel p-4">
        <ErrorState title="Couldn’t load your position." className="px-0 py-2" action={<Button variant="secondary" onClick={() => d.data.retryPosition()}>Try again</Button>} />
      </section>
    )
  }
  const hf = hfTier(p.health)
  const drop = liquidationDropText(p.health)
  const supplyValue = p.isNew ? "Nothing supplied yet" : p.hasSupply ? p.supplyText : p.supplyEmpty
  return (
    <section aria-label="Your position" className="flex flex-none flex-col gap-3 rounded-fu-panel bg-fu-panel p-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 flex-col">
          <span className="text-fu-13 text-fu-text-2">Supplied</span>
          <span className={cn("text-fu-17 font-bold", p.isNew && "text-fu-text-2")}>{supplyValue}</span>
          {p.hasSupply && <span className="text-fu-13 text-fu-text-2">{p.supplyUsd}</span>}
        </div>
        {p.hasSwitch && (
          <div className="flex flex-none items-center gap-3">
            <span className="text-fu-14 text-fu-text-2">Use as collateral</span>
            <CollateralSwitch mobile />
          </div>
        )}
        {p.backed && <span className="max-w-[150px] flex-none text-right text-fu-13 leading-[18px] text-fu-text-2">{p.backedText.replace(/ collateral$/, "")}</span>}
      </div>
      {p.locked && <p className="-mt-1 m-0 text-fu-13 leading-[18px] text-fu-text-2">{p.lockText}</p>}
      <div className="h-px bg-fu-line" />
      <div className="flex justify-between">
        <div className="flex flex-col">
          <span className="text-fu-13 text-fu-text-2">Borrowed</span>
          <span className="text-fu-17 font-bold">{p.borrowText}</span>
        </div>
        <div className="flex flex-col items-end">
          <span className="text-fu-13 text-fu-text-2">Can borrow</span>
          <span className="text-fu-17 font-bold">{p.canBorrowText}</span>
        </div>
      </div>
      <div className="flex items-center justify-between text-fu-14">
        <span className="text-fu-text-2">Health factor</span>
        <span className="flex items-center gap-2 font-semibold" style={{ color: hf.color }}>
          {formatHf(p.health)}
          {hf.tier !== "none" && <span>{hf.label}</span>}
        </span>
      </div>
      {drop && <p className="-mt-2 m-0 text-fu-13 leading-[18px] text-fu-text-2">{drop}</p>}
    </section>
  )
}

function ActionBar() {
  const d = useDetail()
  return (
    <>
      <div role="group" aria-label="Actions" className="absolute inset-x-4 z-[2] flex h-[52px] gap-2 lg:hidden" style={{ bottom: "calc(92px + env(safe-area-inset-bottom))" }}>
        {d.loggedIn ? (
          <>
            <Button variant="primary" className="h-[52px] min-w-0 flex-1 basis-0 px-4 text-fu-17 font-extrabold" onClick={() => d.openSheet("supply")}>
              Supply
            </Button>
            <Button variant="pill" className="h-[52px] min-w-0 flex-1 basis-0 px-4 text-fu-17 font-extrabold" onClick={() => d.openSheet("borrow")}>
              Borrow
            </Button>
          </>
        ) : (
          <Button variant="primary" className="h-[52px] flex-1 text-fu-17 font-extrabold" onClick={d.openLogin}>
            Log in to supply or borrow
          </Button>
        )}
      </div>
    </>
  )
}

export function MobileDetail() {
  const d = useDetail()
  return (
    <div className="flex min-h-0 flex-1 flex-col lg:hidden">
      <div className="fu-no-scrollbar flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto" style={{ paddingBottom: 144 }}>
        <MobileNav market={d.market} onPicker={() => d.setPicker(true)} />
        <Rates market={d.market} />
        <ChartSection />
        <PositionCard />
      </div>
      <ActionBar />
      <MobileSheets />
    </div>
  )
}

// ---------------------------------------------------------------------------------------------------------------
// Sheets
// ---------------------------------------------------------------------------------------------------------------
function ActionSheet() {
  const d = useDetail()
  const isDesktop = useIsDesktop()
  const { view, market, sheet } = d
  const open = sheet !== null && d.loggedIn && d.data.positionStatus === "ready" && !isDesktop
  const pair: Array<{ value: LendAction; label: string }> =
    sheet === "borrow"
      ? [
          { value: "borrow", label: "Borrow" },
          { value: "repay", label: "Repay" },
        ]
      : [
          { value: "supply", label: "Supply" },
          { value: "withdraw", label: "Withdraw" },
        ]
  const reserveSupplied = d.position.hasSupply
  const collateralText = reserveSupplied ? (d.position.collateralOn ? "Yes" : "No") : market.usageAsCollateralEnabled ? "Yes" : "No"
  // The note shows as its own grey line, so the status line never repeats it.
  const banner = view.banner.text === view.note ? { ...view.banner, kind: "none" as const } : view.banner
  const note = view.action === "repay" ? "" : view.note
  return (
    <Sheet open={open} onOpenChange={(o) => !o && d.closeSheet()} title={`${sheet === "borrow" ? "Borrow" : "Supply"} ${market.symbol}`}>
      <Segmented aria-label="Action" semantics="tablist" stretch size="mobile-sm" value={view.action} onValueChange={d.setAction} disabled={view.busy} options={pair} />
      <AmountWell mobile />
      <AmountChips mobile />
      <div className="flex flex-col">
        <SheetRow label={view.apyLabel}>{view.apyText}</SheetRow>
        {view.showCollateral && <SheetRow label="Collateral">{collateralText}</SheetRow>}
        <HealthRow health={view.health} />
      </div>
      {note && <p className="m-0 text-fu-14 leading-5 text-fu-text-2">{note}</p>}
      <StatusBanner banner={banner} mobile href={d.explorerHref} />
      <RiskAck mobile />
      <PrimaryButton view={view} onClick={d.submit} mobile />
      <span className="sr-only">{VERB[view.action]}</span>
    </Sheet>
  )
}

function PickerSheet() {
  const d = useDetail()
  const isDesktop = useIsDesktop()
  const markets = ORDER_OF(d.data.markets)
  return (
    <Sheet open={d.picker && !isDesktop} onOpenChange={d.setPicker} title="Lending markets">
      <div role="listbox" aria-label="Lending markets" className="flex flex-col gap-0.5">
        {markets.map((m) => {
          const on = m.symbol === d.market.symbol
          const idle = Number(m.totalSupplied) <= 0
          return (
            <button
              key={m.symbol}
              type="button"
              role="option"
              aria-selected={on}
              onClick={() => d.selectMarket(m.symbol)}
              className={cn("-mx-2 flex h-14 items-center gap-3 rounded-fu-block border-0 px-2 text-left text-fu-text", on ? "bg-fu-hover" : "bg-transparent hover:bg-fu-chip")}
            >
              <MarketLogo market={m} size={40} />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className={cn("text-fu-16 font-semibold leading-5", idle && "text-fu-text-2")}>{m.symbol}</span>
                <span className="truncate text-fu-13 leading-4 text-fu-text-2">{m.name}</span>
              </span>
              <span className="flex flex-none flex-col items-end">
                <span className={cn("text-fu-16 font-bold leading-5", idle && "text-fu-text-2")}>{idle ? "–" : pct(m.supplyApy)}</span>
                <span className="text-fu-13 leading-4 text-fu-text-2">{idle ? "No supply yet" : `Borrow ${pct(m.borrowApy)}`}</span>
              </span>
              <span className="flex w-5 flex-none justify-center">{on && <IconCheck size={18} />}</span>
            </button>
          )
        })}
      </div>
    </Sheet>
  )
}

function MobileSheets() {
  const d = useDetail()
  return (
    <>
      <ActionSheet />
      {/* One sheet at a time: the picker waits while the form sheet is open. */}
      {d.sheet === null && <PickerSheet />}
    </>
  )
}

// ---------------------------------------------------------------------------------------------------------------
// Skeleton and states (mobile)
// ---------------------------------------------------------------------------------------------------------------
export function MobileLoading({ symbol, name, logoUrl }: { symbol: string; name?: string; logoUrl?: string | null }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 lg:hidden">
      <MobileNav symbol={symbol} name={name} logoUrl={logoUrl} more />
      <div aria-busy="true" aria-label="Loading market" className="flex flex-none flex-col gap-3">
        <div className="flex flex-col gap-3 rounded-fu-panel bg-fu-panel p-4">
          <div className="flex gap-8">
            <Skeleton w={120} h={60} className="rounded-fu-block" />
            <Skeleton w={120} h={60} className="rounded-fu-block" />
          </div>
          <Skeleton w="100%" h={6} />
        </div>
        <div className="h-[270px] rounded-fu-panel bg-fu-panel" />
        <div className="h-[150px] rounded-fu-panel bg-fu-panel" />
      </div>
    </div>
  )
}

export function MobileMessage({ symbol, name, logoUrl, kind, onRetry }: { symbol: string; name?: string; logoUrl?: string | null; kind: "error" | "notfound"; onRetry: () => void }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 lg:hidden">
      <MobileNav symbol={kind === "notfound" ? undefined : symbol} name={name} logoUrl={logoUrl} more={kind === "error"} />
      <div className="mt-[81px] flex flex-none justify-center px-6">
        {kind === "error" ? (
          <ErrorState variant="page" titleAs="h2" title={`Couldn’t load ${symbol}.`} action={<Button variant="secondary" size="lg" onClick={onRetry} className="text-fu-15">Try again</Button>} />
        ) : (
          <NotFound />
        )}
      </div>
    </div>
  )
}

export function NotFound({ desktop = false }: { desktop?: boolean }) {
  return (
    <ErrorState
      variant="page"
      titleAs="h2"
      icon={
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="11" cy="11" r="7" />
          <path d="M20 20l-3.5-3.5M8.5 8.5l5 5M13.5 8.5l-5 5" />
        </svg>
      }
      title="This market doesn’t exist."
      action={
        <Button asChild variant="secondary" size={desktop ? "md" : "lg"} className={desktop ? "" : "text-fu-15"}>
          <Link href="/lend">Back to Lend</Link>
        </Button>
      }
    />
  )
}
