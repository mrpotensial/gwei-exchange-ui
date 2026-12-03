/**
 * Faucet hooks. Contract: ../contracts/faucet.ts.
 *
 *   useFaucetAvailability()   whether the Faucet tab, the page and every "Get test tokens" button show, and on which network
 *   useFaucetTokens()         the token cards with balances, USD and the cooldown (`nextClaimAt`)
 *   useFaucetGas()            `data.hasGas === false` shows the `noGas` state
 *   useClaim(options)         `start({ symbol: "tUSDC2" })`. A confirmed live claim starts the device cooldown (`planClaim` records it).
 *
 * Check `useFaucetAvailability().enabled` before you show the tab, the page or a "Get test tokens" button. `false` means
 * `NEXT_PUBLIC_FAUCET_ENABLED=false` (or `NEXT_PUBLIC_FUSION_DATA` sets `faucet=off`): hide it all and let `/faucet` show not found.
 */
import { useQuery } from "@tanstack/react-query"

import { isNetworkFeatureEnabled } from "../../lib/constants"
import { keys } from "../keys"
import { isEnabled } from "../registry"
import { useActiveAddress, useNetwork, useService } from "../ServicesProvider"
import type { Network } from "../types"
import { usePlanRunner, type PlanRunnerOptions } from "./_plan"

export interface FaucetAvailability {
  /** `false` hides the Faucet tab, `/faucet` and every "Get test tokens" button. */
  enabled: boolean
  network: Network
  /**
   * `NETWORK_FEATURES[network].faucet`. The tab shows on both networks. Claims always run on Monad Mainnet (chain 143), because the
   * test tokens live there. `false` on Testnet: the page says so ("Test tokens live on Monad Mainnet"), the claim does not follow the chip.
   */
  availableOnNetwork: boolean
}

export function useFaucetAvailability(): FaucetAvailability {
  const network = useNetwork()
  return { enabled: isEnabled("faucet"), network, availableOnNetwork: isNetworkFeatureEnabled(network, "faucet") }
}

export function useFaucetTokens() {
  const svc = useService("faucet")
  const address = useActiveAddress()
  return useQuery({ queryKey: keys.faucet.tokens(address), queryFn: () => svc.listTokens(address!), enabled: !!address, staleTime: 10_000 })
}

/** `data.hasGas === false` shows the `noGas` state. */
export function useFaucetGas() {
  const svc = useService("faucet")
  const address = useActiveAddress()
  return useQuery({ queryKey: keys.faucet.gas(address), queryFn: () => svc.getGasState(address!), enabled: !!address, staleTime: 10_000 })
}

/** `start({ symbol: "tUSDC2" })`. */
export function useClaim(options?: PlanRunnerOptions) {
  const svc = useService("faucet")
  return usePlanRunner((params: { symbol: string }) => svc.planClaim(params), options)
}
