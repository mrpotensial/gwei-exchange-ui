"use client"
import {
  useMarketTokens, useMarketSummary, useTicker, useToken, usePairStats, useCandles, useOrderBook, useSwapQuote,
  useLendMarkets, useLendPosition, usePortfolioBalances, useNetWorth, useWallets, usePresets, useOpenOrders,
  useWatchlist, useIdentity, useConnection, useAlerts, useFaucetTokens, useTrades,
} from "@/fusion/data"
import type { Address } from "@/fusion/data"

const WMON = "0x3bd359C1119dA7Da1D913D1C4D2B7c461115433A" as Address
const USDC = "0x754704Bc059F8C67012fEd69BC8A327a5aafb603" as Address
const ref = { base: WMON, quote: USDC }
function brief(q: { data?: unknown; error?: unknown; isPending: boolean }) {
  if (q.error) return { error: String(q.error) }
  if (q.isPending) return "pending"
  return q.data
}
export function DataProbe() {
  const tokens = useMarketTokens({ limit: 13, sort: "volume24h", dir: "desc" } as never)
  const summary = useMarketSummary()
  const ticker = useTicker()
  const token = useToken(WMON)
  const pair = usePairStats(ref)
  const candles = useCandles(ref, { resolution: "240", from: Math.floor(Date.now() / 1000) - 72 * 4 * 3600, to: Math.floor(Date.now() / 1000) } as never)
  const book = useOrderBook(ref, { levels: 12 })
  const trades = useTrades(ref)
  const quote = useSwapQuote({ tokenIn: USDC, tokenOut: WMON, amountIn: "100", slippageBps: 50, maxPriceImpactBps: 500 })
  const lend = useLendMarkets()
  const pos = useLendPosition()
  const bal = usePortfolioBalances()
  const nw = useNetWorth()
  const wallets = useWallets()
  const presets = usePresets()
  const open = useOpenOrders()
  const wl = useWatchlist()
  const alerts = useAlerts()
  const faucet = useFaucetTokens()
  const conn = useConnection()
  const id = useIdentity()
  const out: Record<string, unknown> = {
    identity: id,
    connection: brief(conn as never),
    tokensTotal: (tokens.data as { total?: number } | undefined)?.total,
    tokensFirst: ((tokens.data as { items?: unknown[] } | undefined)?.items ?? []).slice(0, 3),
    summary: brief(summary),
    tickerLen: Array.isArray(ticker.data) ? ticker.data.length : brief(ticker),
    tickerFirst: Array.isArray(ticker.data) ? ticker.data.slice(0, 2) : null,
    token: brief(token),
    pair: brief(pair),
    candlesLen: Array.isArray(candles.data) ? candles.data.length : brief(candles),
    book: (() => { const b = book.data as { asks?: unknown[]; bids?: unknown[] } | undefined; return book.error ? String(book.error) : b ? { asks: b.asks?.length, bids: b.bids?.length } : "pending" })(),
    trades: Array.isArray((trades.data as unknown)) ? (trades.data as unknown[]).length : brief(trades),
    quote: brief(quote),
    lend: Array.isArray(lend.data) ? (lend.data as unknown[]).slice(0, 2) : brief(lend),
    position: brief(pos),
    balances: brief(bal),
    netWorth: brief(nw),
    wallets: brief(wallets),
    presets: brief(presets),
    open: brief(open),
    watchlist: brief(wl as never),
    alerts: brief(alerts),
    faucet: brief(faucet),
  }
  return <pre id="probe" style={{ color: "#ddd", fontSize: 11, padding: 12, overflow: "auto", height: "100%" }}>{JSON.stringify(out, (k, v) => (k === "spark7d" ? undefined : v))}</pre>
}
