"use client"

/**
 * The account tables: the desktop section (tabs, list or grid, refresh) and the mobile sections.
 * Balances and Lending are built here. Open orders, Fill history and Order history come from the limit section
 * (`OpenOrdersTable`, `OrderHistoryTable`). Deposits & withdrawals is `TransfersTable` (transfers.tsx).
 */
import { useEffect } from "react"

import { getMode, isEnabled, useFaucetAvailability, useOpenOrders, useTransfers } from "@/fusion/data"
import { cn } from "@/fusion/lib/cn"
import { IconButton, IconGrid, IconList, IconSync, Segmented, Tabs } from "@/fusion/ui"

import { useFillRows, useHistoryRows } from "../limit/hooks"
import { OpenOrdersTable, OrderHistoryTable } from "../limit/tables"
import { BalancesList, BalancesSkeleton, EmptyBlock, ErrorBlock } from "./balances"
import { BreakdownBody, tokensDetected } from "./cards"
import { LendingSection } from "./lending"
import { TransfersTable } from "./transfers"
import type { Holdings, Refresher } from "./use-portfolio"
import { EMPTY_COPY, visibleTabs, type SectionId } from "./util"

export type ViewMode = "list" | "grid"

const VIEW_OPTIONS = [
  { value: "list" as const, label: <IconList size={16} />, ariaLabel: "List view" },
  { value: "grid" as const, label: <IconGrid size={16} />, ariaLabel: "Grid view" },
]

function ViewToggle({ view, onView }: { view: ViewMode; onView: (v: ViewMode) => void }) {
  return (
    <Segmented
      aria-label="List or grid view"
      size="sm"
      value={view}
      onValueChange={onView}
      options={VIEW_OPTIONS}
      itemClassName="w-7 px-0"
    />
  )
}

interface ContentProps {
  tab: SectionId
  layout: "desktop" | "mobile"
  view: ViewMode
  hidden: boolean
  holdings: Holdings
  refreshing: boolean
}

/**
 * The empty state of Open orders, Fill history and Order history. One centred block (icon, title, body) like the Balances and
 * Lending tabs. On mobile it sits on its own panel, because the limit tables bring a panel only when they hold rows.
 */
function LimitEmpty({ tab, layout }: { tab: "open" | "fills" | "orders" | "transfers"; layout: "desktop" | "mobile" }) {
  const copy = EMPTY_COPY[tab]
  const block = <EmptyBlock layout={layout} title={copy.title} body={copy.body} />
  return layout === "mobile" ? <div className="flex flex-none flex-col rounded-fu-panel bg-fu-panel">{block}</div> : block
}

/** Open orders. Without the limit service (production today) the tab is hidden; a deep link that still lands here shows the empty state, never a blank panel. */
function OpenTab({ layout }: { layout: "desktop" | "mobile" }) {
  if (!isEnabled("limit")) return <LimitEmpty tab="open" layout={layout} />
  return <OpenTabInner layout={layout} />
}

function OpenTabInner({ layout }: { layout: "desktop" | "mobile" }) {
  const query = useOpenOrders()
  if (query.data !== undefined && query.data.length === 0) return <LimitEmpty tab="open" layout={layout} />
  return <OpenOrdersTable layout={layout} chrome={false} />
}

function FillsTab({ layout }: { layout: "desktop" | "mobile" }) {
  const list = useFillRows()
  if (!list.loading && !list.error && list.rows.length === 0) return <LimitEmpty tab="fills" layout={layout} />
  return <OrderHistoryTable layout={layout} sub="fills" chrome={false} />
}

function OrdersTab({ layout }: { layout: "desktop" | "mobile" }) {
  const list = useHistoryRows()
  if (!list.loading && !list.error && list.rows.length === 0) return <LimitEmpty tab="orders" layout={layout} />
  return <OrderHistoryTable layout={layout} sub="orders" chrome={false} />
}

function TransfersTab({ layout }: { layout: "desktop" | "mobile" }) {
  const query = useTransfers()
  if (query.data !== undefined && query.data.length === 0) return <LimitEmpty tab="transfers" layout={layout} />
  return <TransfersTable layout={layout} />
}

/** The tag of the three limit tabs while their rows are example rows: a live wallet next to the mock limit service (development). */
function limitIsExample(tab: SectionId): boolean {
  if (tab !== "open" && tab !== "fills" && tab !== "orders") return false
  return getMode("limit") === "mock" && getMode("portfolio") === "live"
}

function ExampleTag() {
  return <span className="inline-flex h-6 flex-none items-center rounded-fu-pill bg-fu-chip px-3 text-fu-13 font-semibold text-fu-text-2">Example data</span>
}

/** The content of one tab, for desktop and mobile. */
function TabContent({ tab, layout, view, hidden, holdings, refreshing }: ContentProps) {
  const faucet = useFaucetAvailability()
  if (tab === "balances") {
    if (holdings.status === "loading") return <BalancesSkeleton layout={layout} />
    if (holdings.status === "error") {
      return <ErrorBlock layout={layout} title="Couldn't load balances" body="Your funds are safe. This is a display problem." onRetry={holdings.refetch} />
    }
    if (holdings.rows.length === 0) {
      return (
        <EmptyBlock
          layout={layout}
          title={EMPTY_COPY.balances.title}
          body={EMPTY_COPY.balances.body}
          action={faucet.enabled ? { label: "Get test tokens", href: "/faucet" } : undefined}
        />
      )
    }
    return <BalancesList layout={layout} rows={holdings.rows} hidden={hidden} view={view} refreshing={refreshing} />
  }
  if (tab === "lending") return <LendingSection layout={layout} view={view} hidden={hidden} />
  if (tab === "open") return <OpenTab layout={layout} />
  if (tab === "fills") return <FillsTab layout={layout} />
  if (tab === "orders") return <OrdersTab layout={layout} />
  if (tab === "transfers") return <TransfersTab layout={layout} />
  // "breakdown" is a mobile tab. Desktop shows it above the account tables.
  return null
}

// ---------------------------------------------------------------------------------------------------------------
// Desktop
// ---------------------------------------------------------------------------------------------------------------
export interface DesktopTablesProps {
  tab: SectionId
  onTab: (tab: SectionId) => void
  view: ViewMode
  onView: (view: ViewMode) => void
  hidden: boolean
  holdings: Holdings
  refresher: Refresher
}

export function AccountTables({ tab, onTab, view, onView, hidden, holdings, refresher }: DesktopTablesProps) {
  // The icon spins while the first load runs too, as N-Portfolio-Loading draws it.
  const spinning = refresher.refreshing || holdings.status === "loading"
  return (
    <section aria-label="Account tables" className="flex min-h-0 flex-1 flex-col gap-2 overflow-hidden rounded-fu-panel p-4">
      <div className="flex h-8 flex-none items-center gap-2">
        <div className="fu-no-scrollbar min-w-0 flex-1 overflow-x-auto">
          <Tabs aria-label="Account tables" items={visibleTabs(true)} value={tab} onValueChange={onTab} size={32} idPrefix="pf-tab" />
        </div>
        {limitIsExample(tab) && <ExampleTag />}
        <ViewToggle view={view} onView={onView} />
        <IconButton aria-label={spinning ? "Refreshing" : "Refresh this tab"} aria-busy={spinning} size={32} tone="chip" onClick={refresher.refresh}>
          <IconSync size={16} className={cn(spinning && "fu-spin")} />
        </IconButton>
      </div>
      <div className="flex min-h-0 flex-1 flex-col" role="tabpanel" aria-labelledby={`pf-tab-${tab}`}>
        <TabContent tab={tab} layout="desktop" view={view} hidden={hidden} holdings={holdings} refreshing={refresher.refreshing} />
      </div>
    </section>
  )
}

// ---------------------------------------------------------------------------------------------------------------
// Mobile
// ---------------------------------------------------------------------------------------------------------------
export function MobileTabs({ tab, onTab }: { tab: SectionId; onTab: (tab: SectionId) => void }) {
  // The row scrolls sideways. Bring the selected tab into view on mount (a deep link) and when it changes.
  useEffect(() => {
    document.getElementById(`pf-m-tab-${tab}`)?.scrollIntoView({ inline: "center", block: "nearest" })
  }, [tab])
  return (
    <div className="fu-no-scrollbar fu-row-mask -mx-4 flex-none overflow-x-auto px-4">
      <div role="tablist" aria-label="Portfolio sections" className="flex w-max gap-2">
        {visibleTabs(false).map((t) => {
          const selected = t.value === tab
          return (
            <button
              key={t.value}
              type="button"
              role="tab"
              id={`pf-m-tab-${t.value}`}
              aria-selected={selected}
              onClick={() => onTab(t.value)}
              className={cn(
                "h-11 flex-none whitespace-nowrap rounded-fu-pill border-0 px-4 text-fu-14 font-semibold",
                selected ? "bg-fu-hover text-fu-text" : "bg-transparent text-fu-text-2 hover:bg-fu-chip hover:text-fu-text",
              )}
            >
              {t.label}
            </button>
          )
        })}
      </div>
    </div>
  )
}

export interface MobileSectionProps {
  tab: SectionId
  hidden: boolean
  holdings: Holdings
  refresher: Refresher
}

/** The content under the section tabs on mobile. Mobile always shows the list view: it has no list or grid toggle. */
export function MobileSection({ tab, hidden, holdings, refresher }: MobileSectionProps) {
  const view: ViewMode = "list"
  if (tab === "breakdown") {
    const status = holdings.status
    return (
      <section aria-label="Breakdown" className="flex flex-none flex-col gap-3">
        <div className="flex items-center justify-between">
          <span className="text-fu-17 font-bold leading-6">Breakdown</span>
          {status === "loaded" && holdings.tokenCount > 0 && <span className="text-fu-13 text-fu-text-2">{tokensDetected(holdings.tokenCount)}</span>}
        </div>
        <BreakdownBody status={status} mobile />
      </section>
    )
  }
  if (tab === "lending") return <LendingSection layout="mobile" view={view} hidden={hidden} />
  if (tab === "balances") {
    // The error and empty blocks carry their own padding (24 16 on the boards).
    const bare = holdings.status === "error" || (holdings.status === "loaded" && holdings.rows.length === 0)
    return (
      <section aria-label="Account tables" className={cn("flex flex-none flex-col gap-1 rounded-fu-panel", bare && "bg-fu-panel")} role="tabpanel" aria-labelledby="pf-m-tab-balances">
        <TabContent tab="balances" layout="mobile" view={view} hidden={hidden} holdings={holdings} refreshing={refresher.refreshing} />
      </section>
    )
  }
  return (
    // The limit tables mount here with `chrome={false}`: each row is a card of its own with the board's 16px padding.
    <section aria-label="Account tables" className="flex flex-none flex-col gap-3" role="tabpanel" aria-labelledby={`pf-m-tab-${tab}`}>
      {limitIsExample(tab) && (
        <div className="flex justify-end">
          <ExampleTag />
        </div>
      )}
      <TabContent tab={tab} layout="mobile" view={view} hidden={hidden} holdings={holdings} refreshing={refresher.refreshing} />
    </section>
  )
}

