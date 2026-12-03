/**
 * `lend` service: Aave v3.0 style pool on Monad Mainnet (chain 143), test tokens only.
 *
 * Lend always runs on chain 143 whatever the network chip says (APP-MAP-06-08, B5). Use `ctx.rpcFor("mainnet")`.
 * Boards say "test tokens", never "Testnet".
 *
 * Gwei product rules in the live adapter and the plans:
 * - Cannot supply a token you borrow. Cannot borrow a token you supply. Borrow needs collateral.
 *   Throw `ServiceError("lend_blocked", ..., { detail: { reason } })`.
 * - Read `receipt.status` (the runner does). A reverted transaction is `reverted`.
 * - Repay "max": send `max` only when wallet balance >= debt, else send the exact wallet amount. Do not approve `maxUint256` for repay
 *   unless `APPROVAL_MODE` is "standing" (then it is the standing approval, same as supply).
 * - Withdraw "max" with debt: send the exact capped amount. Aave v3 rejects `maxUint256` that takes the health factor to 1.00 or below.
 * The health factor engine (`lend/engine.ts`: derive, banner, position, hfCol, hfTier) belongs to the Lend section, not to this layer.
 */
import { z } from "zod"

import type { Address, Decimal } from "../types"
import { addressSchema, decimalSchema } from "../types"
import type { TxPlan } from "../steps"
import type { ServiceFactory } from "./context"

export const lendMarketSchema = z.object({
  /** "tWMON2". The route `/lend/[market]` uses it. */
  symbol: z.string(),
  name: z.string(),
  address: addressSchema,
  decimals: z.number().int(),
  logoUrl: z.string().nullable(),
  /** Percent. Real values are close to 0 today (utilization 0.02%). */
  supplyApy: z.number(),
  borrowApy: z.number(),
  /** USD. */
  totalSupplied: decimalSchema,
  totalBorrowed: decimalSchema,
  /** Percent. */
  utilization: z.number(),
  /** Tokens that can be borrowed now. */
  availableLiquidity: decimalSchema,
  priceUsd: decimalSchema,
  /** Percent. Max LTV, liquidation threshold, liquidation bonus (above 100%), reserve factor. */
  ltv: z.number(),
  liquidationThreshold: z.number(),
  liquidationBonus: z.number(),
  reserveFactor: z.number(),
  borrowingEnabled: z.boolean(),
  usageAsCollateralEnabled: z.boolean(),
  /** "Variable" only. Borrow and Repay show "Variable rate only". */
  borrowRateType: z.literal("variable").default("variable"),
  aTokenAddress: addressSchema,
  variableDebtTokenAddress: addressSchema,
})
export type LendMarket = z.infer<typeof lendMarketSchema>

export const lendMarketListSchema = z.object({
  markets: z.array(lendMarketSchema),
  updatedAt: z.number().nullable(),
  /**
   * `true` shows the "Example data" chip. Live: always `false` (live rates are real). Mock: `true`.
   * Replaces `lend.isExampleRates`.
   */
  isExampleRates: z.boolean(),
})
export type LendMarketList = z.infer<typeof lendMarketListSchema>

export const rateRangeSchema = z.enum(["1d", "1w", "all"])
export type RateRange = z.infer<typeof rateRangeSchema>

export const ratePointSchema = z.object({
  /** ms. */
  time: z.number(),
  supplyApy: z.number(),
  borrowApy: z.number(),
  utilization: z.number(),
})
export type RatePoint = z.infer<typeof ratePointSchema>

export const interestModelSchema = z.object({
  symbol: z.string(),
  /** 21 points, utilization 0 to 100 step 5. */
  points: z.array(z.object({ utilization: z.number(), supplyApy: z.number(), borrowApy: z.number() })),
  optimalUtilization: z.number(),
  currentUtilization: z.number(),
})
export type InterestModel = z.infer<typeof interestModelSchema>

/** `on` and `off` are the state of the collateral switch. `unavailable` means the source cannot read it (no `getUserConfiguration` in `POOL_ABI` yet). */
export const collateralStateSchema = z.enum(["on", "off", "unavailable"])
export type CollateralState = z.infer<typeof collateralStateSchema>

export const reserveBalanceSchema = z.object({
  symbol: z.string(),
  address: addressSchema,
  /** Tokens. */
  supplied: decimalSchema,
  suppliedUsd: decimalSchema,
  borrowed: decimalSchema,
  borrowedUsd: decimalSchema,
  collateral: collateralStateSchema,
  supplyApy: z.number(),
  borrowApy: z.number(),
})
export type ReserveBalance = z.infer<typeof reserveBalanceSchema>

export const lendPositionSchema = z.object({
  address: addressSchema,
  /** USD. */
  supplied: decimalSchema,
  borrowed: decimalSchema,
  canBorrow: decimalSchema,
  /**
   * Health factor, for example "2.00". `null` means no debt ("No debt", white). The pool returns max uint256 for no debt.
   * Round to 2 decimals before you pick a tier.
   */
  healthFactor: decimalSchema.nullable(),
  /** Weighted percent. `null` with no supply. Replaces "Earning". */
  earningApy: z.number().nullable(),
  /** Weighted percent. `null` with no debt. Replaces "Paying". */
  payingApy: z.number().nullable(),
  /** Pool liquidation threshold in percent (`currentLiquidationThreshold` / 100). */
  liquidationThreshold: z.number(),
  ltv: z.number(),
  reserves: z.array(reserveBalanceSchema),
  updatedAt: z.number(),
})
export type LendPosition = z.infer<typeof lendPositionSchema>

export const walletBalancesSchema = z.record(z.string(), decimalSchema)
/** Reserve symbol to wallet balance in tokens. */
export type LendWalletBalances = z.infer<typeof walletBalancesSchema>

export interface LendAmountParams {
  symbol: string
  /** Tokens. */
  amount: Decimal
}
export interface LendMaxParams extends LendAmountParams {
  /** `true` when the user selected Max. The adapter decides between `maxUint256` and an exact amount (see the rules above). */
  max: boolean
}

export interface LendService {
  /**
   * All reserves with live numbers. The list page, the market switcher and the pair picker "Lend" tab use it.
   * Live source: `GET /api/lending` (`src/app/api/lending/route.ts`): viem multicall on `rpc.monad.xyz`, 6 reserves, 30 s cache.
   * Add `liquidationBonus` and `reserveFactor` from `LENDING_RESERVES` (the route lacks them), or read backend
   * `GET /api/lending/markets` (it returns both). Merge WebSocket `lending_data` by `symbol`, never replace.
   * Errors: `unavailable`, `network`, `parse`.
   */
  listMarkets(): Promise<LendMarketList>

  /** One reserve by symbol (case-insensitive) or address. `null` shows "This market doesn’t exist." */
  getMarket(symbolOrAddress: string): Promise<LendMarket | null>

  /**
   * Rates chart series.
   * Live source: browser call `GET {API}/api/lending/markets/{symbol}/rates?period=&limit=` (5 min samples, 500 points max, `period` ignored).
   * Endpoint needed: a same-origin proxy `GET /api/lending/markets/{symbol}/rates` that honours `period` (1d, 1w, all).
   * The backend allows CORS for 3 origins only. Returns `[]` when there are no points (the chart then draws the flat line).
   */
  getRateHistory(symbol: string, range: RateRange): Promise<RatePoint[]>

  /**
   * Interest model curve and the 3 rows. Live source: `GET {API}/api/lending/interest-model?symbol=`
   * (a proxy is needed for CORS, as above).
   */
  getInterestModel(symbol: string): Promise<InterestModel>

  /**
   * The wallet's position: totals, health factor and per-reserve balances with the collateral state.
   * Replaces `lend.position`, `lend.reserveBalances` and `lend.collateralState`.
   * Live source: `Pool.getUserAccountData` plus aToken and variable debt `balanceOf` per reserve (use ONE multicall; today it is 12 serial
   * calls in `useLending.refreshPosition`). USD uses the live oracle `getAssetsPrices`, never the static `oraclePrice` (F14).
   * Collateral state: `Pool.getUserConfiguration(user)` is not in `POOL_ABI` yet. Add it. Until then `collateral` is "unavailable".
   * Errors: `unauthenticated`, `unavailable`, `network`.
   */
  getPosition(address: Address): Promise<LendPosition>

  /**
   * Wallet balances of the reserve tokens ("Wallet 1,100.00", the amount well). Live source: ERC-20 `balanceOf` multicall on chain 143.
   * Replaces `lend.walletBalance(token)`.
   */
  getWalletBalances(address: Address): Promise<LendWalletBalances>

  /**
   * Supply. Steps: `approve?` then `supply`. Labels "Approving tWMON2", "Supplying tWMON2".
   * Live source: `useLending.supply` (`src/hooks/useLending.ts`). Pool `supply(asset, amount, user, 0)`.
   * Errors: `lend_blocked` (you borrow this token), `insufficient_balance`, `insufficient_gas`, `user_rejected`, `reverted`.
   */
  planSupply(params: LendAmountParams): Promise<TxPlan>

  /** Withdraw. One step `withdraw`. Errors: `health_factor`, `insufficient_balance` (more than supplied), `reverted`. */
  planWithdraw(params: LendMaxParams): Promise<TxPlan>

  /**
   * Borrow (variable rate). One step `borrow`.
   * Errors: `lend_blocked` (you supply this token, no collateral, nothing to borrow), `health_factor`, `reverted`.
   */
  planBorrow(params: LendAmountParams): Promise<TxPlan>

  /** Repay. Steps: `approve?` then `repay`. Errors: `lend_blocked` (no debt), `insufficient_balance`, `reverted`. */
  planRepay(params: LendMaxParams): Promise<TxPlan>

  /**
   * The "Use as collateral" switch. One step `collateral`: `Pool.setUserUseReserveAsCollateral(asset, bool)`.
   * Live source: none yet. Needs the ABI entry `setUserUseReserveAsCollateral` in `POOL_ABI` (F15).
   * Errors: `lend_blocked` (locked while the user has debt), `not_implemented`.
   */
  planSetCollateral(params: { symbol: string; enabled: boolean }): Promise<TxPlan>

  /**
   * Does the wallet's allowance for the pool cover `amount` of this reserve? Decides the button label "Approve and supply 100 tWMON2"
   * (Supply and Repay only). Live source: ERC-20 `allowance(owner, Pool)`. `sufficient` is `false` when the read fails, so the label stays honest.
   * Errors: `unauthenticated`, `unavailable`.
   */
  getAllowance(params: LendAmountParams): Promise<{ sufficient: boolean }>
}

export type LendServiceFactory = ServiceFactory<LendService>
/** The write methods. `live/lend.writes.ts` exports `createLendWrites(ctx)`. The live adapter spreads it in. */
export type LendWrites = Pick<LendService, "planSupply" | "planWithdraw" | "planBorrow" | "planRepay" | "planSetCollateral">
