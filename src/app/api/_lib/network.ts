/**
 * Network names for the API routes.
 *
 * The routes accept every name the app has used:
 *   "monad-mainnet" and "mainnet"  -> monad-mainnet (chain 143)
 *   "monad-testnet" and "testnet"  -> monad-testnet (chain 10143)
 *   "monad"                        -> monad-testnet (the v1 name, kept for old callers)
 *   "sepolia"                      -> sepolia (legacy)
 */
import type { NetworkKey } from "@/config/network"

const ALIASES: Record<string, NetworkKey> = {
  "monad-mainnet": "monad-mainnet",
  mainnet: "monad-mainnet",
  "monad-testnet": "monad-testnet",
  testnet: "monad-testnet",
  monad: "monad-testnet",
  sepolia: "sepolia",
}

/** Returns the network key, or `null` when the value is not a known name. */
export function parseNetwork(value: string | null | undefined): NetworkKey | null {
  if (!value) return null
  return ALIASES[value.trim().toLowerCase()] ?? null
}

/**
 * The network to use when the request does not name one: `NEXT_PUBLIC_NETWORK`, else Monad mainnet.
 * Every real data source (tokens, aggregator, lending) lives on Monad mainnet.
 */
export function defaultNetwork(): NetworkKey {
  return parseNetwork(process.env.NEXT_PUBLIC_NETWORK) ?? "monad-mainnet"
}

/**
 * Read a `network` value from a request.
 * Absent or empty -> the default network. A value that is not a known name -> `null` (the route answers 400).
 */
export function resolveNetwork(value: string | null | undefined): NetworkKey | null {
  if (value === null || value === undefined || value.trim() === "") return defaultNetwork()
  return parseNetwork(value)
}
