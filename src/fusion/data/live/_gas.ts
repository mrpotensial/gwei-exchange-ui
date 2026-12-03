/**
 * Gas estimate for the fee rows of the presets dialog and the "Network fee" placeholders.
 * Used by the live `system` and `settings` adapters and by the faucet gas check.
 *
 * Source: `eth_gasPrice` through `/api/rpc` (`ctx.rpc.getGasPrice()`). Monad charges the gas LIMIT times the price, not the gas used.
 * The fee shown is an estimate for a typical trade: `REFERENCE_TX_GAS` times the gas price. The max fee is twice that, the usual
 * `maxFeePerGas` headroom over the base fee. A real transaction uses its own `eth_estimateGas` result. The swap and lend adapters
 * show their own fee when they have one. This file never invents a price: when the RPC does not answer it returns `null`.
 */
import { formatEther, formatGwei } from "viem"

import type { AdapterContext, GasEstimate } from "../contracts"
import { gasEstimateSchema } from "../contracts"
import { parseResponse, type Network } from "../types"

/** Gas limit that a typical single-hop swap needs. An estimate, not a measurement: check it against a real swap receipt. */
export const REFERENCE_TX_GAS = BigInt(150_000)
const TWO = BigInt(2)
const CACHE_MS = 15_000
const TIMEOUT_MS = 4_000

interface CacheEntry {
  at: number
  value: Promise<GasEstimate | null>
}
const cache = new Map<string, CacheEntry>()

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("timeout")), ms)
    promise.then(
      (v) => {
        clearTimeout(timer)
        resolve(v)
      },
      (e: unknown) => {
        clearTimeout(timer)
        reject(e)
      },
    )
  })
}

async function load(ctx: AdapterContext, network: Network): Promise<GasEstimate | null> {
  try {
    const gasPrice = await withTimeout(ctx.rpcFor(network).getGasPrice(), TIMEOUT_MS)
    if (gasPrice <= BigInt(0)) return null
    const fee = gasPrice * REFERENCE_TX_GAS
    return parseResponse(
      gasEstimateSchema,
      {
        gasPrice: formatGwei(gasPrice),
        recommendedFee: { amount: formatEther(fee), symbol: "MON", usd: null },
        maxFee: { amount: formatEther(fee * TWO), symbol: "MON", usd: null },
      },
      "eth_gasPrice",
    )
  } catch {
    return null
  }
}

/**
 * The estimate, or `null` when the RPC does not answer. Calls inside 15 s share one request.
 * `network` defaults to the network of the device. The faucet passes "mainnet": its tokens live on chain 143.
 */
export function readGasEstimate(ctx: AdapterContext, network: Network = ctx.getNetwork()): Promise<GasEstimate | null> {
  const key = network
  const now = Date.now()
  const hit = cache.get(key)
  if (hit && now - hit.at < CACHE_MS) return hit.value
  const value = load(ctx, network).then((result) => {
    // Do not keep a failure for 15 s: the next call tries again.
    if (result === null && cache.get(key)?.value === value) cache.delete(key)
    return result
  })
  cache.set(key, { at: now, value })
  return value
}
