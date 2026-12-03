"use client"

/**
 * Trade, desktop (from 1024px): Pro (F-Trade) or Lite (the swap card). Pro: pair header, chart card, account tables, the order book
 * and trades panel (hideable), the order ticket and the token info at the right edge. The page never scrolls.
 */
import { useState } from "react"

import { usePrefs, useSetPrefs, useTradeView, type Address, type PairRef, type PairStats, type Token } from "@/fusion/data"

import { OrderTicket, SwapCard } from "../ticket"
import { AccountPanelDesktop, LiteEmptyWallet } from "./AccountTables"
import { ChartCardDesktop } from "./chart/ChartCard"
import { useMediaQuery } from "./hooks"
import { BookPanelDesktop } from "./OrderBook"
import { PairHeaderDesktop } from "./PairHeader"
import { TokenInfo } from "./TokenInfo"
import { registrySymbol, symbolText } from "./lib"

export interface TradeViewProps {
  base: Address
  pair: PairRef
  /** The pair for the Lite card: the pay token can come from `?from=`. */
  litePair: PairRef
  wmon: PairRef | null
  stats: PairStats | undefined
  loading: boolean
  unknown: boolean
  token: Token | null | undefined
}

export function TradeDesktop(props: TradeViewProps) {
  const { view } = useTradeView()
  const prefs = usePrefs().data
  const setPrefs = useSetPrefs()
  const wide = useMediaQuery("(min-width: 1280px)")
  // Between 1024 and 1279 px the panel starts hidden (BookHidden). A tap on the toggle is the user's choice for this visit.
  const [chosen, setChosen] = useState<boolean | null>(null)
  const panelOpen = chosen ?? (wide ? (prefs?.bookPanelOpen ?? true) : false)

  if (view === "lite") {
    return (
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto py-6">
        {/* my-auto, not justify-center: a short window then scrolls from the top instead of clipping the card. */}
        <div className="my-auto flex flex-col items-center gap-2">
          <SwapCard pair={props.litePair} layout="desktop" />
          <LiteEmptyWallet layout="desktop" />
        </div>
      </div>
    )
  }

  const baseSymbol = symbolText(props.stats?.pair.base.symbol ?? props.token?.symbol ?? registrySymbol(props.pair.base), props.pair.base)
  const quoteSymbol = symbolText(props.stats?.pair.quote.symbol ?? registrySymbol(props.pair.quote), props.pair.quote)
  const label = `${baseSymbol} / ${quoteSymbol}`

  return (
    <div className="flex min-h-0 flex-1 gap-2">
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <PairHeaderDesktop
          base={props.base}
          stats={props.stats}
          loading={props.loading}
          panelOpen={panelOpen}
          onTogglePanel={() => {
            setChosen(!panelOpen)
            setPrefs.mutate({ bookPanelOpen: !panelOpen })
          }}
        />
        <div className="flex min-h-0 flex-1 gap-2">
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <ChartCardDesktop
              pair={props.pair}
              base={props.base}
              label={label}
              price={props.stats?.price ?? null}
              noData={props.unknown}
              loading={props.loading}
              baseSymbol={baseSymbol}
              wmon={props.wmon}
            />
            <AccountPanelDesktop pair={props.pair} />
          </div>
          {panelOpen && <BookPanelDesktop pair={props.pair} baseSymbol={baseSymbol} quoteSymbol={quoteSymbol} />}
        </div>
      </div>
      <aside className="flex min-h-0 w-[340px] flex-none flex-col gap-2">
        <OrderTicket pair={props.pair} layout="desktop" />
        <TokenInfo base={props.base} token={props.token} unknown={props.unknown} loading={props.loading} />
      </aside>
    </div>
  )
}
