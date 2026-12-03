"use client"

/**
 * Lend list, desktop layout (1024px and wider): "Your lending" card, risk alert and the markets table.
 * Boards: L2-Lend, N-Lend-Loading, N-Lend-New, N-Lend-Risk, N-Lend-Debt, N-Global-LoggedOut-Lend.
 * No page scroll: only the table rows scroll.
 */
import Link from "next/link"
import type { ReactNode } from "react"

import { useFaucetAvailability } from "@/fusion/data"
import { formatHf, hfTier } from "@/fusion/lib/hf"
import { cn } from "@/fusion/lib/cn"
import { MISSING } from "@/fusion/lib/format"
import { timeAgo, useNow } from "@/fusion/lib/time"
import { openLogin } from "@/fusion/state/overlays"
import {
  Button,
  ErrorState,
  IconAlertTriangle,
  IconArrowDown,
  IconArrowUp,
  IconButton,
  IconRefresh,
  IconWallet,
  LiquidationRiskBar,
  Skeleton,
} from "@/fusion/ui"

import { defaultDir, marketHref, pct, riskText, sortRows, type LendCard, type ListRow, type SortDir, type SortKey } from "./model"
import { ExampleDataChip, MarketLogoWithDot, TestTokensLine } from "./parts"
import type { LendListData } from "./use-lend-list"
import { UtilizationBar } from "./util-bar"

const GRID = "grid-cols-[minmax(220px,1.6fr)_1fr_1fr_1fr_168px_0.8fr_168px]"

const COLUMNS: ReadonlyArray<{ key: SortKey; label: string }> = [
  { key: "asset", label: "Asset" },
  { key: "s", label: "Supply APY" },
  { key: "b", label: "Borrow APY" },
  { key: "total", label: "Total supplied" },
  { key: "util", label: "Utilization" },
  { key: "ltv", label: "Max LTV" },
]

export interface SortState {
  key: SortKey
  dir: SortDir
}

// ---------------------------------------------------------------------------------------------------------------
// Markets toolbar
// ---------------------------------------------------------------------------------------------------------------
function MarketsToolbar({ data }: { data: LendListData }) {
  const now = useNow()
  // "Test tokens" only exists on a test build: with the faucet switched off (production) it goes, as on mobile.
  const faucet = useFaucetAvailability().enabled
  return (
    <div className="flex h-10 flex-none items-center justify-between gap-4 px-4">
      <div className="flex items-center gap-3">
        {faucet && <TestTokensLine layout="desktop" />}
        {data.isExampleRates && <ExampleDataChip />}
      </div>
      <div className="flex items-center gap-2 text-fu-13 text-fu-text-2">
        {data.updatedAt !== null && <span>Updated {timeAgo(data.updatedAt, now)}</span>}
        <IconButton aria-label="Refresh lending markets" tone="chip" size={40} aria-busy={data.refreshing || undefined} onClick={data.refresh}>
          <IconRefresh size={18} className={data.refreshing ? "fu-spin" : undefined} />
        </IconButton>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------------------------------------------
// "Your lending" card
// ---------------------------------------------------------------------------------------------------------------
function Block({ label, first, skeleton, children }: { label: string; first?: boolean; skeleton: boolean; children: ReactNode }) {
  return (
    <div
      className={cn(
        // Below 1280 the suffix sits under the value (it does not fit beside it); the blocks start at the top, so every label keeps
        // one line across the card.
        "flex min-w-0 flex-1 flex-col gap-1 self-stretch",
        !first && "border-0 border-l border-solid border-fu-line-strong pl-4 xl:pl-6"
      )}
    >
      <span className="text-fu-13 text-fu-text-2">{label}</span>
      {skeleton ? (
        <Skeleton w={120} h={28} className="my-1" />
      ) : (
        <span className="flex min-w-0 flex-col items-start whitespace-nowrap xl:flex-row xl:items-baseline xl:gap-2">{children}</span>
      )}
    </div>
  )
}

const Value = ({ children, color }: { children: ReactNode; color?: string }) => (
  // 800 like every big money number (Portfolio net worth, Trade price, the mobile Lend card).
  <span className="whitespace-nowrap text-fu-28 font-extrabold tracking-[-0.01em]" style={color ? { color } : undefined}>
    {children}
  </span>
)
const Suffix = ({ children, color }: { children: ReactNode; color?: string }) => (
  <span className="text-fu-14 font-semibold text-fu-text-2" style={color ? { color } : undefined}>
    {children}
  </span>
)

function FullCard({ card, loading }: { card: LendCard | null; loading: boolean }) {
  const tier = hfTier(card?.healthFactor)
  const debt = card?.paying !== null && card?.paying !== undefined
  return (
    <section
      aria-label="Your lending"
      aria-busy={loading || undefined}
      className="flex flex-none flex-col gap-4 rounded-fu-panel bg-fu-panel px-6 pb-5 pt-[19px]"
    >
      <div className="flex">
        <Block label="Supplied" first skeleton={loading}>
          <Value>{card?.supplied}</Value>
        </Block>
        <Block label="Earning" skeleton={loading}>
          <Value>{card?.earning}</Value>
        </Block>
        <Block label="Borrowed" skeleton={loading}>
          <Value>{card?.borrowed}</Value>
          {debt && <Suffix>Paying {card?.paying}</Suffix>}
        </Block>
        <Block label="Can borrow" skeleton={loading}>
          <Value>{card?.canBorrow}</Value>
          {card?.collateralOff && <Suffix>Collateral off</Suffix>}
        </Block>
        <Block label="Health factor" skeleton={loading}>
          <Value color={tier.color}>{formatHf(card?.healthFactor)}</Value>
          {tier.tier !== "none" && <Suffix color={tier.color}>{tier.label}</Suffix>}
        </Block>
      </div>
      {/* The full width bar under the stats, the same as on mobile. */}
      {loading ? <Skeleton w="100%" h={8} faint /> : <LiquidationRiskBar value={card?.healthFactor} />}
    </section>
  )
}

function OneLineCard({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <section aria-label="Your lending" className="flex h-16 flex-none items-center justify-between gap-4 rounded-fu-panel bg-fu-panel pl-6 pr-4 text-fu-15 text-fu-text">
      <span>{children}</span>
      {action}
    </section>
  )
}

function LoggedOutCard() {
  return (
    <section aria-label="Your lending" className="flex h-[72px] flex-none items-center gap-4 rounded-fu-panel bg-fu-panel pl-5 pr-4">
      <span aria-hidden="true" className="flex h-10 w-10 flex-none items-center justify-center rounded-fu-round bg-fu-chip text-fu-text">
        <IconWallet size={20} />
      </span>
      <p className="m-0 min-w-0 flex-1 text-fu-14">
        <span className="font-semibold">Log in to supply and borrow.</span> <span className="text-fu-text-2">Your positions show here.</span>
      </p>
      <Button variant="secondary" size="md" className="px-5" onClick={() => openLogin({ reason: "gate" })}>
        Log in
      </Button>
    </section>
  )
}

function Card({ data }: { data: LendListData }) {
  if (data.cardStatus === "off") return <LoggedOutCard />
  if (data.cardStatus === "error") {
    return (
      <OneLineCard
        action={
          <Button variant="secondary" size="md" className="px-5" onClick={data.refresh}>
            Try again
          </Button>
        }
      >
        Couldn’t load your lending.
      </OneLineCard>
    )
  }
  if (data.cardStatus === "ready" && data.card?.isNew) return <OneLineCard>Supply an asset to start earning. What you supply can also back a loan.</OneLineCard>
  return <FullCard card={data.cardStatus === "ready" ? data.card : null} loading={data.cardStatus === "loading"} />
}

function RiskAlert({ card }: { card: LendCard }) {
  return (
    <div role="alert" className="mt-2 flex h-14 flex-none items-center gap-3 rounded-fu-panel bg-fu-panel pl-6 pr-3">
      <span className="flex flex-none text-fu-down">
        <IconAlertTriangle size={20} />
      </span>
      <span className="min-w-0 flex-1 text-fu-14 font-semibold">{riskText(card)}</span>
      <Button asChild variant="secondary" className="h-9">
        <Link href={marketHref(card.debtSymbol, "repay")}>Repay {card.debtSymbol}</Link>
      </Button>
    </div>
  )
}

// ---------------------------------------------------------------------------------------------------------------
// Table
// ---------------------------------------------------------------------------------------------------------------
function SortHead({ col, sort, onSort }: { col: (typeof COLUMNS)[number]; sort: SortState; onSort: (key: SortKey) => void }) {
  const active = sort.key === col.key
  const left = col.key === "asset"
  return (
    <div role="columnheader" aria-sort={active ? (sort.dir === "asc" ? "ascending" : "descending") : "none"} className={cn("flex h-full min-w-0 items-center", left ? "justify-start" : "justify-end")}>
      <button
        type="button"
        onClick={() => onSort(col.key)}
        aria-label={active ? `Sorted by ${col.label}, ${sort.dir === "asc" ? "lowest first" : "highest first"}` : `Sort by ${col.label}`}
        className={cn(
          "flex h-full items-center gap-1 whitespace-nowrap border-0 bg-transparent p-0 text-[13px] font-medium leading-[normal] hover:text-fu-text",
          active ? "text-fu-text" : "text-fu-text-2"
        )}
      >
        {col.label}
        {active && (sort.dir === "asc" ? <IconArrowUp size={12} strokeWidth={2.5} /> : <IconArrowDown size={12} strokeWidth={2.5} />)}
      </button>
    </div>
  )
}

const dash = <span className="text-fu-text-2">{MISSING}</span>

function Row({ row, loggedIn }: { row: ListRow; loggedIn: boolean }) {
  const own = row.youBorrow !== null || row.youSupply !== null
  const sub = row.youBorrow !== null ? `You borrow ${row.youBorrow}` : row.youSupply !== null ? `You supply ${row.youSupply}` : row.name
  const supplyAria = loggedIn ? `Supply ${row.symbol}` : `Log in to supply ${row.symbol}`
  const borrowAria = loggedIn ? `Borrow ${row.symbol}` : `Log in to borrow ${row.symbol}`
  return (
    <div role="row" className={cn("relative grid h-[72px] flex-none items-center gap-x-4 rounded-fu-block px-4 text-[14px] leading-[normal] text-fu-text hover:bg-fu-panel", GRID)}>
      <div role="cell" className="flex min-w-0 items-center gap-3">
        <Link href={marketHref(row.symbol)} aria-label={`Open ${row.symbol} market`} className="absolute inset-0 rounded-fu-block" />
        <MarketLogoWithDot row={row} size={36} />
        <div className="flex min-w-0 flex-col">
          <span className="text-[14px] font-bold leading-5">{row.symbol}</span>
          <span className={cn("truncate text-[13px] leading-4", own ? "text-fu-text" : "text-fu-text-2")}>{sub}</span>
        </div>
      </div>
      <div role="cell" className={cn("text-right", row.idle ? "whitespace-nowrap text-fu-text-2" : "text-fu-16 font-semibold")}>
        {row.idle ? "No supply yet" : pct(row.supplyApy)}
      </div>
      <div role="cell" className="text-right">
        {row.idle ? dash : pct(row.borrowApy)}
      </div>
      <div role="cell" className="text-right">
        {row.totalText}
      </div>
      <div role="cell" className="flex items-center justify-end gap-2" aria-label={row.idle ? undefined : `Utilization ${pct(row.utilization, 1)}`}>
        {row.idle ? (
          dash
        ) : (
          <>
            <UtilizationBar value={row.utilization} />
            <span className="w-11 text-right">{pct(row.utilization, 1)}</span>
          </>
        )}
      </div>
      <div role="cell" className="text-right">
        {Math.round(row.ltv)}%
      </div>
      <div role="cell" className="relative flex justify-end gap-2">
        {loggedIn ? (
          <Button asChild variant="secondary" size="sm" className="leading-[normal]">
            <Link href={marketHref(row.symbol, "supply")} aria-label={supplyAria}>
              Supply
            </Link>
          </Button>
        ) : (
          <Button variant="secondary" size="sm" className="leading-[normal]" aria-label={supplyAria} onClick={() => openLogin({ reason: "supply" })}>
            Supply
          </Button>
        )}
        {!row.canBorrow ? (
          <Button
            variant="secondary"
            size="sm"
            disabled
            aria-label={row.idle ? `Nothing to borrow in ${row.symbol}` : `Borrowing is off for ${row.symbol}`}
            className="cursor-not-allowed leading-[normal] text-fu-text-2 opacity-100"
          >
            Borrow
          </Button>
        ) : loggedIn ? (
          <Button asChild variant="secondary" size="sm" className="leading-[normal]">
            <Link href={marketHref(row.symbol, "borrow")} aria-label={borrowAria}>
              Borrow
            </Link>
          </Button>
        ) : (
          <Button variant="secondary" size="sm" className="leading-[normal]" aria-label={borrowAria} onClick={() => openLogin({ reason: "borrow" })}>
            Borrow
          </Button>
        )}
      </div>
    </div>
  )
}

function SkeletonRow() {
  return (
    <div aria-hidden="true" className={cn("grid h-[72px] flex-none items-center gap-x-4 px-4", GRID)}>
      <div className="flex items-center gap-3">
        <Skeleton circle w={36} />
        <span className="flex flex-col gap-1.5">
          <Skeleton w={72} h={12} />
          <Skeleton w={120} h={10} faint />
        </span>
      </div>
      <Skeleton w={56} h={14} className="justify-self-end" />
      <Skeleton w={48} h={12} faint className="justify-self-end" />
      <Skeleton w={64} h={12} faint className="justify-self-end" />
      <Skeleton w={116} h={12} faint className="justify-self-end" />
      <Skeleton w={36} h={12} faint className="justify-self-end" />
      <Skeleton w={156} h={32} faint className="justify-self-end" />
    </div>
  )
}

function Table({ data, sort, onSort }: { data: LendListData; sort: SortState; onSort: (key: SortKey) => void }) {
  const rows = sortRows(data.rows, sort.key, sort.dir)
  return (
    <div className="mt-2 flex min-h-0 flex-col rounded-fu-panel p-2">
      <MarketsToolbar data={data} />
      <div role="table" aria-label="Lending markets" className="flex min-h-0 flex-col">
        <div role="row" className={cn("grid h-9 flex-none items-center gap-x-4 rounded-[10px] bg-[color:var(--fu-table-head,var(--panel))] px-4", GRID)}>
          {COLUMNS.map((c) => (
            <SortHead key={c.key} col={c} sort={sort} onSort={onSort} />
          ))}
          <span role="columnheader" aria-label="Actions" />
        </div>
        {data.status !== "error" && (
          <div
            role="rowgroup"
            aria-busy={data.status === "loading" || undefined}
            aria-label={data.status === "loading" ? "Loading lending markets" : undefined}
            className="fu-no-scrollbar flex min-h-0 flex-col overflow-y-auto overscroll-contain"
          >
            {data.status === "ready" && rows.map((row) => <Row key={row.symbol} row={row} loggedIn={data.session === "loggedIn"} />)}
            {data.status === "loading" && Array.from({ length: 6 }, (_, i) => <SkeletonRow key={i} />)}
          </div>
        )}
      </div>
      {data.status === "error" && (
        <ErrorState
          variant="list"
          className="h-[432px]"
          title="Couldn’t load lending markets."
          action={
            <Button variant="secondary" size="md" className="px-5" onClick={data.refresh}>
              Try again
            </Button>
          }
        />
      )}
    </div>
  )
}

export function DesktopLend({ data, sort, setSort }: { data: LendListData; sort: SortState; setSort: (next: SortState) => void }) {
  // The same header again changes the direction. A new header starts in its own direction.
  const onSort = (key: SortKey) => setSort(sort.key === key ? { key, dir: sort.dir === "asc" ? "desc" : "asc" } : { key, dir: defaultDir(key) })
  return (
    <div className="hidden min-h-0 flex-1 flex-col lg:flex">
      <Card data={data} />
      {data.cardStatus === "ready" && data.card?.risk && <RiskAlert card={data.card} />}
      <Table data={data} sort={sort} onSort={onSort} />
    </div>
  )
}
