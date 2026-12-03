/**
 * Trade page state that is not a data-layer value.
 *
 *   useTradeSection()      mobile Trade sections: Trade, Transactions, Tables
 *   useLastPair()          the pair `/trade` opens (device store, through the settings service)
 *   useRememberPair()      call it when a pair opens
 *   useTradeView()         Lite or Pro (re-export of the settings hook)
 *
 * Lite or Pro and the last pair are device preferences. The `settings` service owns them (`gwei_trading_mode`,
 * `gwei-last-pair`), so they work the same in live and in mock mode. This file adds no second copy.
 */
import { useCallback } from "react"
import { create } from "zustand"

import { usePrefs, useSetPrefs, useTradeView } from "../data/hooks/settings"
import type { PairRef } from "../data/types"

export { useTradeView }

export type TradeSection = "trade" | "transactions" | "tables"
export const TRADE_SECTIONS = ["trade", "transactions", "tables"] as const satisfies readonly TradeSection[]
export const TRADE_SECTION_LABEL: Record<TradeSection, string> = { trade: "Trade", transactions: "Transactions", tables: "Tables" }

interface TradeSectionState {
  section: TradeSection
  /** Counts every cycle event. A page that needs to react to a tap on the active tab (scroll to top) can watch it. */
  cycleCount: number
  setSection: (section: TradeSection) => void
  /** Next section: Trade, Transactions, Tables, Trade. The tab bar calls it when the active Trade tab is tapped. */
  cycle: () => void
}

export const useTradeSectionStore = create<TradeSectionState>((set, get) => ({
  section: "trade",
  cycleCount: 0,
  setSection: (section) => set({ section }),
  cycle: () => {
    const i = TRADE_SECTIONS.indexOf(get().section)
    set({ section: TRADE_SECTIONS[(i + 1) % TRADE_SECTIONS.length], cycleCount: get().cycleCount + 1 })
  },
}))

/** The mobile Trade section and its setter. Not persisted: a new visit starts on "Trade". */
export function useTradeSection(): { section: TradeSection; setSection: (s: TradeSection) => void; cycle: () => void; cycleCount: number } {
  const section = useTradeSectionStore((s) => s.section)
  const cycleCount = useTradeSectionStore((s) => s.cycleCount)
  const setSection = useTradeSectionStore((s) => s.setSection)
  const cycle = useTradeSectionStore((s) => s.cycle)
  return { section, setSection, cycle, cycleCount }
}

/** The pair that `/trade` opens. `pair` is `null` before the device value is known and when none is stored. */
export function useLastPair(): { pair: PairRef | null; ready: boolean } {
  const prefs = usePrefs().data
  return { pair: prefs?.lastPair ?? null, ready: !!prefs }
}

/** Remember a pair as the last one. The Trade page calls it when a valid pair loads. */
export function useRememberPair(): (pair: PairRef) => void {
  const { mutate } = useSetPrefs()
  return useCallback(
    (pair: PairRef) => {
      mutate({ lastPair: { base: pair.base, quote: pair.quote, pairAddress: pair.pairAddress ?? null } })
    },
    [mutate]
  )
}
