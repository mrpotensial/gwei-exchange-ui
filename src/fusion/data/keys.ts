/**
 * TanStack Query keys for every read. One factory per service. UI never builds a key by hand.
 *
 * Rules:
 * - A key starts with the service name, so `queryClient.invalidateQueries({ queryKey: keys.market.all })` clears a service.
 * - A key holds every input of the call. Pass `network` and `address` where the result depends on them.
 * - Streams (`subscribe*`) write into these keys with `queryClient.setQueryData`. They merge by id, they never replace a list.
 */
import type { MarketFilters, MarketSort, MarketTab, CandleQuery } from "./contracts/market"
import type { Address, HistoryRange, Network, PairRef } from "./types"

const pairKey = (ref: PairRef) => [ref.base.toLowerCase(), ref.quote.toLowerCase(), ref.pairAddress?.toLowerCase() ?? null] as const
const addr = (a: string | null | undefined) => (a ? a.toLowerCase() : null)

export interface TokenListKeyInput {
  offset?: number
  limit?: number
  tab?: MarketTab
  sort?: MarketSort
  dir?: "asc" | "desc"
  filters?: Partial<MarketFilters>
  addresses?: Address[]
}

export const keys = {
  market: {
    all: ["market"] as const,
    tokens: (q: TokenListKeyInput = {}) => ["market", "tokens", q] as const,
    tokensAll: ["market", "tokens"] as const,
    tokensInfinite: (q: TokenListKeyInput = {}) => ["market", "tokens", "infinite", q] as const,
    tabCounts: ["market", "tabCounts"] as const,
    search: (query: string) => ["market", "search", query.trim().toLowerCase()] as const,
    token: (address: Address) => ["market", "token", addr(address)] as const,
    summary: ["market", "summary"] as const,
    ticker: ["market", "ticker"] as const,
    sparklines: (addresses: Address[], range: "7d" = "7d") => ["market", "sparklines", range, addresses.map((a) => a.toLowerCase()).sort()] as const,
    pair: (ref: PairRef) => ["market", "pair", ...pairKey(ref)] as const,
    candles: (ref: PairRef, q: CandleQuery) => ["market", "candles", ...pairKey(ref), q.resolution, q.from, q.to] as const,
    monUsd: ["market", "monUsd"] as const,
    metadata: (address: Address) => ["market", "metadata", addr(address)] as const,
    safety: (address: Address) => ["market", "safety", addr(address)] as const,
  },

  book: {
    all: ["book"] as const,
    availability: (ref: PairRef) => ["book", "availability", ...pairKey(ref)] as const,
    orderBook: (ref: PairRef) => ["book", "orderBook", ...pairKey(ref)] as const,
    depth: (ref: PairRef) => ["book", "depth", ...pairKey(ref)] as const,
    trades: (ref: PairRef) => ["book", "trades", ...pairKey(ref)] as const,
  },

  swap: {
    all: ["swap"] as const,
    quote: (p: { tokenIn: Address; tokenOut: Address; amountIn: string; slippageBps: number; network: Network }) =>
      ["swap", "quote", addr(p.tokenIn), addr(p.tokenOut), p.amountIn, p.slippageBps, p.network] as const,
    fee: (txCount: number, network: Network) => ["swap", "fee", txCount, network] as const,
    allowance: (p: { token: Address; amount: string; owner: Address | null; network: Network }) =>
      ["swap", "allowance", addr(p.token), p.amount, addr(p.owner), p.network] as const,
  },

  limit: {
    all: ["limit"] as const,
    market: (ref: PairRef) => ["limit", "market", ...pairKey(ref)] as const,
    open: (address: Address | null) => ["limit", "open", addr(address)] as const,
    history: (address: Address | null) => ["limit", "history", addr(address)] as const,
    fills: (address: Address | null) => ["limit", "fills", addr(address)] as const,
    reserved: (address: Address | null) => ["limit", "reserved", addr(address)] as const,
  },

  lend: {
    all: ["lend"] as const,
    markets: ["lend", "markets"] as const,
    market: (symbolOrAddress: string) => ["lend", "market", symbolOrAddress.toLowerCase()] as const,
    rateHistory: (symbol: string, range: HistoryRange) => ["lend", "rateHistory", symbol.toLowerCase(), range] as const,
    interestModel: (symbol: string) => ["lend", "interestModel", symbol.toLowerCase()] as const,
    position: (address: Address | null) => ["lend", "position", addr(address)] as const,
    walletBalances: (address: Address | null) => ["lend", "walletBalances", addr(address)] as const,
    allowance: (address: Address | null, symbol: string, amount: string) => ["lend", "allowance", addr(address), symbol.toLowerCase(), amount] as const,
  },

  portfolio: {
    all: ["portfolio"] as const,
    balances: (address: Address | null, network: Network) => ["portfolio", "balances", network, addr(address)] as const,
    balancesAll: ["portfolio", "balances"] as const,
    netWorth: (address: Address | null, network: Network) => ["portfolio", "netWorth", network, addr(address)] as const,
    netWorthHistory: (address: Address | null, range: HistoryRange) => ["portfolio", "netWorthHistory", addr(address), range] as const,
    orderHistory: (address: Address | null) => ["portfolio", "orderHistory", addr(address)] as const,
    fills: (address: Address | null) => ["portfolio", "fills", addr(address)] as const,
    transfers: (address: Address | null) => ["portfolio", "transfers", addr(address)] as const,
    withdrawQuote: (to: string, amount: string | null) => ["portfolio", "withdrawQuote", addr(to), amount] as const,
    recipientIsContract: (address: Address | null, network: Network) => ["portfolio", "recipientIsContract", network, addr(address)] as const,
  },

  wallet: {
    all: ["wallet"] as const,
    list: ["wallet", "list"] as const,
    active: ["wallet", "active"] as const,
  },

  auth: {
    all: ["auth"] as const,
    session: ["auth", "session"] as const,
    savedAccounts: ["auth", "savedAccounts"] as const,
    profile: ["auth", "profile"] as const,
    linkedMethods: ["auth", "linkedMethods"] as const,
  },

  passkey: {
    all: ["passkey"] as const,
    list: ["passkey", "list"] as const,
    supported: ["passkey", "supported"] as const,
  },

  watchlist: {
    all: ["watchlist"] as const,
    list: (accountKey: Address | null) => ["watchlist", "list", addr(accountKey)] as const,
  },

  alerts: {
    all: ["alerts"] as const,
    list: (accountKey: Address | null) => ["alerts", "list", addr(accountKey)] as const,
    permission: ["alerts", "permission"] as const,
  },

  faucet: {
    all: ["faucet"] as const,
    tokens: (address: Address | null) => ["faucet", "tokens", addr(address)] as const,
    gas: (address: Address | null) => ["faucet", "gas", addr(address)] as const,
  },

  settings: {
    all: ["settings"] as const,
    presets: ["settings", "presets"] as const,
    prefs: ["settings", "prefs"] as const,
    tradeDefaults: ["settings", "tradeDefaults"] as const,
    network: ["settings", "network"] as const,
  },

  system: {
    all: ["system"] as const,
    connection: ["system", "connection"] as const,
    gas: ["system", "gas"] as const,
    pwa: ["system", "pwa"] as const,
    health: ["system", "health"] as const,
  },
} as const

/** Keys to invalidate after a plan finishes, by plan kind. `usePlanRunner` uses it. Balances change after every kind. */
export function keysToInvalidateAfter(kind: string): readonly (readonly unknown[])[] {
  switch (kind) {
    case "swap":
    case "wrap":
    case "unwrap":
      return [keys.portfolio.all, keys.swap.all, keys.lend.walletBalances(null).slice(0, 2), keys.faucet.all]
    case "lend":
    case "collateral":
      return [keys.lend.all, keys.portfolio.all, keys.faucet.all]
    case "faucet":
      return [keys.faucet.all, keys.portfolio.all, keys.lend.walletBalances(null).slice(0, 2)]
    case "withdraw":
      return [keys.portfolio.all, keys.faucet.all]
    case "limit-place":
    case "limit-cancel":
      return [keys.limit.all, keys.portfolio.all]
    default:
      return [keys.portfolio.all]
  }
}
