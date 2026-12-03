"use client"

/**
 * Everything the Lend list reads, in one hook: the market list, the wallet position, the session and a refresh that shows the
 * skeleton for a moment (L2-Lend: "Refresh lending markets"). UI reads data only through the hooks in `@/fusion/data`.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react"

import {
  getMode,
  useIdentity,
  useLendMarkets,
  useLendPosition,
  useLendStream,
  type LendMarket,
  type LendPosition,
} from "@/fusion/data"

import { buildRows, deriveCard, type LendCard, type ListRow } from "./model"

export type SessionStatus = "loading" | "loggedOut" | "loggedIn"
export type ListStatus = "loading" | "error" | "ready"
export type CardStatus = "off" | "loading" | "error" | "ready"

/** The skeleton stays at least this long after a refresh, so the reload is visible. */
const MIN_REFRESH_MS = 600

export interface LendListData {
  session: SessionStatus
  status: ListStatus
  markets: LendMarket[]
  rows: ListRow[]
  /** `true` shows the "Example data" chip. Live data: always `false`. Before the list arrives it is `true` in mock mode only. */
  isExampleRates: boolean
  updatedAt: number | null
  position: LendPosition | undefined
  /** `off` is logged out: the card shows the login line. */
  cardStatus: CardStatus
  card: LendCard | null
  refreshing: boolean
  refresh: () => void
}

export function useLendList(): LendListData {
  useLendStream()
  const identity = useIdentity()
  const marketsQ = useLendMarkets()
  const positionQ = useLendPosition()
  const [refreshing, setRefreshing] = useState(false)
  // While the list has not arrived (loading, or a list that never loaded) the chip follows the service mode: shown for mock data, hidden
  // live. The mode reads browser storage in development, so it is read after mount to keep the server and client markup the same.
  const [mockMode, setMockMode] = useState(false)
  useEffect(() => setMockMode(getMode("lend") === "mock"), [])
  const alive = useRef(true)
  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])

  const session: SessionStatus = identity.status === "loggedIn" ? "loggedIn" : identity.status === "loading" ? "loading" : "loggedOut"
  const { refetch: refetchMarkets } = marketsQ
  const { refetch: refetchPosition } = positionQ

  const refresh = useCallback(() => {
    setRefreshing(true)
    const started = Date.now()
    const jobs: Array<Promise<unknown>> = [refetchMarkets()]
    if (session === "loggedIn") jobs.push(refetchPosition())
    void Promise.allSettled(jobs).then(() => {
      window.setTimeout(() => {
        if (alive.current) setRefreshing(false)
      }, Math.max(0, MIN_REFRESH_MS - (Date.now() - started)))
    })
  }, [refetchMarkets, refetchPosition, session])

  const marketList = marketsQ.data
  // A failed background refetch keeps the rows that already show. The error state is for a list that never loaded.
  const status: ListStatus = refreshing ? "loading" : marketList ? "ready" : marketsQ.isError ? "error" : "loading"

  const position = session === "loggedIn" ? positionQ.data : undefined
  const cardStatus: CardStatus =
    session === "loggedOut"
      ? "off"
      : refreshing || session === "loading"
        ? "loading"
        : position
          ? "ready"
          : positionQ.isError
            ? "error"
            : "loading"

  const markets = useMemo(() => marketList?.markets ?? [], [marketList])
  const rows = useMemo(() => buildRows(markets, position), [markets, position])
  const card = useMemo(() => (position ? deriveCard(position) : null), [position])

  return {
    session,
    status,
    markets,
    rows,
    isExampleRates: marketList ? marketList.isExampleRates : mockMode,
    updatedAt: marketList?.updatedAt ?? null,
    position,
    cardStatus,
    card,
    refreshing,
    refresh,
  }
}
