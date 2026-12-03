/**
 * Mock portfolio adapter. Contract: ../contracts/portfolio.ts. Scenarios: design-v2/build/ctx/SERVICE-CATALOGUE.md, section "portfolio".
 *
 * Data scenarios (combine with `+` and a transaction scenario, for example `inorders+rejected`):
 *   default (G-Portfolio: MON 2,480.00 and USDC 312.40, net worth $397.53), loading, error, empty, inorders, partial, cancelled,
 *   partial-cancelled, funds-placed, funds-partial, funds-filled (the limit boards N-Limit-OrderFunds-Portfolio), many, nohistory,
 *   lowgas, lowmon, zero, wmon (adds 1,000.00 WMON for T-OrderStates), testtokens (adds the two claimed test tokens).
 * Transaction scenarios for the Withdraw plan: success, fail-at-transfer, error-at-transfer, rejected, slow.
 *
 * Where the catalogue and a board disagree, the board wins. The catalogue lists WMON in the default wallet, but G-Portfolio shows
 * 2 tokens and $397.53, so WMON is the scenario `wmon`. In `partial` the board model gives a USDC row of 172.40 (112.40 free plus
 * 60.00 in orders) and WMON 4,115.82 (the catalogue says 272.40 and 1,212.12). In `inorders` the USDC row is 212.40 (112.40 plus
 * 100.00 in orders) and net worth is $397.24, as on N-Portfolio-Tables. `many` adds CHOG and APR to that wallet.
 *
 * The mock keeps one state for the page life, so a Withdraw lowers the MON balance without a reload.
 * Limit rows (open orders, limit history and fills) belong to the limit service. The hooks merge them in live mode only.
 *
 * Following the limit store. With the limit service on `mock`, the Main wallet reads the shared limit store (fixtures/limit.ts) on every read:
 *   "in orders" is what the open orders reserve (the row total stays, so net worth never moves for an order that rests),
 *   a fill moves the totals by the store's deltas, and a cancel frees the reserve. So with the default limit scenario the USDC row reads
 *   312.40 with "100.00 in orders" (N-Limit-OrderFunds-Portfolio, `funds: placed`); a part fill gives USDC 272.40 and WMON 1,212.12 with
 *   "60.00 in orders"; a cancel then gives 272.40 with none (N-Limit-Cancelled). The scenario rows that already hold a fill (`partial`,
 *   `funds-partial`, `partial-cancelled`, `funds-filled`) are paired with the same limit scenario: their baked deltas are taken off first,
 *   so a fill is counted once. With the limit service off there is nothing in orders and the totals are the scenario's.
 *   A reserve needs a wallet row: a token the wallet does not hold keeps no row. Pair `limit: sell` with `portfolio: wmon`.
 */
import { formatAmount } from "../../lib/format"
import type {
  AdapterContext,
  BalanceList,
  BalanceRow,
  FillRow,
  HistoryPoint,
  NetWorth,
  OrderHistoryRow,
  PortfolioService,
  TransferRow,
  WithdrawQuote,
} from "../contracts"
import { floorDec, numToDec } from "../decimal-math"
import {
  BASE_HOLDINGS,
  FUNDS_FILLED_HOLDINGS,
  FUNDS_PARTIAL_HOLDINGS,
  FUNDS_PLACED_HOLDINGS,
  CANCELLED_HOLDINGS,
  PARTIAL_CANCELLED_HOLDINGS,
  FIXTURE_TOKENS,
  HISTORY_CLOSES,
  HISTORY_POINTS,
  HISTORY_STEP,
  HISTORY_T0,
  IN_ORDERS_HOLDINGS,
  LOW_GAS_HOLDINGS,
  LOW_MON_HOLDINGS,
  MANY_HOLDINGS,
  MARKET_BUY_TIME,
  MARKET_BUY_TX,
  PARTIAL_HOLDINGS,
  SCENARIO_FILL_DELTAS,
  TEST_TOKEN_BALANCES,
  WMON_HOLDINGS,
  ZERO_HOLDINGS,
  type FixtureHolding,
} from "../fixtures/portfolio"
import { limitOrdersStore, reservedFrom } from "../fixtures/limit"
import { getMode } from "../registry"
import { ServiceError, isAddress, sameAddress, type Address } from "../types"
import { buildMockPlan, createMockStore, dataParts, hasScenario, mockLatency, sleep } from "./_infra"

// ---------------------------------------------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------------------------------------------
/** What the shared limit store holds: the funds its open orders reserve and the fill deltas, by token symbol. */
interface LimitReading {
  reserved: Record<string, number>
  deltas: Record<string, number>
}

/** The wallet total of one token: what is free plus what the open orders reserve. */
interface StoredHolding {
  symbol: string
  total: number
}

interface PortfolioMockState {
  holdings: StoredHolding[]
  testTokens: boolean
  /** The fill deltas the scenario already holds in its totals, by symbol. */
  baked: Record<string, number>
  /** The Main wallet follows the shared limit store. Any other wallet of the account is empty and never does. */
  followLimit: boolean
}

const HOLDINGS_BY_SCENARIO: Record<string, readonly FixtureHolding[]> = {
  default: BASE_HOLDINGS,
  wmon: WMON_HOLDINGS,
  inorders: IN_ORDERS_HOLDINGS,
  partial: PARTIAL_HOLDINGS,
  cancelled: CANCELLED_HOLDINGS,
  "funds-placed": FUNDS_PLACED_HOLDINGS,
  "funds-partial": FUNDS_PARTIAL_HOLDINGS,
  "funds-filled": FUNDS_FILLED_HOLDINGS,
  "partial-cancelled": PARTIAL_CANCELLED_HOLDINGS,
  many: MANY_HOLDINGS,
  lowgas: LOW_GAS_HOLDINGS,
  lowmon: LOW_MON_HOLDINGS,
  zero: ZERO_HOLDINGS,
  empty: [],
}

function scenarioName(): string {
  for (const part of dataParts("portfolio")) if (HOLDINGS_BY_SCENARIO[part]) return part
  return "default"
}

function symbolOf(address: string): string | null {
  const entry = Object.values(FIXTURE_TOKENS).find((t) => sameAddress(t.address, address))
  return entry ? entry.symbol : null
}

/** The reserve and the fill deltas of the shared limit store, by token symbol. `null` when the limit service is not a mock. */
function readLimit(): LimitReading | null {
  if (getMode("limit") !== "mock") return null
  const store = limitOrdersStore().get()
  const reserved: Record<string, number> = {}
  for (const [address, amount] of Object.entries(reservedFrom(store.orders))) {
    const symbol = symbolOf(address)
    if (symbol) reserved[symbol] = (reserved[symbol] ?? 0) + Number(amount)
  }
  const deltas: Record<string, number> = {}
  for (const [address, amount] of Object.entries(store.deltas)) {
    const symbol = symbolOf(address)
    if (symbol) deltas[symbol] = (deltas[symbol] ?? 0) + Number(amount)
  }
  return { reserved, deltas }
}

function seed(): PortfolioMockState {
  const name = scenarioName()
  return {
    // The board story of a scenario can put funds in orders already. Only the total counts here: the reserve comes from the limit store.
    holdings: HOLDINGS_BY_SCENARIO[name].map((h) => ({ symbol: h.symbol, total: round(h.available + (h.inOrders ?? 0), 8) })),
    testTokens: hasScenario("portfolio", "testtokens"),
    baked: { ...(SCENARIO_FILL_DELTAS[name] ?? {}) },
    followLimit: true,
  }
}

/**
 * The holdings as the wallet shows them now: `available` is what is free, `inOrders` what the open orders reserve.
 * Totals take the limit store's fill deltas minus the ones the scenario already holds, and the reserve is read from the store, so a
 * fill, a part fill and a cancel change the rows and nothing counts twice. Without a limit mock (off, live) or for another wallet the
 * totals are the scenario's and nothing is in orders.
 */
function effectiveHoldings(state: PortfolioMockState): FixtureHolding[] {
  const now = state.followLimit ? readLimit() : null
  if (!now) return state.holdings.map((h) => ({ symbol: h.symbol, available: h.total }))
  const symbols = new Set<string>([...state.holdings.map((h) => h.symbol), ...Object.keys(now.deltas)])
  const out: FixtureHolding[] = []
  for (const symbol of symbols) {
    if (!FIXTURE_TOKENS[symbol]) continue
    const held = state.holdings.find((h) => h.symbol === symbol)
    const total = Math.max(0, round((held?.total ?? 0) + (now.deltas[symbol] ?? 0) - (state.baked[symbol] ?? 0), 8))
    if (!held && total <= 0) continue
    const inOrders = Math.min(total, round(now.reserved[symbol] ?? 0, 8))
    const row: FixtureHolding = { symbol, available: round(total - inOrders, 8) }
    if (inOrders > 0) row.inOrders = inOrders
    out.push(row)
  }
  // Keep the scenario order, then new tokens.
  const order = state.holdings.map((h) => h.symbol)
  return out.sort((a, b) => (order.indexOf(a.symbol) + 1 || 99) - (order.indexOf(b.symbol) + 1 || 99))
}

function getStore() {
  return createMockStore<PortfolioMockState>("portfolio-mock", seed)
}

/** The fee of one transfer in the mock. The same number as the boards: "Network fee 0.0021 MON". */
const MOCK_FEE = "0.0021"

function round(value: number, places: number): number {
  const f = 10 ** places
  return Math.round(value * f) / f
}

function monBalance(state: PortfolioMockState): number {
  return effectiveHoldings(state).find((h) => h.symbol === "MON")?.available ?? 0
}

// ---------------------------------------------------------------------------------------------------------------
// Builders
// ---------------------------------------------------------------------------------------------------------------
function buildBalances(state: PortfolioMockState, address: Address): BalanceList {
  const valued = effectiveHoldings(state).map((h) => {
    const token = FIXTURE_TOKENS[h.symbol]
    const inOrders = h.inOrders ?? 0
    const total = h.available + inOrders
    const usd = token.price === null ? null : total * token.price
    return { h, token, inOrders, total, usd }
  })
  const totalUsd = valued.reduce((sum, v) => sum + (v.usd ?? 0), 0)

  const rows: BalanceRow[] = valued.map(({ h, token, inOrders, total, usd }) => ({
    token: {
      address: token.address,
      symbol: token.symbol,
      name: token.name,
      decimals: token.decimals,
      logoUrl: token.logoUrl,
      isNative: token.isNative,
      isTest: false,
      badge: null,
    },
    balance: numToDec(round(total, 8)),
    available: numToDec(round(h.available, 8)),
    inOrders: numToDec(round(inOrders, 8)),
    price: token.price === null ? null : numToDec(token.price),
    usd: usd === null ? null : numToDec(round(usd, 6)),
    percent: usd === null || totalUsd <= 0 ? null : round((usd / totalUsd) * 100, 4),
  }))

  if (state.testTokens) {
    for (const t of TEST_TOKEN_BALANCES) {
      rows.push({
        token: { address: t.address, symbol: t.symbol, name: t.name, decimals: t.decimals, logoUrl: null, isNative: false, isTest: true, badge: null },
        balance: numToDec(t.balance),
        available: numToDec(t.balance),
        inOrders: "0",
        price: null,
        usd: null,
        percent: null,
      })
    }
  }

  return { address, rows, totalUsd: numToDec(round(totalUsd, 6)), updatedAt: Date.now() }
}

const HISTORY_SYMBOLS: ReadonlySet<string> = new Set(["MON", "USDC", "WMON"])

/** The net worth of the default wallet at every 4 hour close: MON follows the WMON closes, every other token keeps its price. */
function defaultSeries(): number[] {
  let tracked = 0
  let fixed = 0
  for (const h of BASE_HOLDINGS) {
    const token = FIXTURE_TOKENS[h.symbol]
    if (token.price === null) continue
    if (h.symbol === "MON" || h.symbol === "WMON") tracked += h.available
    else fixed += h.available * token.price
  }
  return HISTORY_CLOSES.map((close) => tracked * close + fixed)
}

/**
 * The history of the wallet. The boards draw one shape: it starts at the default wallet's value one week ago ($389.33) and ends at
 * the net worth of the scenario (+$8.20 for the default wallet, +$7.90 for `inorders`, +$9.53 for `partial`). So the default shape is
 * kept and its end is moved to today's net worth; the shift grows from nothing at the start of the week to the full amount at the end.
 */
function buildHistory(state: PortfolioMockState, range: keyof typeof HISTORY_POINTS): HistoryPoint[] {
  if (hasScenario("portfolio", "nohistory") || hasScenario("portfolio", "empty") || state.holdings.length === 0) return []
  let now = 0
  let priced = false
  for (const h of effectiveHoldings(state)) {
    const token = FIXTURE_TOKENS[h.symbol]
    // The boards draw the same shape for `many` as for `inorders`: tokens beyond MON, USDC and WMON stay out of the example history.
    if (token.price === null || !HISTORY_SYMBOLS.has(h.symbol)) continue
    priced = true
    now += (h.available + (h.inOrders ?? 0)) * token.price
  }
  // No value (the `zero` wallet) means no history: a line that falls to $0.00 would read as a loss of 100 percent.
  if (!priced || now <= 0) return []
  // The example ends at the net worth cut to the cent, as the boards do: `inorders` is $397.239 and its change line reads +$7.90.
  now = Math.floor(now * 100 + 1e-6) / 100
  const base = defaultSeries()
  const total = base.length
  const weekStart = base[total - HISTORY_POINTS["1w"]]
  const last = base[total - 1]
  const shift = now - last
  const count = HISTORY_POINTS[range]
  return base.slice(total - count).map((value, i) => {
    const at = total - count + i
    const share = (value - weekStart) / (last - weekStart)
    return { time: (HISTORY_T0 + at * HISTORY_STEP) * 1000, usd: numToDec(round(value + shift * share, 4)) }
  })
}

function orderRows(): OrderHistoryRow[] {
  if (hasScenario("portfolio", "empty") || hasScenario("portfolio", "zero")) return []
  // Limit orders belong to the limit service. The portfolio service holds market orders only.
  const rows: OrderHistoryRow[] = []
  rows.push({
    id: "ord-market-1",
    time: MARKET_BUY_TIME,
    kind: "market",
    side: "buy",
    pairLabel: "WMON / USDC",
    size: "2903.70",
    price: "0.034439",
    filledPercent: 100,
    status: "filled",
    txHash: MARKET_BUY_TX,
  })
  return rows
}

function fillRows(): FillRow[] {
  if (hasScenario("portfolio", "empty") || hasScenario("portfolio", "zero")) return []
  // Limit fills belong to the limit service: its store holds them, so they show once and only while that service is on.
  const rows: FillRow[] = []
  rows.push({ id: "fill-market-1", time: MARKET_BUY_TIME, pairLabel: "WMON / USDC", side: "buy", size: "2903.70", price: "0.034439", total: "100.00", fee: "0.0021", txHash: MARKET_BUY_TX })
  return rows
}

/**
 * The example deposits and withdrawals. They add up to the base holdings: 2,480 MON in, 332.40 USDC in and 20 USDC out
 * (312.40 USDC). The two deposits come before the example history starts (24 Sep) and the withdrawal after its last point (5 Oct
 * 20:00), so the history line has no jump that the table does not explain.
 */
function transferRows(): TransferRow[] {
  if (hasScenario("portfolio", "empty") || hasScenario("portfolio", "zero")) return []
  const min = 60 * 1000
  const hour = 60 * min
  const day = 24 * hour
  const start = HISTORY_T0 * 1000
  return [
    { id: "tr-out-1", time: MARKET_BUY_TIME - 6 * min, direction: "out", symbol: "USDC", amount: "20.00", usd: "20.00", txHash: `0x2b9d${"7e3a".repeat(14)}41f0` },
    { id: "tr-in-2", time: start - (14 * hour + 48 * min), direction: "in", symbol: "MON", amount: "2480.00", usd: "86.40", txHash: `0xa4e1${"5c80".repeat(14)}9c27` },
    { id: "tr-in-1", time: start - (2 * day + 9 * hour + 30 * min), direction: "in", symbol: "USDC", amount: "332.40", usd: "332.40", txHash: `0x6f03${"b1d6".repeat(14)}d58a` },
  ]
}

/** The fixture holding of a token address. `null` for MON (native) and for an address the mock does not know. */
function tokenHolding(state: PortfolioMockState, token: Address | undefined): { symbol: string; available: number } | null {
  if (!token || /^0x0{40}$/i.test(token)) return null
  const entry = Object.values(FIXTURE_TOKENS).find((t) => sameAddress(t.address, token))
  if (!entry || entry.isNative) return null
  const holding = effectiveHoldings(state).find((h) => h.symbol === entry.symbol)
  return holding ? { symbol: holding.symbol, available: holding.available } : { symbol: entry.symbol, available: 0 }
}

function quote(state: PortfolioMockState, to: Address, token?: Address): WithdrawQuote {
  if (!isAddress(to)) throw new ServiceError("invalid_input", "Addresses start with 0x and have 40 more characters.")
  const erc20 = tokenHolding(state, token)
  // An ERC-20 can send the whole balance. The fee is always paid in MON.
  const room = erc20 ? erc20.available : Math.max(0, monBalance(state) - Number(MOCK_FEE))
  return {
    fee: { amount: MOCK_FEE, symbol: "MON", usd: null },
    max: erc20 ? numToDec(round(room, 8)) : floorDec(numToDec(round(room, 8)), 4),
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Service
// ---------------------------------------------------------------------------------------------------------------
const EMPTY_STATE: PortfolioMockState = { holdings: [], testTokens: false, baked: {}, followLimit: false }

/**
 * A confirmed mock swap, wrap or unwrap moves the holdings, so the boards' numbers show after an order (pay balance down, receive
 * balance up, MON down by the network fee). The swap mock calls it from `onConfirmed`. A token without a fixture price is skipped.
 */
export function applyMockTrade(trade: { pay: string; payAmount: string; receive: string; receiveAmount: string; feeMon: string }): void {
  const payAmount = Number(trade.payAmount)
  const receiveAmount = Number(trade.receiveAmount)
  const fee = Number(trade.feeMon)
  if (!Number.isFinite(payAmount) || !Number.isFinite(receiveAmount) || !Number.isFinite(fee)) return
  getStore().update((s) => {
    const holdings = s.holdings.map((h) => ({ ...h }))
    const bump = (symbol: string, delta: number) => {
      if (!FIXTURE_TOKENS[symbol]) return
      const row = holdings.find((h) => h.symbol === symbol)
      if (row) row.total = Math.max(0, round(row.total + delta, 8))
      else if (delta > 0) holdings.push({ symbol, total: round(delta, 8) })
    }
    bump(trade.pay, -payAmount)
    bump(trade.receive, receiveAmount)
    bump("MON", -fee)
    return { ...s, holdings }
  })
}

export function createMockPortfolioService(ctx: AdapterContext): PortfolioService {
  /**
   * The scenario holds the Main wallet. Any other wallet of the account is new and empty: the account menu shows "Wallet 2 $0.00"
   * next to "Main wallet $397.53" (10-global). With no account key yet, every address counts as Main.
   */
  const stateFor = (address: Address): PortfolioMockState => {
    const key = ctx.identity.get().accountKey
    return key === null || sameAddress(address, key) ? getStore().get() : EMPTY_STATE
  }

  return {
    getBalances: (address) => mockLatency("portfolio", () => buildBalances(stateFor(address), address)),

    getNetWorth: (address) =>
      mockLatency("portfolio", (): NetWorth => {
        const list = buildBalances(stateFor(address), address)
        return { usd: list.totalUsd, updatedAt: list.updatedAt }
      }),

    getNetWorthHistory: (address, range) => mockLatency("portfolio", () => buildHistory(stateFor(address), range)),

    listOrderHistory: (address, opts) =>
      mockLatency("portfolio", () => {
        const rows = stateFor(address) === EMPTY_STATE ? [] : orderRows()
        const offset = opts?.offset ?? 0
        return rows.slice(offset, opts?.limit ? offset + opts.limit : undefined)
      }),

    listFills: (address, opts) =>
      mockLatency("portfolio", () => {
        const rows = stateFor(address) === EMPTY_STATE ? [] : fillRows()
        const offset = opts?.offset ?? 0
        return rows.slice(offset, opts?.limit ? offset + opts.limit : undefined)
      }),

    listTransfers: (address, opts) =>
      mockLatency("portfolio", () => {
        const rows = stateFor(address) === EMPTY_STATE ? [] : transferRows()
        const offset = opts?.offset ?? 0
        return rows.slice(offset, opts?.limit ? offset + opts.limit : undefined)
      }),

    getWithdrawQuote: ({ to, token }) => mockLatency("portfolio", () => quote(getStore().get(), to, token)),

    planWithdraw: async ({ to, amount, token }) => {
      await sleep(80)
      const store = getStore()
      if (!isAddress(to)) throw new ServiceError("invalid_input", "Addresses start with 0x and have 40 more characters.")
      const value = Number(amount)
      if (!Number.isFinite(value) || value <= 0) throw new ServiceError("invalid_input", "Enter an amount above zero.")
      const mon = monBalance(store.get())
      const fee = Number(MOCK_FEE)
      const erc20 = tokenHolding(store.get(), token)
      const symbol = erc20 ? erc20.symbol : "MON"
      if (mon < fee) throw new ServiceError("insufficient_gas", "Not enough MON for the network fee.")
      if (erc20 ? value > erc20.available + 1e-9 : value + fee > mon + 1e-9) throw new ServiceError("insufficient_balance", `Insufficient ${symbol}.`)
      const shown = formatAmount(amount, { maxDecimals: 4 })
      return buildMockPlan({
        service: "portfolio",
        kind: "withdraw",
        title: `Withdrawing ${shown} ${symbol}`,
        meta: { to, amount, symbol, fee: MOCK_FEE },
        steps: [
          {
            id: "transfer",
            kind: "transfer",
            label: `Withdrawing ${shown} ${symbol}`,
            doneLabel: `Withdrew ${shown} ${symbol}`,
            failedLabel: "Withdrawal failed",
            onConfirmed: () =>
              store.update((s) => ({
                ...s,
                holdings: s.holdings.map((h) => {
                  if (erc20) return h.symbol === symbol ? { ...h, total: Math.max(0, round(h.total - value, 8)) } : h.symbol === "MON" ? { ...h, total: Math.max(0, round(h.total - fee, 8)) } : h
                  return h.symbol === "MON" ? { ...h, total: Math.max(0, round(h.total - value - fee, 8)) } : h
                }),
              })),
          },
        ],
      })
    },
  }
}
