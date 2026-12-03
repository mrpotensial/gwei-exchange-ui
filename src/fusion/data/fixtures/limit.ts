/**
 * Mock limit order fixtures and the shared store. Mock mode only.
 *
 * The store is `createMockStore("limit-orders", ...)` from mock/_infra.ts. The `limit` mock adapter writes it, and the `portfolio` mock
 * can read it to show "in orders" and the order history. Shape: `LimitMockState`.
 *
 * Board numbers (section 04, N-Portfolio-Tables):
 * - Open order: Buy 3,030.30 WMON at 0.033000, 0 percent filled, 100.00 USDC reserved. Wallet USDC 312.40, so 212.40 is available.
 * - Partly filled (40 percent): filled 1,212.12 WMON, 60.00 USDC still reserved. Wallet USDC 272.40 (312.40 minus the 40.00 spent), WMON 1,212.12.
 * - Cancel without a fill: the 100.00 USDC is back, wallet USDC 312.40. Cancel after the 40 percent fill: 60.00 back, USDC 272.40.
 * - History row: Buy Limit 3,030.30 WMON at 0.033000, 0 percent, Cancelled, tx placeholder (`placeTx` is null).
 * - Fill row (a market buy, 6 Oct 02:04, 2,903.70 WMON at 0.034439, 100.00 USDC): `marketFill()`. It is NOT in the limit store any more,
 *   because the portfolio mock owns market rows and the merged lists would show it twice.
 * - Size limits: min 30.00 WMON, max 50,000 WMON.
 *
 * `LimitMockState.deltas` is the net effect of FILLS on the wallet totals, by token address: the partly filled order gives
 * USDC "-40.00" and WMON "+1212.12". A cancel changes no total. The portfolio mock can add the deltas to its base balances.
 * - Scenarios added by the limit section build: `cancelledpartial` (cancelled after 40 percent: History row 40 percent, two fills),
 *   `filled` (the buy filled in two fills: 1,212.12 WMON for 40.00 USDC, then 1,818.18 WMON for 60.00 USDC),
 *   `sell` (open sell 1,000.00 WMON at 0.035700), `sellpartial` (400.00 WMON sold for 14.28 USDC, 600.00 WMON reserved),
 *   `sellfilled` (1,000.00 WMON sold for 35.70 USDC) and `sellcancelled` (cancelled before any fill).
 * Limit orders have no transaction hash in the mock (`placeTx` and `cancelTx` are null), so the history keeps the `[0x…]` placeholder.
 */
import type { LimitFill, LimitOrder } from "../contracts"
import { addDecimal, mulDecimal, truncateDecimal } from "../live/swap.math"
import { dataParts, createMockStore, type MockStore } from "../mock/_infra"
import type { Address, Hex } from "../types"
import { MOCK_USDC, MOCK_WMON, mockPairAddress } from "./market"

export interface LimitMockState {
  orders: LimitOrder[]
  fills: LimitFill[]
  /** Lower case token address to a signed decimal: the net effect of fills on the wallet totals. */
  deltas: Record<string, string>
}

export const LIMIT_MIN_SIZE = "30.00"
export const LIMIT_MAX_SIZE = "50000.00"
export const LIMIT_TICK_SIZE = "0.000001"

const at = (day: number, hour: number, minute: number) => Date.UTC(2026, 9, day, hour, minute)

/** A 32 byte hash that starts with 0x7c1e and ends with a94b, as the board shows. Not on chain. */
export const MOCK_MARKET_FILL_TX: Hex = `0x7c1e${"0".repeat(54)}a94b`

export const MOCK_LIMIT_PAIR = { base: MOCK_WMON.address, quote: MOCK_USDC.address, pairAddress: mockPairAddress(MOCK_WMON.address, MOCK_USDC.address) }
export const MOCK_LIMIT_PAIR_LABEL = "WMON / USDC"

const ZERO_USDC = { amount: "0.00", symbol: "USDC", usd: "0.00" }

/** The board's open order. */
function openOrder(): LimitOrder {
  return {
    id: "ord-102",
    pair: { ...MOCK_LIMIT_PAIR },
    pairLabel: MOCK_LIMIT_PAIR_LABEL,
    side: "buy",
    rate: "0.033000",
    size: "3030.30",
    filledSize: "0",
    filledPercent: 0,
    status: "open",
    createdAt: at(6, 2, 31),
    placeTx: null,
    cancelTx: null,
    reserved: { amount: "100.00", symbol: "USDC", usd: "100.00" },
    reservedToken: MOCK_USDC.address,
  }
}

/** The same order, 40 percent filled. */
function partlyFilled(order: LimitOrder): LimitOrder {
  return { ...order, filledSize: "1212.12", filledPercent: 40, status: "partial", reserved: { amount: "60.00", symbol: "USDC", usd: "60.00" } }
}

/** The board's history row: an earlier order with the same terms, cancelled before any fill. */
function cancelledOrder(): LimitOrder {
  return {
    id: "ord-101",
    pair: { ...MOCK_LIMIT_PAIR },
    pairLabel: MOCK_LIMIT_PAIR_LABEL,
    side: "buy",
    rate: "0.033000",
    size: "3030.30",
    filledSize: "0",
    filledPercent: 0,
    status: "cancelled",
    createdAt: at(6, 2, 9),
    placeTx: null,
    cancelTx: null,
    reserved: { ...ZERO_USDC },
    reservedToken: MOCK_USDC.address,
  }
}

/** The board's market fill. The limit store holds limit fills only: the portfolio mock owns this row, and the merged lists show it once. */
export function marketFill(): LimitFill {
  return {
    id: "fill-1",
    orderId: "ord-100",
    time: at(6, 2, 4),
    pairLabel: MOCK_LIMIT_PAIR_LABEL,
    side: "buy",
    size: "2903.70",
    price: "0.034439",
    total: "100.00",
    fee: "0.0021",
    txHash: MOCK_MARKET_FILL_TX,
  }
}

function partFill(): LimitFill {
  return { id: "fill-2", orderId: "ord-102", time: at(6, 2, 22), pairLabel: MOCK_LIMIT_PAIR_LABEL, side: "buy", size: "1212.12", price: "0.033000", total: "40.00", fee: null, txHash: null }
}


/** The buy order, 100 percent filled. */
function filledOrder(order: LimitOrder): LimitOrder {
  return { ...order, filledSize: order.size, filledPercent: 100, status: "filled", reserved: { ...ZERO_USDC } }
}

/** The buy order, cancelled after the 40 percent fill: 60.00 USDC came back, the filled share stays. */
function cancelledAfterPartial(order: LimitOrder): LimitOrder {
  return { ...order, filledSize: "1212.12", filledPercent: 40, status: "cancelled", reserved: { ...ZERO_USDC } }
}

const ZERO_WMON = { amount: "0.00", symbol: "WMON", usd: "0.00" }

/** The sell example: 1,000.00 WMON at 0.035700 USDC, 4.0 percent above the market price. */
function sellOrder(): LimitOrder {
  return {
    id: "ord-103",
    pair: { ...MOCK_LIMIT_PAIR },
    pairLabel: MOCK_LIMIT_PAIR_LABEL,
    side: "sell",
    rate: "0.035700",
    size: "1000.00",
    filledSize: "0",
    filledPercent: 0,
    status: "open",
    createdAt: at(6, 2, 15),
    placeTx: null,
    cancelTx: null,
    reserved: { amount: "1000.00", symbol: "WMON", usd: null },
    reservedToken: MOCK_WMON.address,
  }
}

function sellFill(id: string, minute: number, hour: number, size: string, total: string): LimitFill {
  return { id, orderId: "ord-103", time: at(6, hour, minute), pairLabel: MOCK_LIMIT_PAIR_LABEL, side: "sell", size, price: "0.035700", total, fee: null, txHash: null }
}

function restFill(): LimitFill {
  return { id: "fill-3", orderId: "ord-102", time: at(6, 2, 31), pairLabel: MOCK_LIMIT_PAIR_LABEL, side: "buy", size: "1818.18", price: "0.033000", total: "60.00", fee: null, txHash: null }
}

/** Scenario `cancelledpartial` and `filled` use their own order times, as the History board shows them. */
const withTime = (o: LimitOrder, day: number, hour: number, minute: number): LimitOrder => ({ ...o, createdAt: at(day, hour, minute) })

/** The initial state for the current scenario. Runs once per page life (and after `resetMockStores()`). */
export function seedLimitState(): LimitMockState {
  const parts = dataParts("limit")
  if (parts.includes("empty")) return { orders: [], fills: [], deltas: {} }
  if (parts.includes("cancelled")) return { orders: [cancelledOrder()], fills: [], deltas: {} }
  if (parts.includes("cancelledpartial")) {
    return {
      orders: [withTime(cancelledAfterPartial(openOrder()), 6, 2, 40)],
      fills: [partFill()],
      deltas: { [MOCK_USDC.address]: "-40.00", [MOCK_WMON.address]: "1212.12" },
    }
  }
  if (parts.includes("partial")) {
    return {
      orders: [withTime(partlyFilled(openOrder()), 6, 2, 9)],
      fills: [partFill()],
      deltas: { [MOCK_USDC.address]: "-40.00", [MOCK_WMON.address]: "1212.12" },
    }
  }
  if (parts.includes("filled")) {
    return {
      orders: [withTime(filledOrder(openOrder()), 6, 2, 31)],
      fills: [restFill(), partFill()],
      deltas: { [MOCK_USDC.address]: "-100.00", [MOCK_WMON.address]: "3030.30" },
    }
  }
  if (parts.includes("sell")) return { orders: [sellOrder()], fills: [], deltas: {} }
  if (parts.includes("sellpartial")) {
    const o: LimitOrder = { ...sellOrder(), filledSize: "400.00", filledPercent: 40, status: "partial", reserved: { amount: "600.00", symbol: "WMON", usd: null } }
    return {
      orders: [o],
      fills: [sellFill("fill-4", 48, 2, "400.00", "14.28")],
      deltas: { [MOCK_WMON.address]: "-400.00", [MOCK_USDC.address]: "14.28" },
    }
  }
  if (parts.includes("sellfilled")) {
    const o: LimitOrder = { ...sellOrder(), filledSize: "1000.00", filledPercent: 100, status: "filled", reserved: { ...ZERO_WMON } }
    return {
      orders: [o],
      fills: [sellFill("fill-5", 5, 3, "600.00", "21.42"), sellFill("fill-4", 48, 2, "400.00", "14.28")],
      deltas: { [MOCK_WMON.address]: "-1000.00", [MOCK_USDC.address]: "35.70" },
    }
  }
  if (parts.includes("sellcancelled")) return { orders: [{ ...sellOrder(), status: "cancelled", reserved: { ...ZERO_WMON } }], fills: [], deltas: {} }
  return { orders: [openOrder(), cancelledOrder()], fills: [], deltas: {} }
}

function isLimitState(value: unknown): value is LimitMockState {
  const v = value as Partial<LimitMockState> | null
  return !!v && Array.isArray(v.orders) && Array.isArray(v.fills) && typeof v.deltas === "object" && v.deltas !== null
}

let store: MockStore<LimitMockState> | null = null

/** The shared store. Created on first use, so a factory never reads the scenario at creation time. */
export function limitOrdersStore(): MockStore<LimitMockState> {
  if (!store) store = createMockStore<LimitMockState>("limit-orders", seedLimitState)
  // Another mock adapter may have created the store with its own shape. Replace it with ours.
  if (!isLimitState(store.get())) store.set(seedLimitState())
  return store
}

export function isOpenStatus(status: LimitOrder["status"]): boolean {
  return status === "open" || status === "partial"
}

/** Funds held by open orders: token address to amount. */
export function reservedFrom(orders: readonly LimitOrder[]): Record<string, string> {
  const out: Record<string, string> = {}
  for (const o of orders) {
    if (!isOpenStatus(o.status)) continue
    const key = o.reservedToken.toLowerCase()
    out[key] = addDecimal(out[key] ?? "0", o.reserved.amount)
  }
  return out
}

/** Add a signed amount to a delta map. */
export function addDelta(deltas: Record<string, string>, token: Address, amount: string): Record<string, string> {
  const key = token.toLowerCase()
  return { ...deltas, [key]: addDecimal(deltas[key] ?? "0", amount) }
}

/** `size * rate`, cut to 6 places (the quote token has at most 6 decimals here). */
export function quoteAmount(size: string, rate: string): string {
  return truncateDecimal(mulDecimal(size, rate), 6)
}

/** `size * share` where share is a percent, for example 40. Cut to 2 places. */
export function sharePercent(size: string, percent: number): string {
  return truncateDecimal(mulDecimal(size, (percent / 100).toFixed(4)), 2)
}

