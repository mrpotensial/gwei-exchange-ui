/**
 * `swap` service: quote, fee estimate, allowance and the swap plan (wrap, approve, swap, unwrap).
 * Market orders (Pro), Lite swaps and Markets quick buy all use it.
 *
 * Signing: every transaction is signed with `ctx.signTransaction` (Turnkey session key), sent with
 * `eth_sendRawTransaction` through `/api/rpc` and checked with `receipt.status`. See `steps.ts`.
 * There is no confirm dialog. The passkey is the only confirmation.
 */
import { z } from "zod"

import type { Address, Decimal } from "../types"
import { addressSchema, decimalSchema, moneySchema } from "../types"
import type { ServiceFactory } from "./context"
import type { TxPlan } from "../steps"

export const swapKindSchema = z.enum(["swap", "wrap", "unwrap"])
export type SwapKind = z.infer<typeof swapKindSchema>

/** A hop of the route, for the Route row. `percent` is `null` when the source gives no split (D6). */
export const routeHopSchema = z.object({
  /** "Uniswap V3", "Capricorn". */
  label: z.string(),
  percent: z.number().nullable(),
})

export const swapRouteSchema = z.object({
  /** Token symbols in order, for example ["USDC", "WMON"]. Add the WMON hop in the client for native MON ("MON → WMON → USDC"). */
  path: z.array(z.string()),
  /** Venue split. Empty array hides the split bar. */
  splits: z.array(routeHopSchema),
})
export type SwapRoute = z.infer<typeof swapRouteSchema>

export const quoteParamsSchema = z.object({
  /** The zero address means native MON. */
  tokenIn: addressSchema,
  tokenOut: addressSchema,
  /** Decimal string in `tokenIn` units. */
  amountIn: decimalSchema,
  slippageBps: z.number().int().min(0).max(10_000),
  maxPriceImpactBps: z.number().int().min(0).max(10_000),
})
export type QuoteParams = z.infer<typeof quoteParamsSchema>

export const swapQuoteSchema = z.object({
  kind: swapKindSchema,
  tokenIn: addressSchema,
  tokenOut: addressSchema,
  amountIn: decimalSchema,
  /** Expected amount out, decimal-adjusted. */
  amountOut: decimalSchema,
  /** `amountOut * (10000 - slippageBps) / 10000`, computed in the client (the on-chain quote ignores slippage, V1). */
  minAmountOut: decimalSchema,
  /** Out per 1 in, decimal-adjusted. Never the raw `pricing.price` (V1). */
  rate: decimalSchema,
  /** Price impact in basis points. `null` when the source cannot say. The adapter must not return the slippage as impact (V1). */
  priceImpactBps: z.number().nullable(),
  /**
   * Where `priceImpactBps` comes from. `quote`: the quote source measured it. `estimate`: the gap between the USD value received and
   * the USD value paid at the list prices, below 0 when the trader gets more. It also counts the fees and a list price that lags the
   * pool, so it never blocks an order. `null` when the impact is unknown.
   */
  priceImpactSource: z.enum(["quote", "estimate"]).nullable(),
  route: swapRouteSchema.nullable(),
  /** Gas units. `null` when unknown. */
  estimatedGas: z.string().nullable(),
  /** ms. "Quote updated 2s ago" counts from this. */
  quotedAt: z.number(),
  slippageBps: z.number().int(),
})
export type SwapQuote = z.infer<typeof swapQuoteSchema>

export const allowanceSchema = z.object({
  /** The contract that is allowed to spend: the aggregator. */
  spender: addressSchema,
  allowance: decimalSchema,
  /** `true` when `allowance >= amount`, or the token is native MON. */
  sufficient: z.boolean(),
})
export type Allowance = z.infer<typeof allowanceSchema>

/** Network fee for a number of transactions. `null` shows the dash placeholder. */
export const feeEstimateSchema = z.object({
  /** In MON. */
  fee: moneySchema,
  txCount: z.number().int(),
})
export type FeeEstimate = z.infer<typeof feeEstimateSchema>

export interface SwapPlanParams extends QuoteParams {
  /** The quote the user saw. The plan uses `minAmountOut` from it. */
  quote: SwapQuote
}

export interface SwapService {
  /**
   * Quote for a swap, or the 1:1 result of a wrap or an unwrap (`kind: "wrap" | "unwrap"`, no route, no network request).
   * Live source: `POST /api/swaps/quote` (`src/app/api/swaps/quote/route.ts`) through `src/lib/aggregator-client.ts`.
   * The adapter repairs the defects V1, V2 and D5: client-side `minAmountOut`, decimal-adjusted `rate`, `priceImpactBps` (the backend
   * quote path, else an estimate from the USD prices of the token directory) and a fast `no_route`.
   * Endpoint needed: the quote route must return a real `priceImpactBPS`, `route.splits`, and a 422 `NO_ROUTE` in under 2 s
   * (today a pair with no route takes 11.4 s and returns 504).
   * Errors: `no_route`, `unsupported_network` (testnet), `invalid_input`, `unavailable`, `timeout`, `rate_limited`.
   * The 1% warning and the max impact block are UI rules on a `priceImpactBps` the quote measured (constants in `lib/constants.ts`).
   */
  getQuote(params: QuoteParams): Promise<SwapQuote>

  /**
   * Network fee in MON for `txCount` transactions. `null` when the app cannot estimate it ("-").
   * Live source: none. Build it from the gas estimate times `eth_gasPrice` through `/api/rpc`. Boards: 1 tx 0.0021, 2 tx 0.0042, 3 tx 0.0063 MON.
   * Monad bills the gas limit, not the gas used: estimate with the limit.
   */
  estimateFee(opts: { txCount: number }): Promise<FeeEstimate | null>

  /**
   * Allowance of `token` for the aggregator, for the active wallet. Decides "Approve and buy ..." and the approve step.
   * Live source: ERC-20 `allowance(owner, spender)` (logic inside `useAggregatorSwap` today). Native MON is always sufficient.
   */
  getAllowance(opts: { token: Address; amount: Decimal }): Promise<Allowance>

  /**
   * Build the plan. Steps in order (ids are fixed):
   *   `wrap`     when `tokenIn` is native MON and `tokenOut` is not WMON. Label "Wrapping 1,000 MON".
   *   `approve`  when the token is an ERC-20 and the allowance is short. Label "Approving USDC". Amount: see `APPROVAL_MODE`.
   *   `swap`     `swapWithBestRoute(tokenIn, tokenOut, amountIn, amountOutMin, deadline)`. Output: `SwapStepOutput`.
   *   `unwrap`   when `tokenOut` is native MON and `NATIVE_OUT` is "unwrap".
   * A wrap alone and an unwrap alone are plans with the single step `wrap` or `unwrap` (kind "wrap" or "unwrap").
   * `plan.meta` has `{ quote, txCount }`.
   * Live source: `useAggregatorSwap.executeSwap` split into steps (`src/hooks/useAggregatorSwap.ts`).
   * Errors: `unauthenticated`, `unsupported_network`, `insufficient_balance`, `invalid_input`.
   */
  plan(params: SwapPlanParams): Promise<TxPlan>
}

export type SwapServiceFactory = ServiceFactory<SwapService>
/** The write methods. `live/swap.writes.ts` exports `createSwapWrites(ctx)`. The live adapter spreads it in. */
export type SwapWrites = Pick<SwapService, "plan">
