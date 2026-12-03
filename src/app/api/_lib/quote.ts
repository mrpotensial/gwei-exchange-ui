/**
 * On-chain quote from the DexAggregator contract, with an honest failure reason.
 *
 * `getOnChainQuote` in `src/lib/aggregator-client.ts` returns `null` for every failure, so the route could not tell
 * "no route for this pair" from "the RPC is down". This helper keeps the two apart:
 *   no_route    the contract reverted: it has no route for the pair or the amount. The answer is final. Respond 422 fast.
 *   no_contract the call returned no data: there is no aggregator on this network (Monad testnet today).
 *   rpc         the RPC call failed or timed out. The route may try the backend.
 */
import { BaseError, ContractFunctionRevertedError, ContractFunctionZeroDataError, createPublicClient, http } from "viem"
import type { Address } from "viem"
import { getContractsForNetwork, getDexAggregatorAddress } from "@/config/contracts"
import { getWMONAddress } from "@/config/tokens"
import type { TokenInfo } from "@/config/tokens"
import type { NetworkKey } from "@/config/network"

const NATIVE_ADDRESS = "0x0000000000000000000000000000000000000000"

export type OnChainQuoteResult =
  | { ok: true; expectedAmountOut: bigint; bestRouter: Address }
  | { ok: false; reason: "no_route" | "no_contract" | "rpc"; detail: string }

function effectiveAddress(token: TokenInfo, network: NetworkKey): Address {
  if (token.isNative || token.address.toLowerCase() === NATIVE_ADDRESS) return getWMONAddress(network) as Address
  return token.address as Address
}

function classify(error: unknown): OnChainQuoteResult & { ok: false } {
  const detail =
    error instanceof BaseError
      ? error.shortMessage.slice(0, 200)
      : error instanceof Error
        ? error.message.split("\n")[0].slice(0, 200)
        : "Unknown error"
  if (error instanceof BaseError) {
    if (error.walk((e) => e instanceof ContractFunctionZeroDataError)) return { ok: false, reason: "no_contract", detail }
    if (error.walk((e) => e instanceof ContractFunctionRevertedError)) return { ok: false, reason: "no_route", detail }
  }
  return { ok: false, reason: "rpc", detail }
}

/** Expected output and best router for `amountIn`. Both reads run in parallel, each with a 5 s timeout. */
export async function readOnChainQuote(
  tokenIn: TokenInfo,
  tokenOut: TokenInfo,
  amountIn: bigint,
  rpcUrl: string,
  chain: Parameters<typeof createPublicClient>[0]["chain"],
  network: NetworkKey
): Promise<OnChainQuoteResult> {
  try {
    const client = createPublicClient({ chain, transport: http(rpcUrl, { timeout: 5000, retryCount: 0 }) })
    const contracts = getContractsForNetwork(network)
    const address = getDexAggregatorAddress(network)
    const inAddress = effectiveAddress(tokenIn, network)
    const outAddress = effectiveAddress(tokenOut, network)

    const [quote, route] = await Promise.all([
      client.readContract({
        address,
        abi: contracts.dexAggregator.abi,
        functionName: "getQuoteWithSlippage",
        args: [inAddress, outAddress, amountIn],
      }) as Promise<readonly [bigint, bigint]>,
      client.readContract({
        address,
        abi: contracts.dexAggregator.abi,
        functionName: "findBestRoute",
        args: [inAddress, outAddress, amountIn],
      }) as Promise<readonly [Address, bigint]>,
    ])

    const expectedAmountOut = quote[0]
    // A zero output is a pair the pools cannot fill. Treat it as no route.
    if (expectedAmountOut <= 0n) return { ok: false, reason: "no_route", detail: "Quote output is zero" }
    return { ok: true, expectedAmountOut, bestRouter: route[0] }
  } catch (error) {
    return classify(error)
  }
}
