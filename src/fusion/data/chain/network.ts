/**
 * Network helpers for the write plans.
 *
 * Swap runs on the network the chip shows, and only Mainnet has the aggregator, so Testnet throws `unsupported_network`.
 * Lend and faucet always run on Mainnet (chain 143), also when the chip says Testnet.
 */
import { CHAIN_ID, NETWORK_KEY, isNetworkFeatureEnabled, type NetworkFeature } from "../../lib/constants"
import type { AdapterContext } from "../contracts/context"
import { ServiceError, type Address, type Network } from "../types"

/** Test tokens, the pool and the aggregator exist on this network only. */
export const CONTRACT_NETWORK: Network = "mainnet"

/** The `src/config/network.ts` key of a Fusion network ("monad-mainnet"). */
export function networkKeyOf(network: Network) {
  return NETWORK_KEY[network]
}

/**
 * A copy of `ctx` that points at `network`: `rpc`, `getNetwork` and `getChainId` change.
 * Pass it to `sendTransaction()` from `steps.ts` to send on a network other than the chip. Call it at run time, not at creation.
 */
export function scopeContext(ctx: AdapterContext, network: Network): AdapterContext {
  if (network === ctx.getNetwork()) return ctx
  const rpc = ctx.rpcFor(network)
  const chainId = CHAIN_ID[network]
  return {
    ...ctx,
    rpc,
    getNetwork: () => network,
    getChainId: () => chainId,
    explorerTxUrl: (hash: string) => ctx.explorerTxUrl(hash),
    explorerAddressUrl: (address: string) => ctx.explorerAddressUrl(address),
  }
}

/** Throws `unsupported_network` when `feature` does not work on `network` (`NETWORK_FEATURES`). */
export function requireNetworkFeature(network: Network, feature: NetworkFeature): void {
  if (!isNetworkFeatureEnabled(network, feature)) {
    throw new ServiceError("unsupported_network", `${feature} does not work on ${network}.`, { retryable: false })
  }
}

/** The active wallet address. Throws `unauthenticated` when nobody is logged in. */
export function requireActiveAddress(ctx: AdapterContext): Address {
  const address = ctx.getActiveAddress()
  if (!address) throw new ServiceError("unauthenticated", "Log in to continue.")
  return address
}
