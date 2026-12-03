/**
 * Live lend writes: `planSupply`, `planWithdraw`, `planBorrow`, `planRepay`, `planSetCollateral`.
 * Contract: ../contracts/lend.ts (`LendWrites`).
 *
 * Pool: Aave v3.0 style, Monad Mainnet (chain 143), test tokens only. Every call runs on Mainnet, whatever the network chip says.
 * Step ids: `approve`, `supply`, `withdraw`, `borrow`, `repay`, `collateral`.
 *
 * Rules the plans keep:
 * - Gwei blocks (`lend_blocked`): supply a token you borrow, borrow a token you supply, borrow with no collateral, a Max
 *   withdraw from a pool with no cash.
 * - A withdraw or a borrow that would take the health factor to 1.00 or below is refused before it is signed (`health_factor`),
 *   by a simulation of the call on the node. The runner also checks `receipt.status`.
 * - Repay "Max": `maxUint256` only when the wallet holds the debt plus a 0.1% buffer. Else the exact wallet balance.
 *   The approval is the debt plus the buffer, never `maxUint256`, unless `APPROVAL_MODE` is "standing".
 * - Withdraw "Max" with debt: the exact amount that keeps a safety margin, never `maxUint256` (Aave v3 rejects it).
 *   With or without debt, Max never asks for more than the pool's cash.
 */
import { encodeFunctionData } from "viem"

import {
  APPROVAL_MODE,
  LENDING_CONTRACTS,
  LENDING_RESERVES,
  MAX_UINT256,
  POOL_ABI,
  PRICE_ORACLE_ABI,
  getLendingReserve,
} from "../../lib/constants"
import type { LendingReserve } from "@/config/lending"

import { formatAmount } from "../../lib/format"
import { erc20Abi, poolAbi, VARIABLE_RATE_MODE } from "../chain/abis"
import { fromUnits, minBigInt, toUnits } from "../chain/amounts"
import { approvalAmount, approveStep, needsApproval } from "../chain/erc20"
import { CONTRACT_NETWORK, requireActiveAddress } from "../chain/network"
import { readTokenMeta } from "../chain/tokens"
import { chainStep } from "../chain/tx"
import type { AdapterContext, LendAmountParams, LendMaxParams, LendWrites } from "../contracts"
import { makePlan, type TxPlan, type TxPlanStep } from "../steps"
import { ServiceError, isServiceError, type Address } from "../types"

type Reserve = LendingReserve

const ZERO = BigInt(0)
const BPS = BigInt(10_000)
const POOL = LENDING_CONTRACTS.Pool

export function createLendWrites(ctx: AdapterContext): LendWrites {
  return {
    planSupply: (params) => planSupply(ctx, params),
    planWithdraw: (params) => planWithdraw(ctx, params),
    planBorrow: (params) => planBorrow(ctx, params),
    planRepay: (params) => planRepay(ctx, params),
    planSetCollateral: (params) => planSetCollateral(ctx, params),
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Errors
// ---------------------------------------------------------------------------------------------------------------
function blocked(reason: string, message: string): ServiceError {
  return new ServiceError("lend_blocked", message, { retryable: false, detail: { reason } })
}

/**
 * Pull the Aave error code out of a failed simulation or estimate. Aave v3.0 reverts with a string code:
 * 35 health factor below the liquidation threshold, 36 collateral cannot cover the new borrow, 34 no collateral balance,
 * 50 borrow cap, 51 supply cap. Returns `null` for any other failure (the transaction path then reports it).
 */
export function mapLendRevert(error: unknown): ServiceError | null {
  const parts: string[] = []
  let current: unknown = error
  for (let depth = 0; depth < 5 && current; depth += 1) {
    if (current instanceof Error) {
      parts.push(current.message)
      const details = (current as { details?: unknown; shortMessage?: unknown }).details
      if (typeof details === "string") parts.push(details)
      current = (current as { cause?: unknown }).cause
    } else break
  }
  const text = parts.join(" ")
  const match = /execution reverted:?\s*(?:with (?:the following )?reason:?\s*)?"?(\d{1,2})"?(?![\dxa-fA-F.])/i.exec(text) ?? /reason:\s*"?(\d{1,2})"?(?![\dxa-fA-F.])/i.exec(text)
  if (!match) return null
  switch (match[1]) {
    case "35":
    case "36":
      return new ServiceError("health_factor", "This would take the health factor too low.", { cause: error, retryable: false, detail: { aaveCode: match[1] } })
    case "34":
      return blocked("no_collateral", "Supply collateral first.")
    case "50":
      return blocked("borrow_cap", "The borrow cap of this market is reached.")
    case "51":
      return blocked("supply_cap", "The supply cap of this market is reached.")
    default:
      return null
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Reads (one place, all on Mainnet)
// ---------------------------------------------------------------------------------------------------------------
function reserveOf(symbol: string): Reserve {
  const exact = getLendingReserve(symbol)
  const reserve = exact ?? LENDING_RESERVES.find((r) => r.symbol.toLowerCase() === String(symbol).toLowerCase())
  if (!reserve) throw new ServiceError("invalid_input", `${symbol} is not a lending market.`, { retryable: false })
  return reserve
}

interface Balances {
  /** aToken balance: what the wallet supplied, with interest. */
  supplied: bigint
  /** Variable debt token balance. */
  debt: bigint
  /** Wallet balance of the underlying token. */
  wallet: bigint
}

async function readBalances(ctx: AdapterContext, owner: Address, reserve: Reserve): Promise<Balances> {
  const rpc = ctx.rpcFor(CONTRACT_NETWORK)
  const [supplied, debt, wallet] = await Promise.all([
    rpc.readContract({ address: reserve.aTokenAddress, abi: erc20Abi, functionName: "balanceOf", args: [owner] }),
    rpc.readContract({ address: reserve.variableDebtTokenAddress, abi: erc20Abi, functionName: "balanceOf", args: [owner] }),
    rpc.readContract({ address: reserve.address, abi: erc20Abi, functionName: "balanceOf", args: [owner] }),
  ])
  return { supplied, debt, wallet }
}

async function readAccount(ctx: AdapterContext, owner: Address) {
  const [totalCollateralBase, totalDebtBase, availableBorrowsBase, currentLiquidationThreshold, ltv, healthFactor] = await ctx
    .rpcFor(CONTRACT_NETWORK)
    .readContract({ address: POOL, abi: poolAbi, functionName: "getUserAccountData", args: [owner] })
  return { totalCollateralBase, totalDebtBase, availableBorrowsBase, currentLiquidationThreshold, ltv, healthFactor }
}

/** `true` when the reserve counts as collateral for this wallet (bit `2 x id + 1` of the user configuration). A failed read counts as "yes". */
async function usesAsCollateral(ctx: AdapterContext, owner: Address, reserve: Reserve): Promise<boolean> {
  try {
    const rpc = ctx.rpcFor(CONTRACT_NETWORK)
    const [data, config] = await Promise.all([
      rpc.readContract({ address: POOL, abi: POOL_ABI, functionName: "getReserveData", args: [reserve.address] }),
      rpc.readContract({ address: POOL, abi: poolAbi, functionName: "getUserConfiguration", args: [owner] }),
    ])
    const bit = BigInt(data.id) * BigInt(2) + BigInt(1)
    return ((config.data >> bit) & BigInt(1)) === BigInt(1)
  } catch {
    return true
  }
}

/**
 * The most a wallet can withdraw of one reserve and keep a health factor above 1.00, with a 1% margin, and never more than
 * the pool's cash (with or without debt). Solves `(collateral x avgLT - w x reserveLT) / debt >= 1` for `w` in base
 * currency, then converts it to tokens. `byCash` is true when the pool's cash is the limit.
 */
async function maxSafeWithdraw(ctx: AdapterContext, owner: Address, reserve: Reserve, balances: Balances): Promise<{ amount: bigint; byCash: boolean }> {
  const rpc = ctx.rpcFor(CONTRACT_NETWORK)
  const account = await readAccount(ctx, owner)
  let limit = balances.supplied
  if (account.totalDebtBase > ZERO && reserve.liquidationThreshold > 0 && (await usesAsCollateral(ctx, owner, reserve))) {
    const numerator = account.totalCollateralBase * account.currentLiquidationThreshold - account.totalDebtBase * BPS
    if (numerator <= ZERO) return { amount: ZERO, byCash: false }
    const withdrawBase = numerator / BigInt(reserve.liquidationThreshold)
    const price = await rpc.readContract({ address: LENDING_CONTRACTS.PriceOracle, abi: PRICE_ORACLE_ABI, functionName: "getAssetPrice", args: [reserve.address] })
    if (price === ZERO) return { amount: ZERO, byCash: false }
    const tokens = (withdrawBase * BigInt(10) ** BigInt(reserve.decimals)) / price
    limit = minBigInt(limit, (tokens * BigInt(99)) / BigInt(100))
  }
  // The pool can pay out only the cash it holds.
  try {
    const cash = await rpc.readContract({ address: reserve.address, abi: erc20Abi, functionName: "balanceOf", args: [reserve.aTokenAddress] })
    if (cash < limit) return { amount: cash, byCash: true }
  } catch {
    /* keep the limit */
  }
  return { amount: limit, byCash: false }
}

function step(ctx: AdapterContext, spec: { id: "supply" | "withdraw" | "borrow" | "repay" | "collateral"; label: string; doneLabel: string; failedLabel: string; data: () => `0x${string}` }): TxPlanStep {
  return chainStep(ctx, {
    id: spec.id,
    kind: spec.id,
    label: spec.label,
    doneLabel: spec.doneLabel,
    failedLabel: spec.failedLabel,
    network: CONTRACT_NETWORK,
    request: () => ({ to: POOL, data: spec.data() }),
    mapError: (error) => (isServiceError(error) ? error : (mapLendRevert(error) ?? error)),
  })
}

// ---------------------------------------------------------------------------------------------------------------
// Plans
// ---------------------------------------------------------------------------------------------------------------
async function planSupply(ctx: AdapterContext, params: LendAmountParams): Promise<TxPlan> {
  const owner = requireActiveAddress(ctx)
  const reserve = reserveOf(params.symbol)
  const amount = toUnits(params.amount, reserve.decimals)
  if (amount <= ZERO) throw new ServiceError("invalid_input", "Enter an amount.", { retryable: false })

  const balances = await readBalances(ctx, owner, reserve)
  // Gwei rule: a wallet cannot supply a token it borrows.
  if (balances.debt > ZERO) throw blocked("borrowing_asset", `Repay your ${reserve.symbol} debt before you supply it.`)
  if (balances.wallet < amount) throw new ServiceError("insufficient_balance", "The wallet holds less than this amount.", { retryable: false })

  const token = await readTokenMeta(ctx, CONTRACT_NETWORK, reserve.address)
  const approve = { network: CONTRACT_NETWORK, token, spender: POOL, needed: amount }
  const steps: TxPlanStep[] = []
  if (await needsApproval(ctx, approve, owner)) steps.push(approveStep(ctx, approve))
  steps.push(
    step(ctx, {
      id: "supply",
      label: `Supplying ${reserve.symbol}`,
      doneLabel: `Supplied ${reserve.symbol}`,
      failedLabel: "Supply failed",
      data: () => encodeFunctionData({ abi: poolAbi, functionName: "supply", args: [reserve.address, amount, owner, 0] }),
    }),
  )
  return makePlan({
    kind: "lend",
    title: `Supplying ${formatAmount(params.amount, { maxDecimals: 6 })} ${reserve.symbol}`,
    steps,
    meta: { action: "supply", symbol: reserve.symbol, amount: params.amount, approvalMode: APPROVAL_MODE, txCount: steps.length },
  })
}

async function planWithdraw(ctx: AdapterContext, params: LendMaxParams): Promise<TxPlan> {
  const owner = requireActiveAddress(ctx)
  const reserve = reserveOf(params.symbol)
  const balances = await readBalances(ctx, owner, reserve)
  if (balances.supplied === ZERO) throw new ServiceError("insufficient_balance", "Nothing is supplied in this market.", { retryable: false })

  let amount: bigint
  let exact = true
  if (params.max) {
    const safe = await maxSafeWithdraw(ctx, owner, reserve, balances)
    if (safe.amount >= balances.supplied) {
      // Taking everything keeps the health factor above 1.00 (or there is no debt). `maxUint256` also takes the interest of the last block.
      amount = MAX_UINT256
      exact = false
    } else {
      if (safe.amount === ZERO) {
        throw safe.byCash
          ? blocked("no_liquidity", `The pool has no ${reserve.symbol} to pay out right now.`)
          : new ServiceError("health_factor", "Repay some debt before you withdraw.", { retryable: false })
      }
      amount = safe.amount
    }
  } else {
    amount = toUnits(params.amount, reserve.decimals)
    if (amount <= ZERO) throw new ServiceError("invalid_input", "Enter an amount.", { retryable: false })
    if (amount > balances.supplied) throw new ServiceError("insufficient_balance", "You supplied less than this amount.", { retryable: false })
  }

  // Refuse a withdraw that the pool would reject, before the wallet signs. Any other simulation failure is left to the send.
  try {
    await ctx.rpcFor(CONTRACT_NETWORK).simulateContract({ account: owner, address: POOL, abi: poolAbi, functionName: "withdraw", args: [reserve.address, amount, owner] })
  } catch (error) {
    const mapped = mapLendRevert(error)
    if (mapped) throw mapped
  }

  const shown = exact ? fromUnits(amount, reserve.decimals) : fromUnits(balances.supplied, reserve.decimals)
  return makePlan({
    kind: "lend",
    title: `Withdrawing ${formatAmount(shown, { maxDecimals: 6 })} ${reserve.symbol}`,
    steps: [
      step(ctx, {
        id: "withdraw",
        label: `Withdrawing ${reserve.symbol}`,
        doneLabel: `Withdrew ${reserve.symbol}`,
        failedLabel: "Withdraw failed",
        data: () => encodeFunctionData({ abi: poolAbi, functionName: "withdraw", args: [reserve.address, amount, owner] }),
      }),
    ],
    meta: { action: "withdraw", symbol: reserve.symbol, amount: shown, max: !!params.max, txCount: 1 },
  })
}

async function planBorrow(ctx: AdapterContext, params: LendAmountParams): Promise<TxPlan> {
  const owner = requireActiveAddress(ctx)
  const reserve = reserveOf(params.symbol)
  if (!reserve.borrowingEnabled) throw blocked("borrowing_disabled", `Borrowing ${reserve.symbol} is off.`)
  const amount = toUnits(params.amount, reserve.decimals)
  if (amount <= ZERO) throw new ServiceError("invalid_input", "Enter an amount.", { retryable: false })

  const [balances, account] = await Promise.all([readBalances(ctx, owner, reserve), readAccount(ctx, owner)])
  // Gwei rule: a wallet cannot borrow a token it supplies.
  if (balances.supplied > ZERO) throw blocked("supplying_asset", `Withdraw your ${reserve.symbol} supply before you borrow it.`)
  if (account.totalCollateralBase === ZERO) throw blocked("no_collateral", "Supply collateral first.")
  if (account.availableBorrowsBase === ZERO) throw blocked("nothing_to_borrow", "You cannot borrow more right now.")

  try {
    await ctx.rpcFor(CONTRACT_NETWORK).simulateContract({
      account: owner,
      address: POOL,
      abi: poolAbi,
      functionName: "borrow",
      args: [reserve.address, amount, VARIABLE_RATE_MODE, 0, owner],
    })
  } catch (error) {
    const mapped = mapLendRevert(error)
    if (mapped) throw mapped
  }

  return makePlan({
    kind: "lend",
    title: `Borrowing ${formatAmount(params.amount, { maxDecimals: 6 })} ${reserve.symbol}`,
    steps: [
      step(ctx, {
        id: "borrow",
        label: `Borrowing ${reserve.symbol}`,
        doneLabel: `Borrowed ${reserve.symbol}`,
        failedLabel: "Borrow failed",
        data: () => encodeFunctionData({ abi: poolAbi, functionName: "borrow", args: [reserve.address, amount, VARIABLE_RATE_MODE, 0, owner] }),
      }),
    ],
    meta: { action: "borrow", symbol: reserve.symbol, amount: params.amount, txCount: 1 },
  })
}

async function planRepay(ctx: AdapterContext, params: LendMaxParams): Promise<TxPlan> {
  const owner = requireActiveAddress(ctx)
  const reserve = reserveOf(params.symbol)
  const balances = await readBalances(ctx, owner, reserve)
  if (balances.debt === ZERO) throw blocked("no_debt", `You have no ${reserve.symbol} debt.`)

  // Interest accrues every block. A 0.1% buffer covers the blocks between the plan and the transaction.
  const buffer = balances.debt / BigInt(1000) + BigInt(1)
  let repayAmount: bigint
  let needed: bigint
  if (params.max) {
    if (balances.wallet === ZERO) throw new ServiceError("insufficient_balance", "The wallet holds no tokens to repay with.", { retryable: false })
    if (balances.wallet >= balances.debt + buffer) {
      repayAmount = MAX_UINT256 // The pool takes the exact debt at execution time.
      needed = balances.debt + buffer
    } else {
      repayAmount = balances.wallet // The wallet cannot cover the debt: repay what it holds, in an exact amount.
      needed = balances.wallet
    }
  } else {
    repayAmount = toUnits(params.amount, reserve.decimals)
    if (repayAmount <= ZERO) throw new ServiceError("invalid_input", "Enter an amount.", { retryable: false })
    if (repayAmount > balances.wallet) throw new ServiceError("insufficient_balance", "The wallet holds less than this amount.", { retryable: false })
    needed = repayAmount
  }

  const token = await readTokenMeta(ctx, CONTRACT_NETWORK, reserve.address)
  // "standing": MAX_UINT256 once. "exact": the debt plus the buffer, or the amount of this repay. Never maxUint256 in "exact".
  const approve = { network: CONTRACT_NETWORK, token, spender: POOL, needed, amount: approvalAmount(needed) }
  const steps: TxPlanStep[] = []
  if (await needsApproval(ctx, approve, owner)) steps.push(approveStep(ctx, approve))
  const shown = params.max ? fromUnits(minBigInt(balances.debt, balances.wallet), reserve.decimals) : params.amount
  steps.push(
    step(ctx, {
      id: "repay",
      label: `Repaying ${reserve.symbol}`,
      doneLabel: `Repaid ${reserve.symbol}`,
      failedLabel: "Repay failed",
      data: () => encodeFunctionData({ abi: poolAbi, functionName: "repay", args: [reserve.address, repayAmount, VARIABLE_RATE_MODE, owner] }),
    }),
  )
  return makePlan({
    kind: "lend",
    title: `Repaying ${formatAmount(shown, { maxDecimals: 6 })} ${reserve.symbol}`,
    steps,
    meta: { action: "repay", symbol: reserve.symbol, amount: shown, max: !!params.max, approvalMode: APPROVAL_MODE, txCount: steps.length },
  })
}

async function planSetCollateral(ctx: AdapterContext, params: { symbol: string; enabled: boolean }): Promise<TxPlan> {
  const owner = requireActiveAddress(ctx)
  const reserve = reserveOf(params.symbol)
  if (!reserve.usageAsCollateralEnabled) throw blocked("not_collateral", `${reserve.symbol} cannot be used as collateral.`)

  // Turning collateral off while the wallet has debt could make the position unsafe. The pool checks it too (error 35).
  if (!params.enabled) {
    const account = await readAccount(ctx, owner)
    if (account.totalDebtBase > ZERO) throw blocked("has_debt", "Repay your debt before you turn collateral off.")
  }

  return makePlan({
    kind: "collateral",
    title: `${params.enabled ? "Turning on" : "Turning off"} collateral for ${reserve.symbol}`,
    steps: [
      step(ctx, {
        id: "collateral",
        label: `${params.enabled ? "Turning on" : "Turning off"} collateral`,
        doneLabel: `Collateral ${params.enabled ? "on" : "off"}`,
        failedLabel: "Collateral change failed",
        data: () => encodeFunctionData({ abi: poolAbi, functionName: "setUserUseReserveAsCollateral", args: [reserve.address, params.enabled] }),
      }),
    ],
    meta: { action: "collateral", symbol: reserve.symbol, enabled: params.enabled, txCount: 1 },
  })
}
