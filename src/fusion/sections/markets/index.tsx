"use client"

/**
 * `/markets`: the token list. Desktop is a table and mobile is a list. The page reads its state from the URL (`tab`, `sort`, `dir`,
 * `mcap`, `liq`, `chg`, `q`) and the data from the hooks of the `market`, `watchlist`, `settings`, `portfolio` and `swap` services.
 * Doc: docs/frontend/10-markets.md. Boards: design-v2/docs/01-markets.md.
 */
import { useCallback, useEffect, useRef, useState } from "react"

import { usePrefs, useIsLoggedIn, useSetPrefs } from "@/fusion/data"
import { useIsDesktop } from "@/fusion/lib/useIsDesktop"

import { DesktopMarkets } from "./desktop"
import { COLUMNS, visibleColumns, type ColumnKey } from "./helpers"
import { MobileMarkets } from "./mobile"
import { useMarketsParams } from "./params"
import { AmountSheet, NotEnoughMonSheet, QuickBuyProvider, useQuickBuyController } from "./quick-buy"
import { SortFilterOverlay } from "./sort-filter"
import type { MarketsUi } from "./types"
import { useDebounced, useMarketsView } from "./use-markets"

const URL_DELAY_MS = 300
/** The 7d source answered with nothing (module state, lives as long as the page). */
let sparksKnownMissing = false

/** `/markets`. Reads its own query with `useSearchParams()`: the route file wraps it in `<Suspense>`. */
export function MarketsPage() {
  const desktop = useIsDesktop()
  const loggedIn = useIsLoggedIn()
  const { params, update, clearSortFilter } = useMarketsParams()

  // The Filter tokens field. The rows follow the text after a short pause, and the URL gets it after the same pause.
  const [qText, setQText] = useState(params.q)
  const qApplied = useDebounced(qText)
  const lastWritten = useRef(params.q)
  useEffect(() => {
    // Back and Forward change the URL: the field follows.
    if (params.q !== lastWritten.current) {
      lastWritten.current = params.q
      setQText(params.q)
    }
  }, [params.q])
  useEffect(() => {
    const id = window.setTimeout(() => {
      if (qText.trim() !== lastWritten.current) {
        lastWritten.current = qText.trim()
        update({ q: qText.trim() }, "replace")
      }
    }, URL_DELAY_MS)
    return () => window.clearTimeout(id)
  }, [qText, update])

  const view = useMarketsView(params, qApplied)

  // Columns: a device value. The 7d column needs a data source, which the live list does not have yet.
  const prefs = usePrefs().data
  const setPrefs = useSetPrefs()
  const columns = visibleColumns(prefs?.marketColumns ?? ["price", "chg", "vol", "liq", "mcap", "spark"])
  const toggleColumn = useCallback(
    (key: ColumnKey) => {
      const next = new Set(columns)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      setPrefs.mutate({ marketColumns: COLUMNS.map((c) => c.key).filter((k) => next.has(k)) })
    },
    [columns, setPrefs]
  )
  // The 7d column shows unless the source is known to be missing (a finished read that returned no series). The answer is kept for the
  // page life, so the column does not flash on the next visit.
  const [sparkMissing, setSparkMissing] = useState(sparksKnownMissing)
  useEffect(() => {
    if (Object.keys(view.sparks).length > 0) sparksKnownMissing = false
    else if (view.sparksMissing) sparksKnownMissing = true
    else return
    setSparkMissing(sparksKnownMissing)
  }, [view.sparks, view.sparksMissing])
  const sparkSource = !sparkMissing

  // Sort and filter opens from a button without a Radix trigger, so the page returns the focus to that button itself.
  const [sortOpen, setSortOpenState] = useState(false)
  const sortOpener = useRef<HTMLElement | null>(null)
  const setSortOpen = useCallback((open: boolean) => {
    if (open && document.activeElement instanceof HTMLElement) sortOpener.current = document.activeElement
    setSortOpenState(open)
  }, [])
  const wasSortOpen = useRef(false)
  useEffect(() => {
    if (sortOpen) {
      wasSortOpen.current = true
      return
    }
    if (!wasSortOpen.current) return
    wasSortOpen.current = false
    // Radix moves the focus on close in a 0 ms timer. This runs after it.
    const id = window.setTimeout(() => {
      const el = sortOpener.current
      if (el?.isConnected) el.focus({ preventScroll: true })
    }, 30)
    return () => window.clearTimeout(id)
  }, [sortOpen])
  const [filterOpen, setFilterOpenState] = useState(!!params.q)
  const setFilterOpen = useCallback((open: boolean) => setFilterOpenState(open), [])
  // A text in the URL (a shared link, Back) opens the mobile field.
  useEffect(() => {
    if (params.q) setFilterOpenState(true)
  }, [params.q])

  const qb = useQuickBuyController(desktop)

  const ui: MarketsUi = {
    params,
    update,
    clearSortFilter,
    view,
    qText,
    setQText,
    columns,
    toggleColumn,
    sparkSource,
    sortOpen,
    setSortOpen,
    filterOpen,
    setFilterOpen,
    loggedIn,
    tryAgainPrimary: loggedIn,
  }

  return (
    <QuickBuyProvider value={qb}>
      <div className="flex min-h-0 flex-1 flex-col">
        <h1 className="sr-only">Markets</h1>
        {desktop ? <DesktopMarkets ui={ui} /> : <MobileMarkets ui={ui} />}
      </div>
      {!desktop && <AmountSheet />}
      {!desktop && <NotEnoughMonSheet />}
      <SortFilterOverlay ui={ui} />
    </QuickBuyProvider>
  )
}
