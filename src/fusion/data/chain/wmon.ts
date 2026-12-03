/**
 * Wrap and unwrap MON: `WMON.deposit{value}` and `WMON.withdraw(wad)`. 1 to 1, no quote, one transaction each.
 */
import { encodeFunctionData } from "viem"

import type { AdapterContext } from "../contracts/context"
import type { TxPlanStep, TxRequest } from "../steps"
import type { Decimal, Network } from "../types"
import { wmonAbi } from "./abis"
import { chainStep } from "./tx"
import { wmonAddressFor } from "./tokens"

export function wrapRequest(network: Network, amount: bigint): TxRequest {
  return { to: wmonAddressFor(network), data: encodeFunctionData({ abi: wmonAbi, functionName: "deposit" }), value: amount }
}

export function unwrapRequest(network: Network, amount: bigint): TxRequest {
  return { to: wmonAddressFor(network), data: encodeFunctionData({ abi: wmonAbi, functionName: "withdraw", args: [amount] }) }
}

/** The `wrap` step. `amountText` is the amount for the label ("1,000"). `amount` can be a function: the amount may come from an earlier step. */
export function wrapStep(ctx: AdapterContext, input: { network: Network; amount: bigint | (() => bigint); amountText: Decimal }): TxPlanStep {
  return chainStep(ctx, {
    id: "wrap",
    kind: "wrap",
    label: `Wrapping ${input.amountText} MON`,
    doneLabel: `Wrapped ${input.amountText} MON`,
    failedLabel: "Wrap failed",
    network: input.network,
    request: () => wrapRequest(input.network, typeof input.amount === "function" ? input.amount() : input.amount),
  })
}

/**
 * The `unwrap` step. `amount` is a function when the amount comes from the swap step.
 * `amountText` is the WMON amount for the label. For a swap to MON it is the quoted amount, because the real amount is known only after the swap.
 */
export function unwrapStep(ctx: AdapterContext, input: { network: Network; amount: bigint | (() => bigint); amountText: Decimal }): TxPlanStep {
  return chainStep(ctx, {
    id: "unwrap",
    kind: "unwrap",
    label: `Unwrapping ${input.amountText} WMON`,
    doneLabel: `Unwrapped ${input.amountText} WMON`,
    failedLabel: "Unwrap failed",
    network: input.network,
    request: () => unwrapRequest(input.network, typeof input.amount === "function" ? input.amount() : input.amount),
  })
}
