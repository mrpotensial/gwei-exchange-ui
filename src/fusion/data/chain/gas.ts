/**
 * Network fee estimate in MON. Monad bills the gas LIMIT, not the gas used, so the estimate is
 * `estimateGas x max fee per gas`. A value the app cannot estimate is `null` (the UI shows "-").
 */
import { formatEther } from "viem"

import type { AdapterContext } from "../contracts/context"
import type { Address, Decimal, Hex, Network } from "../types"

export interface GasEstimate {
  gas: bigint
  maxFeePerGas: bigint
  /** `gas x maxFeePerGas`, in wei. */
  feeWei: bigint
  /** The same in MON. */
  fee: Decimal
}

export interface EstimateRequest {
  from: Address
  to: Address
  data?: Hex
  value?: bigint
}

/** Max fee per gas in wei. EIP-1559 value first, then the legacy gas price. `null` when both fail. */
export async function feePerGas(ctx: AdapterContext, network: Network = ctx.getNetwork()): Promise<bigint | null> {
  const rpc = ctx.rpcFor(network)
  try {
    const fees = await rpc.estimateFeesPerGas()
    if (fees.maxFeePerGas) return fees.maxFeePerGas
  } catch {
    /* fall through to the legacy price */
  }
  try {
    return await rpc.getGasPrice()
  } catch {
    return null
  }
}

/** The fee of one transaction. Returns `null` when the node cannot estimate it (for example the transaction would revert). */
export async function estimateTxFee(ctx: AdapterContext, request: EstimateRequest, network: Network = ctx.getNetwork()): Promise<GasEstimate | null> {
  const rpc = ctx.rpcFor(network)
  try {
    const [gas, price] = await Promise.all([
      rpc.estimateGas({ account: request.from, to: request.to, data: request.data, value: request.value }),
      feePerGas(ctx, network),
    ])
    if (price === null) return null
    const feeWei = gas * price
    return { gas, maxFeePerGas: price, feeWei, fee: formatEther(feeWei) }
  } catch {
    return null
  }
}

/** The fee for `txCount` transactions of about the same size: `fee x txCount`. `null` when `fee` is `null`. */
export function feeForCount(fee: GasEstimate | null, txCount: number): Decimal | null {
  if (!fee) return null
  return formatEther(fee.feeWei * BigInt(Math.max(0, Math.floor(txCount))))
}
