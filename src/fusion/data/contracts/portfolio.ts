/**
 * `portfolio` service: balances, net worth, history tables and the Withdraw plan.
 *
 * Balances use `GET /api/balances?address=&network=`. That route has two defects the live adapter must repair (APP-MAP-06-08 F2, F3):
 * - USD is 0 for every token except stablecoins. Price each row as `balance x market price` from `market.listTokens`.
 * - It does not return the test tokens. Add the 6 faucet tokens from `FAUCET_TOKENS` (flag `isTest`), exclude them from net worth
 *   and the breakdown (they have no value).
 * Use bigint math for the raw balance (`Number(raw)` loses precision above 2^53).
 *
 * Withdraw (wallet) is native MON only. It keeps the review step. It signs through `ctx.signTransaction` (session key),
 * never through `@turnkey/viem createAccount` with the parent org id (`src/lib/web3.ts:123`).
 */
import { z } from "zod"

import type { Address, Decimal, HistoryRange } from "../types"
import { addressSchema, decimalSchema, hexSchema, moneySchema, sideSchema, tokenSchema } from "../types"
import type { TxPlan } from "../steps"
import type { ServiceFactory } from "./context"

export const balanceRowSchema = z.object({
  token: tokenSchema,
  /** The total on the board row: `available + inOrders`. */
  balance: decimalSchema,
  /** What the wallet holds and the ticket can spend. Equals `balance` while no limit order is open. */
  available: decimalSchema,
  /** Funds held by open limit orders ("100.00 in orders"). "0" without orders. */
  inOrders: decimalSchema,
  price: decimalSchema.nullable(),
  /** `null` for test tokens and for tokens with no price. */
  usd: decimalSchema.nullable(),
  /** Share of net worth in percent. `null` when `usd` is `null`. */
  percent: z.number().nullable(),
})
export type BalanceRow = z.infer<typeof balanceRowSchema>

export const balanceListSchema = z.object({
  address: addressSchema,
  rows: z.array(balanceRowSchema),
  /** Sum of `usd`, including funds in orders. `null` when no price is known. */
  totalUsd: decimalSchema.nullable(),
  updatedAt: z.number(),
})
export type BalanceList = z.infer<typeof balanceListSchema>

export const netWorthSchema = z.object({
  usd: decimalSchema.nullable(),
  updatedAt: z.number().nullable(),
})
export type NetWorth = z.infer<typeof netWorthSchema>

export const historyPointSchema = z.object({
  /** ms. */
  time: z.number(),
  usd: decimalSchema,
  /**
   * Net deposits up to this time: everything sent into the wallet minus everything sent out, in USD at the time of each
   * transfer. Optional. The P/L view subtracts its change from the value change, so a deposit is not shown as profit.
   * Without it, P/L equals the value change.
   */
  flowUsd: decimalSchema.optional(),
})
export type HistoryPoint = z.infer<typeof historyPointSchema>

export const orderHistoryRowSchema = z.object({
  id: z.string(),
  time: z.number(),
  kind: z.enum(["limit", "market"]),
  side: sideSchema,
  pairLabel: z.string(),
  size: decimalSchema,
  price: decimalSchema,
  /** 0 to 100. */
  filledPercent: z.number(),
  status: z.enum(["filled", "partial", "cancelled", "failed"]),
  /** `null` keeps the placeholder `[0x…]`. */
  txHash: hexSchema.nullable(),
})
export type OrderHistoryRow = z.infer<typeof orderHistoryRowSchema>

export const fillRowSchema = z.object({
  id: z.string(),
  time: z.number(),
  pairLabel: z.string(),
  side: sideSchema,
  size: decimalSchema,
  price: decimalSchema,
  total: decimalSchema,
  /** In MON. `null` when unknown. */
  fee: decimalSchema.nullable(),
  txHash: hexSchema.nullable(),
})
export type FillRow = z.infer<typeof fillRowSchema>

/**
 * One row of "Deposits & withdrawals": money that came into the wallet (`in`) or went out of it (`out`).
 * A swap is not a row: it has a transfer in and a transfer out in the same transaction, and it shows in Order history.
 */
export const transferRowSchema = z.object({
  id: z.string(),
  /** ms. */
  time: z.number(),
  direction: z.enum(["in", "out"]),
  symbol: z.string(),
  /** Always positive. The table writes the sign from `direction`. */
  amount: decimalSchema,
  /** USD at the price when the transfer happened. `null` when no price is known. */
  usd: decimalSchema.nullable(),
  txHash: hexSchema.nullable(),
})
export type TransferRow = z.infer<typeof transferRowSchema>

export interface HistoryPageOptions {
  offset?: number
  limit?: number
}

export interface WithdrawParams {
  /** Recipient. The adapter validates it with `isAddress`. Never prefill it. */
  to: Address
  /** Tokens of `token` (MON when `token` is missing), decimal string, up to 18 decimals. */
  amount: Decimal
  /**
   * Optional (added by the portfolio build). An ERC-20 to send. Missing or the zero address means native MON.
   * The Withdraw dialog sets it when the overlay opens with a `token` prop. The fee is always paid in MON.
   */
  token?: Address
}

export const withdrawQuoteSchema = z.object({
  /** Network fee in MON. `null` shows "-". */
  fee: moneySchema.nullable(),
  /** The most the wallet can send: balance minus the fee, rounded down to 4 decimals. */
  max: decimalSchema,
})
export type WithdrawQuote = z.infer<typeof withdrawQuoteSchema>

export interface PortfolioService {
  /**
   * All balances of a wallet on the current network (the network chip decides), with USD, share and funds in orders.
   * Live source: `GET /api/balances?address=&network=` (`src/app/api/balances/route.ts`), repaired as described at the top.
   * Replaces `wallet.getBalance`, `wallet.balances`, `portfolio.balances`, `lend.walletBalance` (for non-lend uses).
   * "in orders": `limit.getReserved(address)` is merged in when the limit service is enabled.
   * Errors: `unavailable`, `network`, `timeout`, `parse`.
   */
  getBalances(address: Address): Promise<BalanceList>

  /**
   * Net worth of one wallet, for the account pill and the account menu rows (one call for each wallet).
   * Live source: `getBalances(address).totalUsd`. Lend supply and debt are not added (owner question).
   */
  getNetWorth(address: Address): Promise<NetWorth>

  /**
   * Net worth history for the chart. 1d: 7 points, 1w: 43, all: 72 (4 hour step).
   * Live source: none. Returns `[]` and the card shows "Portfolio history is not available yet."
   * Endpoint needed: `GET /api/portfolio/{address}/history?range=1d|1w|all`
   *   response `{ success: true, data: [{ t: number (seconds), usd: string, flowUsd?: string }] }`, from a snapshot job.
   *   `flowUsd` (net deposits so far) makes the P/L view correct. See `plPoints` in sections/portfolio/util.ts.
   */
  getNetWorthHistory(address: Address, range: HistoryRange): Promise<HistoryPoint[]>

  /**
   * Order history: market orders and limit orders, newest first. Replaces `portfolio.orderHistory` and `swap.history`.
   * Live source: none. Today's History shows native MON transfers with invented prices (V5). The backend
   * `GET /api/orders/{address}/history` exists and returns an empty list (legacy service). It has no proxy.
   * Endpoint needed: a swap execution log. Option 1: the client reports each confirmed swap, `POST /api/swaps/executions`
   * `{ txHash, tokenIn, tokenOut, amountIn, amountOut, address }`. Option 2: an indexer of the `SwapExecuted` event.
   * Then `GET /api/orders/{address}/history?offset=&limit=` returns `{ success: true, data: OrderHistoryRow[] }`.
   * Limit rows come from `limit.listHistory` when the limit service is enabled.
   */
  listOrderHistory(address: Address, opts?: HistoryPageOptions): Promise<OrderHistoryRow[]>

  /** Fills: market fills and limit fills. Replaces `portfolio.fillHistory`, `portfolio.listFills`. Source: as `listOrderHistory`, route `/fills`. */
  listFills(address: Address, opts?: HistoryPageOptions): Promise<FillRow[]>

  /**
   * Deposits and withdrawals of the wallet, newest first.
   * Live source: none. The public RPC reads 100 blocks per request and cannot list native MON transfers, so the rows need
   * an indexer or an explorer API on the backend.
   * Endpoint needed: `GET /api/portfolio/{address}/transfers?offset=&limit=` returns `{ success: true, data: TransferRow[] }`.
   * Rules: a deposit is a transfer in with no transfer out in the same transaction, a withdrawal is the reverse, and a swap
   * (in and out in one transaction) is left out. `usd` uses the price at the time of the transfer.
   * The same data gives `flowUsd` for `getNetWorthHistory`.
   */
  listTransfers(address: Address, opts?: HistoryPageOptions): Promise<TransferRow[]>

  /**
   * Fee and the Max amount for Withdraw. With `token` (an ERC-20) `max` is the full token balance and `fee` is still in MON.
   * Live source: `ctx.rpc.prepareTransactionRequest` (gas x maxFeePerGas). Replaces `wallet.estimateFee`.
   * Errors: `invalid_input` (bad address), `unavailable`.
   */
  getWithdrawQuote(params: { to: Address; amount?: Decimal; token?: Address }): Promise<WithdrawQuote>

  /**
   * Withdraw plan: one step `transfer` (native MON). Replaces `wallet.sendNative`.
   * The UI shows the review step before it runs the plan. Labels "Withdrawing 100 MON", "Withdrew 100 MON", "Withdrawal failed".
   * Errors: `invalid_input`, `insufficient_balance` (amount plus fee), `insufficient_gas`, `user_rejected`, `reverted`.
   * `user_rejected` maps to the copy "You cancelled the passkey request. Nothing was sent." Any other failure maps to
   * "The network rejected this transaction. Nothing was sent."
   */
  planWithdraw(params: WithdrawParams): Promise<TxPlan>
}

export type PortfolioServiceFactory = ServiceFactory<PortfolioService>
/** The write methods. `live/portfolio.writes.ts` exports `createPortfolioWrites(ctx)`. The live adapter spreads it in. */
export type PortfolioWrites = Pick<PortfolioService, "planWithdraw">
