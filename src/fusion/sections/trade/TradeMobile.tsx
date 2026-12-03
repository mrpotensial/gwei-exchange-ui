"use client"

/**
 * Trade, mobile (below 1024px). Pro (F-Trade-Mobile): header, price block, the Trade, Transactions and Tables tabs, and the
 * section. Lite is the swap card (F-Swap-Mobile). The active tab bar item cycles the three sections (state/trade.ts).
 */
import { useEffect, useRef } from "react"

import { useTradeView } from "@/fusion/data"
import { cn } from "@/fusion/lib/cn"
import { TABBAR_SPACE } from "@/fusion/shell/routes"
import { TRADE_SECTION_LABEL, TRADE_SECTIONS, useTradeSection } from "@/fusion/state/trade"

import { OrderTicket, SwapCard } from "../ticket"
import { LiteEmptyWallet, TablesMobile } from "./AccountTables"
import { ChartCardMobile } from "./chart/ChartCard"
import { TransactionsMobile } from "./OrderBook"
import { PairHeaderMobile } from "./PairHeader"
import { registrySymbol, symbolText } from "./lib"
import type { TradeViewProps } from "./TradeDesktop"

const SECTION_PANEL_ID = "trade-section-panel"
const sectionTabId = (s: string) => `trade-section-tab-${s}`

export function TradeMobile(props: TradeViewProps & { initialTables: boolean }) {
  const { view } = useTradeView()
  const { section, setSection } = useTradeSection()
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([])
  // Arrow keys, Home and End move between the tabs and select the one they land on (the tab pattern).
  const onTabKey = (e: React.KeyboardEvent, index: number) => {
    const last = TRADE_SECTIONS.length - 1
    const next = e.key === "ArrowRight" ? (index + 1) % (last + 1) : e.key === "ArrowLeft" ? (index + last) % (last + 1) : e.key === "Home" ? 0 : e.key === "End" ? last : -1
    if (next < 0) return
    e.preventDefault()
    tabRefs.current[next]?.focus()
    setSection(TRADE_SECTIONS[next])
  }
  // A new visit starts on Trade. A link with `?tab=` opens Tables.
  useEffect(() => {
    setSection(props.initialTables ? "tables" : "trade")
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.base])

  if (view === "lite") {
    return (
      // The Lite screen draws its own 16px side and 8px top padding (F-Swap-Mobile), so it cancels the shell's.
      <div className="fu-no-scrollbar -mx-4 -mt-2 flex min-h-0 flex-1 flex-col overflow-y-auto" style={{ paddingBottom: TABBAR_SPACE }}>
        <SwapCard pair={props.litePair} layout="mobile" />
        <LiteEmptyWallet layout="mobile" />
      </div>
    )
  }

  const baseSymbol = symbolText(props.stats?.pair.base.symbol ?? props.token?.symbol ?? registrySymbol(props.pair.base), props.pair.base)
  const quoteSymbol = symbolText(props.stats?.pair.quote.symbol ?? registrySymbol(props.pair.quote), props.pair.quote)
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <PairHeaderMobile base={props.base} stats={props.stats} loading={props.loading} />
      <div role="tablist" aria-label="Trade sections" className="mt-1.5 flex h-11 flex-none rounded-fu-pill bg-fu-chip">
        {TRADE_SECTIONS.map((s, i) => (
          <button
            key={s}
            ref={(el) => {
              tabRefs.current[i] = el
            }}
            id={sectionTabId(s)}
            type="button"
            role="tab"
            aria-selected={section === s}
            aria-controls={section === s ? SECTION_PANEL_ID : undefined}
            tabIndex={section === s ? 0 : -1}
            onClick={() => setSection(s)}
            onKeyDown={(e) => onTabKey(e, i)}
            className={cn("h-11 flex-1 rounded-fu-pill border-0 text-fu-15 font-semibold", section === s ? "bg-fu-hover text-fu-text" : "bg-transparent text-fu-text-2")}
          >
            {TRADE_SECTION_LABEL[s]}
          </button>
        ))}
      </div>
      {/* No gap in the Trade section: the mobile ticket has its own 8px top padding, so the form starts 8px under the chart card (F-Trade-Mobile). */}
      {section === "trade" && (
        <div id={SECTION_PANEL_ID} role="tabpanel" aria-labelledby={sectionTabId("trade")} className="fu-no-scrollbar -mx-4 mt-2 flex min-h-0 flex-1 flex-col overflow-y-auto px-4" style={{ paddingBottom: TABBAR_SPACE }}>
          <ChartCardMobile
            pair={props.pair}
            base={props.base}
            label={`${baseSymbol} / ${quoteSymbol}`}
            price={props.stats?.price ?? null}
            noData={props.unknown}
            loading={props.loading}
            baseSymbol={baseSymbol}
            wmon={props.wmon}
          />
          <OrderTicket pair={props.pair} layout="mobile" />
        </div>
      )}
      {section === "transactions" && (
        <div id={SECTION_PANEL_ID} role="tabpanel" aria-labelledby={sectionTabId("transactions")} className="flex min-h-0 flex-1 flex-col" style={{ paddingBottom: TABBAR_SPACE }}>
          <TransactionsMobile pair={props.pair} baseSymbol={baseSymbol} quoteSymbol={quoteSymbol} />
        </div>
      )}
      {section === "tables" && (
        <div id={SECTION_PANEL_ID} role="tabpanel" aria-labelledby={sectionTabId("tables")} className="flex min-h-0 flex-1 flex-col">
          <TablesMobile pair={props.pair} />
        </div>
      )}
    </div>
  )
}
