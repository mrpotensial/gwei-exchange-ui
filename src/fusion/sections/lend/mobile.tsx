"use client"

/**
 * Lend list, mobile layout (below 1024px): header, the "Test tokens" and "Example data" row (no page title: the tab bar names the
 * page), "Your lending" card, the markets list and the sort sheet. No chevrons on this page.
 * Boards: L2-Lend-Mobile, N-Lend-Loading-Mobile, N-Lend-New-Mobile, N-Lend-Risk-Mobile, N-Lend-Debt-Mobile, N-Lend-Sort-Mobile,
 * N-Global-LoggedOut-Lend-Mobile. No page scroll: the list scrolls inside its area and stops above the tab bar.
 */
import Link from "next/link"
import { useCallback, useState, type KeyboardEvent, type ReactNode } from "react"

import { MobileTopBar } from "@/fusion/shell/MobileHeader"
import { TABBAR_SPACE } from "@/fusion/shell/routes"
import { cn } from "@/fusion/lib/cn"
import { MISSING } from "@/fusion/lib/format"
import { openLogin } from "@/fusion/state/overlays"
import { Button, ErrorState, HealthFactor, IconAlertTriangle, IconCheck, IconWallet, LiquidationRiskBar, Sheet, Skeleton } from "@/fusion/ui"

import { useFaucetAvailability } from "@/fusion/data"
import { marketHref, MOBILE_SORTS, pct, riskText, sortRows, type LendCard, type ListRow, type SortKey } from "./model"
import { ExampleDataChip, MarketLogoWithDot, TestTokensLine } from "./parts"
import type { LendListData } from "./use-lend-list"
import type { SortState } from "./desktop"

/** The sort key of the mobile list. A desktop only column (Asset, Max LTV) shows as the default. */
function mobileKey(key: SortKey): (typeof MOBILE_SORTS)[number]["key"] {
  return MOBILE_SORTS.find((o) => o.key === key)?.key ?? "s"
}

// ---------------------------------------------------------------------------------------------------------------
// Card
// ---------------------------------------------------------------------------------------------------------------
function Stat({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="flex min-w-0 flex-1 flex-col">
      <span className="text-fu-13 text-fu-text-2">{label}</span>
      {/* 800 like every big money number (Portfolio net worth, Trade price); the sub line is 13px like the label above it. */}
      <span className="text-fu-28 font-extrabold">{value}</span>
      <span className="text-fu-13 text-fu-text-2">{sub}</span>
    </div>
  )
}

/**
 * The full card and its skeleton: the panel reaches 8px past the page edges (-mx-2), so the numbers inside stay on the 16px edge with
 * the rest of the page.
 */
const cardClass = "-mx-2 mt-4 flex flex-none flex-col gap-3 rounded-fu-block bg-fu-panel px-2 py-3"

function FullCard({ card }: { card: LendCard }) {
  return (
    <section aria-label="Your lending" className={cardClass}>
      <div className="flex">
        <Stat label="Supplied" value={card.supplied} sub={`Earning ${card.earning}`} />
        <Stat label="Borrowed" value={card.borrowed} sub={`Can borrow ${card.canBorrow}`} />
      </div>
      <div className="h-px bg-fu-line" />
      <HealthFactor variant="row" value={card.healthFactor} className="leading-[17px]" />
      {/* The bar sits 8px under the health factor row (the card gap is 12px). */}
      <LiquidationRiskBar value={card.healthFactor} className="-mt-1" />

      {card.risk && (
        <>
          <div role="alert" className="-mt-1 flex items-start gap-3">
            <span className="flex flex-none pt-px text-fu-down">
              <IconAlertTriangle size={18} />
            </span>
            <span className="min-w-0 flex-1 text-fu-14 font-semibold">{riskText(card)}</span>
          </div>
          <Button asChild variant="secondary" size="lg" fullWidth className="font-bold">
            <Link href={marketHref(card.debtSymbol, "repay")}>Repay {card.debtSymbol}</Link>
          </Button>
        </>
      )}
    </section>
  )
}

function SkeletonCard() {
  return (
    <section aria-label="Your lending" aria-busy="true" className={cardClass}>
      <div className="flex gap-4">
        <Skeleton w="100%" h={72} className="flex-1" style={{ borderRadius: 14 }} />
        <Skeleton w="100%" h={72} className="flex-1" style={{ borderRadius: 14 }} />
      </div>
      <Skeleton w="100%" h={20} faint />
    </section>
  )
}

function TextCard({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <section aria-label="Your lending" className="mt-3 flex flex-none flex-col items-start gap-3 rounded-fu-panel bg-fu-panel p-4 text-fu-15 leading-[22px]">
      {children}
      {action}
    </section>
  )
}

function LoggedOutCard() {
  return (
    <button
      type="button"
      aria-label="Log in to supply and borrow. Your positions show here."
      onClick={() => openLogin({ reason: "gate" })}
      className="mt-3 flex flex-none items-center gap-3 rounded-fu-panel border-0 bg-fu-panel p-4 text-left text-fu-text"
    >
      <span aria-hidden="true" className="flex h-10 w-10 flex-none items-center justify-center rounded-fu-round bg-fu-chip">
        <IconWallet size={20} />
      </span>
      <span aria-hidden="true" className="flex min-w-0 flex-1 flex-col">
        <span className="text-fu-16 font-semibold leading-[22px]">Log in to supply and borrow</span>
        <span className="text-fu-14 text-fu-text-2">Your positions show here.</span>
      </span>
    </button>
  )
}

function Card({ data }: { data: LendListData }) {
  if (data.cardStatus === "off") return <LoggedOutCard />
  if (data.cardStatus === "loading") return <SkeletonCard />
  if (data.cardStatus === "error" || !data.card) {
    return (
      <TextCard
        action={
          <Button variant="secondary" size="lg" onClick={data.refresh}>
            Try again
          </Button>
        }
      >
        Couldn’t load your lending.
      </TextCard>
    )
  }
  if (data.card.isNew) return <TextCard>Supply an asset to start earning. What you supply can also back a loan.</TextCard>
  return <FullCard card={data.card} />
}

// ---------------------------------------------------------------------------------------------------------------
// List
// ---------------------------------------------------------------------------------------------------------------
function rowSub(row: ListRow): string {
  if (row.youBorrow !== null) return `You borrow ${row.youBorrow} ${row.symbol}`
  if (row.youSupply !== null) return `You supply ${row.youSupply} ${row.symbol}`
  return row.idle ? "No supply yet" : `${row.totalText} supplied`
}

/**
 * One market. The name starts 16px after the 40px logo (72px from the screen edge, the Portfolio column). A market you supply to
 * or borrow from shows it in the white sub line ("You supply …", "You borrow …") and with a dot on its logo: green for a supply,
 * amber for a borrow (a borrow wins, as in the sub line). The dot makes your markets easy to find in a long list.
 */
function Row({ row }: { row: ListRow }) {
  const own = row.youBorrow !== null || row.youSupply !== null
  return (
    <Link
      href={marketHref(row.symbol)}
      className="-mx-2 flex h-16 flex-none items-center gap-4 rounded-fu-block px-2 text-fu-text hover:bg-fu-panel active:bg-fu-panel"
    >
      <MarketLogoWithDot row={row} size={40} />
      <div className="flex min-w-0 flex-1 flex-col">
        <span className={cn("truncate text-fu-16 font-semibold leading-5", row.idle && "text-fu-text-2")}>{row.symbol}</span>
        <span className={cn("truncate text-fu-13", own ? "text-fu-text" : "text-fu-text-2")}>{rowSub(row)}</span>
      </div>
      <div className="flex flex-none flex-col items-end">
        <span className={cn("text-fu-16 font-semibold", row.idle && "text-fu-text-2")}>{row.idle ? MISSING : pct(row.supplyApy)}</span>
        <span className="text-fu-13 leading-4 text-fu-text-2">{row.idle ? "" : `Borrow ${pct(row.borrowApy)}`}</span>
      </div>
    </Link>
  )
}

function SkeletonListRow() {
  return (
    <div aria-hidden="true" className="flex h-16 flex-none items-center gap-3">
      <Skeleton circle w={40} />
      <span className="flex flex-1 flex-col gap-1.5">
        <Skeleton w={80} h={14} />
        <Skeleton w={120} h={10} faint />
      </span>
      <span className="flex flex-col items-end gap-1.5">
        <Skeleton w={56} h={16} />
        <Skeleton w={80} h={10} faint />
      </span>
    </div>
  )
}

function SortSheet({ open, onOpenChange, current, onPick }: { open: boolean; onOpenChange: (open: boolean) => void; current: SortKey; onPick: (key: SortKey) => void }) {
  // The sheet does not move the focus in by itself: the picked option takes it when the list mounts, so the arrow keys work at once.
  const focusOnMount = useCallback((el: HTMLElement | null) => el?.focus({ preventScroll: true }), [])
  // A list box: the arrow keys, Home and End move the focus, Enter or Space picks (a pick closes the sheet).
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const keys = ["ArrowDown", "ArrowRight", "ArrowUp", "ArrowLeft", "Home", "End"]
    if (!keys.includes(event.key)) return
    const options = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('[role="option"]'))
    const at = options.indexOf(document.activeElement as HTMLElement)
    const last = options.length - 1
    const next = event.key === "Home" ? 0 : event.key === "End" ? last : event.key === "ArrowDown" || event.key === "ArrowRight" ? Math.min(last, at + 1) : Math.max(0, at - 1)
    event.preventDefault()
    options[next]?.focus()
  }
  return (
    <Sheet open={open} onOpenChange={onOpenChange} title="Sort by">
      <div role="listbox" aria-label="Sort by" onKeyDown={onKeyDown} className="flex flex-col gap-0.5">
        {MOBILE_SORTS.map((o) => {
          const on = o.key === current
          return (
            <button
              key={o.key}
              type="button"
              role="option"
              aria-selected={on}
              tabIndex={on ? 0 : -1}
              ref={on ? focusOnMount : undefined}
              onClick={() => onPick(o.key)}
              className={cn(
                "-mx-2 flex h-[52px] items-center justify-between rounded-fu-block border-0 px-3 text-fu-16 font-semibold text-fu-text hover:bg-fu-chip",
                on ? "bg-fu-hover" : "bg-transparent"
              )}
            >
              {o.label}
              {on && <IconCheck size={18} />}
            </button>
          )
        })}
      </div>
    </Sheet>
  )
}

export function MobileLend({ data, sort, setSort }: { data: LendListData; sort: SortState; setSort: (next: SortState) => void }) {
  const [sortOpen, setSortOpen] = useState(false)
  const key = mobileKey(sort.key)
  const current = MOBILE_SORTS.find((o) => o.key === key) ?? MOBILE_SORTS[0]
  // Mobile sorts highest first only.
  const rows = sortRows(data.rows, key, "desc")
  // The "Test tokens" and "Example data" row only exists on a test build: with the faucet switched off and live rates (production)
  // there is nothing to say, so the row goes and the card moves up.
  const faucet = useFaucetAvailability().enabled
  const testRow = faucet || data.isExampleRates
  return (
    <div className="flex min-h-0 flex-1 flex-col lg:hidden">
      <MobileTopBar />
      {testRow && (
        <div className="mt-2 flex h-7 flex-none items-center justify-between gap-2">
          {faucet ? <TestTokensLine layout="mobile" /> : <span />}
          {data.isExampleRates && <ExampleDataChip />}
        </div>
      )}
      <Card data={data} />
      <div className="mt-3 flex h-11 flex-none items-center justify-between">
        <h2 className="m-0 text-fu-17 font-bold text-fu-text">Markets</h2>
        <button
          type="button"
          aria-haspopup="dialog"
          aria-label={`Sort markets, by ${current.label}`}
          onClick={() => setSortOpen(true)}
          className="-mr-3 flex h-11 items-center gap-1 rounded-fu-pill border-0 bg-transparent pl-4 pr-3 text-fu-14 font-semibold text-fu-text-2"
        >
          Sort: <span className="text-fu-text">{current.label}</span>
        </button>
      </div>
      <div
        aria-busy={data.status === "loading" || undefined}
        aria-label={data.status === "loading" ? "Loading lending markets" : undefined}
        className="fu-no-scrollbar flex min-h-0 flex-1 flex-col overflow-y-auto overflow-x-hidden overscroll-contain"
        style={{ paddingBottom: TABBAR_SPACE }}
      >
        {data.status === "ready" && rows.map((row) => <Row key={row.symbol} row={row} />)}
        {data.status === "loading" && Array.from({ length: 6 }, (_, i) => <SkeletonListRow key={i} />)}
        {data.status === "error" && (
          <ErrorState
            variant="list"
            className="h-60 flex-none"
            title="Couldn’t load lending markets."
            action={
              <Button variant="secondary" size="lg" onClick={data.refresh}>
                Try again
              </Button>
            }
          />
        )}
      </div>
      <SortSheet
        open={sortOpen}
        onOpenChange={setSortOpen}
        current={key}
        onPick={(next) => {
          setSort({ key: next, dir: "desc" })
          setSortOpen(false)
        }}
      />
    </div>
  )
}
