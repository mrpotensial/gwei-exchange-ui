/**
 * Token metadata for labels and amounts: symbol and decimals.
 * Order: native MON, the static lists in `src/config` (tokens, faucet, lending), then the contract itself (cached).
 */
import { FAUCET_TOKENS, LENDING_RESERVES, NATIVE_ADDRESS, WMON_ADDRESSES } from "../../lib/constants"
import type { AdapterContext } from "../contracts/context"
import { ServiceError, sameAddress, type Address, type Network } from "../types"
import { erc20Abi } from "./abis"
import { CONTRACT_NETWORK } from "./network"

export interface TokenMeta {
  address: Address
  symbol: string
  decimals: number
  isNative: boolean
}

const cache = new Map<string, TokenMeta>()

export function isNativeAddress(address: string): boolean {
  return sameAddress(address, NATIVE_ADDRESS)
}

/** The WMON address of a Fusion network. Only Mainnet has one that works. */
export function wmonAddressFor(network: Network): Address {
  return WMON_ADDRESSES[network === "mainnet" ? "monad-mainnet" : "monad-testnet"]
}

export function isWmon(address: string, network: Network = CONTRACT_NETWORK): boolean {
  return sameAddress(address, wmonAddressFor(network))
}

function staticMeta(address: Address, network: Network): TokenMeta | null {
  if (isNativeAddress(address)) return { address, symbol: "MON", decimals: 18, isNative: true }
  if (isWmon(address, network)) return { address, symbol: "WMON", decimals: 18, isNative: false }
  if (network === CONTRACT_NETWORK) {
    const faucet = FAUCET_TOKENS.find((t) => sameAddress(t.address, address))
    if (faucet) return { address, symbol: faucet.symbol, decimals: faucet.decimals, isNative: false }
    const reserve = LENDING_RESERVES.find((r) => sameAddress(r.address, address))
    if (reserve) return { address, symbol: reserve.symbol, decimals: reserve.decimals, isNative: false }
  }
  return null
}

/** Symbol and decimals of a token. Reads the contract once for a token that no static list knows. */
export async function readTokenMeta(ctx: AdapterContext, network: Network, address: Address): Promise<TokenMeta> {
  const known = staticMeta(address, network)
  if (known) return known
  const key = `${network}:${address.toLowerCase()}`
  const hit = cache.get(key)
  if (hit) return hit
  const rpc = ctx.rpcFor(network)
  try {
    const [decimals, symbol] = await Promise.all([
      rpc.readContract({ address, abi: erc20Abi, functionName: "decimals" }),
      rpc.readContract({ address, abi: erc20Abi, functionName: "symbol" }).catch(() => `${address.slice(0, 6)}…${address.slice(-4)}`),
    ])
    const meta: TokenMeta = { address, symbol: String(symbol), decimals: Number(decimals), isNative: false }
    cache.set(key, meta)
    return meta
  } catch (cause) {
    throw new ServiceError("unavailable", "Could not read the token.", { cause })
  }
}
