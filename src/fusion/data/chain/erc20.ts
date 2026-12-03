/**
 * ERC-20 reads, the approve step and the transfer request.
 *
 * `APPROVAL_MODE` (`lib/constants.ts`) decides the approval amount:
 * - "exact": approve the amount of this trade. Every trade needs a new approval.
 * - "standing": approve `MAX_UINT256` once. Later trades skip the step.
 * Both modes skip the step when the allowance already covers the amount.
 */
import { encodeFunctionData } from "viem"

import { APPROVAL_MODE, MAX_UINT256 } from "../../lib/constants"
import type { AdapterContext } from "../contracts/context"
import type { TxPlanStep, TxRequest } from "../steps"
import { ServiceError, type Address, type Network } from "../types"
import { erc20Abi } from "./abis"
import { isNativeAddress, type TokenMeta } from "./tokens"
import { chainStep } from "./tx"

export type ApprovalMode = "exact" | "standing"

export async function readAllowance(ctx: AdapterContext, network: Network, token: Address, owner: Address, spender: Address): Promise<bigint> {
  return ctx.rpcFor(network).readContract({ address: token, abi: erc20Abi, functionName: "allowance", args: [owner, spender] })
}

/** Balance of a token, or the native balance for the zero address. */
export async function readBalance(ctx: AdapterContext, network: Network, token: Address, owner: Address): Promise<bigint> {
  const rpc = ctx.rpcFor(network)
  if (isNativeAddress(token)) return rpc.getBalance({ address: owner })
  return rpc.readContract({ address: token, abi: erc20Abi, functionName: "balanceOf", args: [owner] })
}

/** Throws `insufficient_balance` when `owner` holds less than `needed`. */
export async function assertBalance(ctx: AdapterContext, network: Network, token: Address, owner: Address, needed: bigint): Promise<bigint> {
  const balance = await readBalance(ctx, network, token, owner)
  if (balance < needed) throw new ServiceError("insufficient_balance", "The wallet holds less than this amount.", { retryable: false })
  return balance
}

/** The amount to approve: `needed` in "exact" mode, `MAX_UINT256` in "standing" mode. */
export function approvalAmount(needed: bigint, mode: ApprovalMode = APPROVAL_MODE): bigint {
  return mode === "standing" ? MAX_UINT256 : needed
}

export function approveRequest(token: Address, spender: Address, amount: bigint): TxRequest {
  return { to: token, data: encodeFunctionData({ abi: erc20Abi, functionName: "approve", args: [spender, amount] }) }
}

export function transferRequest(token: Address, to: Address, amount: bigint): TxRequest {
  return { to: token, data: encodeFunctionData({ abi: erc20Abi, functionName: "transfer", args: [to, amount] }) }
}

export interface ApproveInput {
  network: Network
  token: TokenMeta
  spender: Address
  /** The amount the next transaction needs. */
  needed: bigint
  /** Amount to approve. Default: `approvalAmount(needed)`. A repay of "Max" passes the debt plus a buffer. */
  amount?: bigint
  mode?: ApprovalMode
}

/** `true` when the active wallet must approve before the next transaction. A failed read counts as "yes". */
export async function needsApproval(ctx: AdapterContext, input: ApproveInput, owner: Address): Promise<boolean> {
  if (input.token.isNative) return false
  try {
    const allowance = await readAllowance(ctx, input.network, input.token.address, owner, input.spender)
    return allowance < input.needed
  } catch {
    return true
  }
}

/** The `approve` step. It re-reads the allowance when it runs and skips itself when the allowance is enough (a retry needs no new approval). */
export function approveStep(ctx: AdapterContext, input: ApproveInput): TxPlanStep {
  const symbol = input.token.symbol
  // The wallet this plan was built for. The skip check and the signature both use it, never "whoever is active later".
  const signer = ctx.getActiveAddress()
  return chainStep(ctx, {
    id: "approve",
    from: signer ?? undefined,
    kind: "approve",
    label: `Approving ${symbol}`,
    doneLabel: `Approved ${symbol}`,
    failedLabel: "Approval failed",
    network: input.network,
    async skipIf() {
      if (!signer) return false
      return !(await needsApproval(ctx, input, signer))
    },
    request: () => approveRequest(input.token.address, input.spender, input.amount ?? approvalAmount(input.needed, input.mode)),
  })
}
