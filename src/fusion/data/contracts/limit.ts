/**
 * `limit` service: the Gwei limit order service. There is NO backend yet.
 * Default mode: `mock` in development, `off` in a production build (see `registry.ts`).
 *
 * Gwei does not use Kuru limit orders. Do not call `useKuruLimitOrder`, `useKuruMargin` or `/api/orderbook` here.
 * Every method below is "Endpoint needed". The proposals match the legacy backend shapes `Order` and `Fill`
 * (`src/lib/api/types.ts:217-244`). The service owner decides the final shapes.
 *
 * Open product question (APP-MAP-03-05 question 2): custody. The boards show funds leaving the available balance
 * ("100.00 in orders"). That implies escrow, and then `place` may need an approve or deposit step before the place step.
 * The plan model handles it: steps `approve?` then `place`.
 */
import { z } from "zod"

import type { Address, Decimal, PairRef, Side, Unsubscribe } from "../types"
import { addressSchema, decimalSchema, hexSchema, moneySchema, pairRefSchema, sideSchema } from "../types"
import type { TxPlan } from "../steps"
import type { ServiceFactory } from "./context"

export const limitMarketSchema = z.object({
  pair: pairRefSchema,
  /** `false` shows "Limit unavailable" and "Not available for [TOKEN] / USDC". */
  available: z.boolean(),
  /** In base token. `null` keeps the placeholders `[min]` and `[max]`. */
  minSize: decimalSchema.nullable(),
  maxSize: decimalSchema.nullable(),
  tickSize: decimalSchema.nullable(),
})
export type LimitMarket = z.infer<typeof limitMarketSchema>

export const limitOrderStatusSchema = z.enum(["open", "partial", "filled", "cancelled"])
export type LimitOrderStatus = z.infer<typeof limitOrderStatusSchema>

export const limitOrderSchema = z.object({
  id: z.string(),
  pair: pairRefSchema,
  /** "WMON / USDC". */
  pairLabel: z.string(),
  side: sideSchema,
  /** Quote per 1 base, for example "0.033000". */
  rate: decimalSchema,
  /** Size in base token. */
  size: decimalSchema,
  filledSize: decimalSchema,
  /** 0 to 100. */
  filledPercent: z.number(),
  status: limitOrderStatusSchema,
  createdAt: z.number(),
  placeTx: hexSchema.nullable(),
  cancelTx: hexSchema.nullable(),
  /** The funds the order holds ("in orders"). */
  reserved: moneySchema,
  reservedToken: addressSchema,
})
export type LimitOrder = z.infer<typeof limitOrderSchema>

export const limitFillSchema = z.object({
  id: z.string(),
  orderId: z.string(),
  time: z.number(),
  pairLabel: z.string(),
  side: sideSchema,
  size: decimalSchema,
  price: decimalSchema,
  /** In quote token. */
  total: decimalSchema,
  /** In MON. `null` when unknown. */
  fee: decimalSchema.nullable(),
  txHash: hexSchema.nullable(),
})
export type LimitFill = z.infer<typeof limitFillSchema>

/** One event for the fill toasts. Mounted once in the shell, so a toast shows on every page. */
export const limitEventSchema = z.object({
  kind: z.enum(["placed", "partial", "filled", "cancelled", "failed"]),
  order: limitOrderSchema,
  /** Funds that arrived in the wallet because of a fill, for example "3,030.30 WMON". */
  received: moneySchema.nullable(),
  /** Funds that came back because of a cancel, for example "100.00 USDC". */
  returned: moneySchema.nullable(),
})
export type LimitEvent = z.infer<typeof limitEventSchema>

export const reservedFundsSchema = z.record(addressSchema, decimalSchema)
export type ReservedFunds = z.infer<typeof reservedFundsSchema>

export interface PlaceLimitParams {
  pair: PairRef
  side: Side
  /** Quote per 1 base. The ticket inverts its base-denominated rate box before it calls. */
  rate: Decimal
  /** Size in base token. For Buy: pay amount divided by rate. */
  size: Decimal
}

export interface LimitHistoryOptions {
  offset?: number
  limit?: number
}

export interface LimitService {
  /**
   * Availability and size limits for the pair.
   * Endpoint needed: `GET /api/limit/markets/{pairAddress}`
   *   response `{ success: true, data: { available: boolean, minSize: string|null, maxSize: string|null, tickSize: string|null } }`.
   * Errors: `unavailable`.
   */
  getMarket(ref: PairRef): Promise<LimitMarket>

  /**
   * Plan to place an order: `approve?` then `place` (output `LimitPlaceOutput`). The board shows one step "Placing limit order".
   * Endpoint needed: `POST /api/limit/orders` with `{ pair, side, rate, size, signature? }`, response `{ orderId, txHash? }`.
   * Errors: `limit_unavailable`, `below_min_size`, `above_max_size`, `insufficient_balance`, `insufficient_gas`, `user_rejected`, `unauthenticated`.
   */
  planPlace(params: PlaceLimitParams): Promise<TxPlan>

  /**
   * Plan to cancel an order: one step `cancel`. The row shows "Cancelling" while it runs.
   * Endpoint needed: `DELETE /api/limit/orders/{orderId}`, response `{ txHash? }`.
   * Errors: `not_found`, `reverted` (it may have filled first), `user_rejected`.
   */
  planCancel(orderId: string): Promise<TxPlan>

  /**
   * Open and partly filled orders of the wallet. Replaces `portfolio.openOrders` and `limit.open`.
   * Endpoint needed: `GET /api/limit/orders?address=&status=open,partial`, response `{ success: true, data: LimitOrder[] }`.
   * Legacy backend `GET /api/orders/{address}/open` exists and returns an empty list. It is not the Gwei service.
   */
  listOpen(address: Address): Promise<LimitOrder[]>

  /** Past orders (filled and cancelled). Endpoint needed: `GET /api/limit/orders?address=&status=filled,cancelled&offset=&limit=`. */
  listHistory(address: Address, opts?: LimitHistoryOptions): Promise<LimitOrder[]>

  /** Fills of limit orders. Endpoint needed: `GET /api/limit/fills?address=&offset=&limit=`. */
  listFills(address: Address, opts?: LimitHistoryOptions): Promise<LimitFill[]>

  /**
   * Funds held by open orders, token address to amount ("in orders" on Balances rows).
   * Endpoint needed: `GET /api/limit/reserved?address=`, or derive from `listOpen`.
   */
  getReserved(address: Address): Promise<ReservedFunds>

  /**
   * Order events for the wallet: placed, part filled, filled, cancelled, failed.
   * Endpoint needed: a per-user WebSocket channel `orders` (the manager has no user channel today).
   */
  subscribeEvents(address: Address, listener: (event: LimitEvent) => void): Unsubscribe
}

export type LimitServiceFactory = ServiceFactory<LimitService>
