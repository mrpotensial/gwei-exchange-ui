/**
 * Portfolio hooks. Contract: ../contracts/portfolio.ts.
 *
 *   usePortfolioBalances(address?)   rows with USD, share and "in orders". Test tokens are flagged `isTest` and have no value.
 *   useNetWorth(address?)            one number for the account pill and the account menu rows. `usd` is null while no price is known.
 *   useNetWorthHistory(range)        chart points. `[]` in live mode until the backend exists: show the empty copy.
 *   useNetWorthChange(range)         change since the start of the range: amount, percent, direction. `null` with fewer than 2 points.
 *   usePortfolioBreakdown()          the Breakdown card: top 3 and "Other +n" above 4 tokens. Test tokens are left out.
 *   useOrderHistory(), useFills()    market rows from the portfolio service, plus limit rows in live mode when the limit service is on
 *   useTransfers()                   deposits and withdrawals of the active wallet, newest first
 *   useWithdrawQuote(to, amount, token?)   fee and Max for the Withdraw form (token: an ERC-20, MON when missing)
 *   useRecipientIsContract(address)   `true` when the Withdraw recipient holds contract code. No data when the read fails.
 *   useWithdraw(options)             run the Withdraw plan (after the review step)
 *   useDepositAddress()              the address and explorer link for the Deposit view and the QR code
 *
 * Merging the limit service. The portfolio adapter does not know limit orders. In live mode these hooks add them:
 * "in orders" from `limit.getReserved` (balance = available + in orders), and limit rows in the history and the fills.
 * In mock mode the portfolio mock already holds the scenario rows ("inorders", "partial"), so nothing is merged: that would count them twice.
 * A token whose whole balance sits in orders has no wallet row, so it gets no "in orders" line until the wallet holds some of it.
 */
import { useQuery } from "@tanstack/react-query"
import { useMemo } from "react"

import type { BalanceList, BalanceRow, FillRow, HistoryPoint, OrderHistoryRow, TransferRow, WithdrawParams } from "../contracts"
import { mulDec, percentOf, sumDec } from "../decimal-math"
import { keys } from "../keys"
import { getMode, isEnabled } from "../registry"
import { useActiveAddress, useAdapterContext, useNetwork, useService } from "../ServicesProvider"
import type { Address, Decimal, HistoryRange } from "../types"
import { usePlanRunner, type PlanRunnerOptions } from "./_plan"

/** Merge funds held by limit orders into the rows. */
function foldReserved(list: BalanceList, reserved: Partial<Record<string, string>>): BalanceList {
  const byAddress = new Map<string, string>()
  for (const [a, v] of Object.entries(reserved)) if (v !== undefined) byAddress.set(a.toLowerCase(), v)
  let touched = false
  const rows: BalanceRow[] = list.rows.map((row) => {
    const held = byAddress.get(row.token.address.toLowerCase())
    if (!held || row.token.isTest || !(Number(held) > 0)) return row
    touched = true
    const balance = sumDec([row.available, held])
    return { ...row, inOrders: held, balance, usd: row.price === null ? null : mulDec(balance, row.price) }
  })
  if (!touched) return list
  const known = rows.filter((r) => !r.token.isTest && r.usd !== null).map((r) => r.usd as string)
  const totalUsd = known.length > 0 ? sumDec(known) : null
  return {
    ...list,
    rows: rows.map((r) => ({ ...r, percent: r.usd !== null && totalUsd !== null && !r.token.isTest ? percentOf(r.usd, totalUsd) : r.percent })),
    totalUsd,
  }
}

function mergesLimit(): boolean {
  return getMode("portfolio") === "live" && isEnabled("limit")
}

/** Balances of the active wallet, or of `address`. Rows hold USD, share and "in orders". */
export function usePortfolioBalances(address?: Address | null) {
  const svc = useService("portfolio")
  const limit = useService("limit")
  const network = useNetwork()
  const active = useActiveAddress()
  const target = address === undefined ? active : address
  return useQuery({
    queryKey: keys.portfolio.balances(target, network),
    queryFn: async () => {
      const list = await svc.getBalances(target!)
      if (!mergesLimit()) return list
      // A limit service that does not answer must not hide the wallet. The rows then show no funds in orders.
      const reserved = await limit.getReserved(target!).catch(() => null)
      return reserved ? foldReserved(list, reserved) : list
    },
    enabled: !!target,
    staleTime: 10_000,
    refetchInterval: 30_000,
    // One quick retry, so a failed read shows "Couldn't load balances" within about 1.5 s (the default is 3 retries, about 7 s).
    retry: 1,
    retryDelay: 500,
  })
}

/** Net worth of a wallet. The account menu calls it for each wallet row. `data.usd` is `null` while no price is known. */
export function useNetWorth(address?: Address | null) {
  const svc = useService("portfolio")
  const limit = useService("limit")
  const network = useNetwork()
  const active = useActiveAddress()
  const target = address === undefined ? active : address
  return useQuery({
    queryKey: keys.portfolio.netWorth(target, network),
    queryFn: async () => {
      if (!mergesLimit()) return svc.getNetWorth(target!)
      // Net worth includes funds in orders. One balances read plus the reserve, folded the same way as the rows.
      const [list, reserved] = await Promise.all([svc.getBalances(target!), limit.getReserved(target!).catch(() => null)])
      const merged = reserved ? foldReserved(list, reserved) : list
      return { usd: merged.totalUsd, updatedAt: merged.updatedAt }
    },
    enabled: !!target,
    staleTime: 10_000,
    refetchInterval: 30_000,
  })
}

/** History chart. Live mode returns `[]` until the backend exists. */
export function useNetWorthHistory(range: HistoryRange) {
  const svc = useService("portfolio")
  const address = useActiveAddress()
  return useQuery({ queryKey: keys.portfolio.netWorthHistory(address, range), queryFn: () => svc.getNetWorthHistory(address!, range), enabled: !!address, staleTime: 60_000 })
}

export interface NetWorthChange {
  /** USD. Negative when the value fell. */
  amount: Decimal
  /** Percent of the first point. `null` when the first point is zero. */
  percent: number | null
  up: boolean
  first: HistoryPoint
  last: HistoryPoint
}

/** Change over the chart range, from the first and the last point. `null` while loading and with fewer than 2 points. */
export function useNetWorthChange(range: HistoryRange): NetWorthChange | null {
  const points = useNetWorthHistory(range).data
  return useMemo(() => {
    if (!points || points.length < 2) return null
    const first = points[0]
    const last = points[points.length - 1]
    const diff = Number(last.usd) - Number(first.usd)
    const start = Number(first.usd)
    return { amount: String(Math.round(diff * 1e6) / 1e6), percent: start > 0 ? (diff / start) * 100 : null, up: diff >= 0, first, last }
  }, [points])
}

export interface BreakdownItem {
  /** "Other" for the grouped tail. */
  symbol: string
  /** The row for a single token. `null` for "Other". */
  row: BalanceRow | null
  usd: Decimal
  /** Share of net worth in percent. */
  percent: number
  isOther: boolean
  /** How many tokens "Other" holds ("+5"). 0 for a single token. */
  otherCount: number
}

export interface PortfolioBreakdown {
  /** Tokens detected: every row that is not a test token. "2 tokens detected". */
  count: number
  items: BreakdownItem[]
  totalUsd: Decimal | null
}

/** The Breakdown card. Up to 4 tokens show one by one. More than 4 show the top 3 and "Other +n". Highest value first. */
export function usePortfolioBreakdown(address?: Address | null): PortfolioBreakdown | null {
  const data = usePortfolioBalances(address).data
  return useMemo(() => {
    if (!data) return null
    const valued = data.rows.filter((r) => !r.token.isTest)
    const priced = valued.filter((r) => r.usd !== null && Number(r.usd) > 0).sort((a, b) => Number(b.usd) - Number(a.usd))
    if (data.totalUsd === null || priced.length === 0) return { count: valued.length, items: [], totalUsd: data.totalUsd }
    const total = data.totalUsd
    const share = (usd: string) => percentOf(usd, total) ?? 0
    const keep = priced.length > 4 ? 3 : priced.length
    const items: BreakdownItem[] = priced.slice(0, keep).map((row) => ({ symbol: row.token.symbol, row, usd: row.usd as string, percent: share(row.usd as string), isOther: false, otherCount: 0 }))
    const rest = priced.slice(keep)
    if (rest.length > 0) {
      const usd = sumDec(rest.map((r) => r.usd as string))
      items.push({ symbol: "Other", row: null, usd, percent: share(usd), isOther: true, otherCount: rest.length })
    }
    return { count: valued.length, items, totalUsd: total }
  }, [data])
}

export function useOrderHistory() {
  const svc = useService("portfolio")
  const limit = useService("limit")
  const address = useActiveAddress()
  return useQuery({
    queryKey: keys.portfolio.orderHistory(address),
    queryFn: async (): Promise<OrderHistoryRow[]> => {
      const rows = await svc.listOrderHistory(address!)
      if (!mergesLimit()) return rows
      const limitRows = await limit.listHistory(address!).catch(() => [])
      const mapped: OrderHistoryRow[] = []
      for (const o of limitRows) {
        // Open orders belong to the "Open orders" tab, not to the history.
        if (o.status === "open") continue
        mapped.push({ id: o.id, time: o.createdAt, kind: "limit", side: o.side, pairLabel: o.pairLabel, size: o.size, price: o.rate, filledPercent: o.filledPercent, status: o.status, txHash: o.placeTx })
      }
      return [...mapped, ...rows].sort((a, b) => b.time - a.time)
    },
    enabled: !!address,
    staleTime: 15_000,
  })
}

export function useFills() {
  const svc = useService("portfolio")
  const limit = useService("limit")
  const address = useActiveAddress()
  return useQuery({
    queryKey: keys.portfolio.fills(address),
    queryFn: async (): Promise<FillRow[]> => {
      const rows = await svc.listFills(address!)
      if (!mergesLimit()) return rows
      const fills = await limit.listFills(address!).catch(() => [])
      const mapped: FillRow[] = fills.map((f) => ({ id: f.id, time: f.time, pairLabel: f.pairLabel, side: f.side, size: f.size, price: f.price, total: f.total, fee: f.fee, txHash: f.txHash }))
      return [...mapped, ...rows].sort((a, b) => b.time - a.time)
    },
    enabled: !!address,
    staleTime: 15_000,
  })
}

/** Deposits and withdrawals of the active wallet, newest first. */
export function useTransfers() {
  const svc = useService("portfolio")
  const address = useActiveAddress()
  return useQuery({
    queryKey: keys.portfolio.transfers(address),
    queryFn: async (): Promise<TransferRow[]> => [...(await svc.listTransfers(address!))].sort((a, b) => b.time - a.time),
    enabled: !!address,
    staleTime: 15_000,
  })
}

/** Fee and Max for the Withdraw form. Pass `to` once it is a valid address. */
export function useWithdrawQuote(to: Address | null | undefined, amount?: Decimal, token?: Address | null) {
  const svc = useService("portfolio")
  // The quote reads the ACTIVE wallet (its balance sets Max and the fee), on the active network. Both are part of the key,
  // so a wallet or network switch never shows the Max of the previous one.
  const from = useActiveAddress()
  const network = useNetwork()
  return useQuery({
    queryKey: [...keys.portfolio.withdrawQuote(to ?? "", amount ?? null), token ?? "native", from ? from.toLowerCase() : null, network],
    queryFn: () => svc.getWithdrawQuote({ to: to as Address, amount, token: token ?? undefined }),
    enabled: !!to,
    staleTime: 10_000,
  })
}

/**
 * Whether `address` holds contract code on the active network. Pass `address` once it is a valid recipient.
 * It reads `eth_getCode` over `ctx.rpc` in every mode, mock included. No query retry: a failed read leaves `data` undefined.
 */
export function useRecipientIsContract(address: Address | null) {
  const ctx = useAdapterContext()
  const network = useNetwork()
  return useQuery({
    queryKey: keys.portfolio.recipientIsContract(address, network),
    queryFn: async () => {
      const code = await ctx.rpc.getCode({ address: address! })
      return !!code && code !== "0x"
    },
    enabled: !!address,
    retry: false,
  })
}

/** Run the Withdraw plan after the review step. */
export function useWithdraw(options?: PlanRunnerOptions) {
  const svc = useService("portfolio")
  return usePlanRunner((params: WithdrawParams) => svc.planWithdraw(params), options)
}

/** The address for the Deposit view and the QR code. `null` when logged out. Deposit has no service: it shows the active wallet. */
export function useDepositAddress(): { address: Address | null; network: "mainnet" | "testnet" } {
  const address = useActiveAddress()
  const network = useNetwork()
  return { address, network }
}
