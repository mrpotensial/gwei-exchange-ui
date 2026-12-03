import { NextRequest, NextResponse } from "next/server"
import { Address, createPublicClient, erc20Abi, formatUnits, http } from "viem"
import { networks } from "@/config/network"
import { fetchTokensFromBackend } from "@/lib/token-registry"
import { env } from "@/env.mjs"
import { resolveNetwork } from "../_lib/network"
import { getUsdPrices } from "../_lib/prices"

// Force dynamic rendering for this API route
export const dynamic = 'force-dynamic'

/**
 * GET /api/balances
 *
 * Fetch token balances for a wallet address
 *
 * Query params:
 * - address: Wallet address (required)
 * - tokenAddresses: Comma-separated token addresses (optional, defaults to all tokens)
 * - network: monad-mainnet | monad-testnet | mainnet | testnet | monad (testnet) | sepolia. Default: NEXT_PUBLIC_NETWORK,
 *   else monad-mainnet. An unknown value returns 400.
 *
 * USD: each row is `balance x price`. Prices come from the backend market list (`/api/tokens/prices` does not exist
 * on the backend). `priceUsd` is `null` and `usdValue` is 0 when no truthful price exists.
 *
 * - fresh: `1` skips the in-process cache (read after a write, so a new balance is not hidden behind a 10 s old copy).
 *
 * Failures: a failed native read or a failed batch read answers 502 RPC_ERROR and is never cached or shown as 0.
 * A token whose own call fails is left out of `balances` and listed in `failedTokens`.
 *
 * Example:
 * /api/balances?address=0x123...&tokenAddresses=0xabc...,0xdef...
 *
 * Response:
 * {
 *   address: "0x123...",
 *   balances: [
 *     {
 *       tokenAddress: "0xabc...",
 *       symbol: "WMON",
 *       name: "Wrapped MON",
 *       decimals: 18,
 *       balance: "1250000000000000000", // raw balance
 *       formatted: "1.25", // human-readable
 *       usdValue: 1.25
 *     }
 *   ],
 *   totalUsdValue: 1.25,
 *   timestamp: "2025-01-05T..."
 * }
 */

export interface BalanceResponse {
  address: Address
  balances: TokenBalance[]
  totalUsdValue: number
  timestamp: string
  /** Tokens whose balance could not be read. They are not in `balances`; a missing row is unknown, not zero. */
  failedTokens?: Address[]
}

export interface TokenBalance {
  tokenAddress: Address
  symbol: string
  name: string
  decimals: number
  balance: string // raw balance (bigint as string)
  formatted: string // human-readable with decimals
  usdValue: number
  /** USD price of one token, or `null` when no truthful price exists. */
  priceUsd: number | null
  isNative: boolean
}

/** Raw integer to a decimal string with at most 6 decimals (cut, not rounded). Exact for any size: no Number() on the raw value. */
function formatRaw(raw: bigint, decimals: number): string {
  const full = formatUnits(raw, decimals)
  const [whole, frac = ""] = full.split(".")
  return `${whole}.${frac.padEnd(6, "0").slice(0, 6)}`
}

// Simple in-memory cache
const cache = new Map<string, { data: BalanceResponse; timestamp: number }>()
const CACHE_TTL = 10000 // 10 seconds
// The answer belongs to one wallet and changes with every transaction: no shared or CDN copy.
const PRIVATE_NO_STORE = "private, no-store"

function rpcError(detail: string) {
  return NextResponse.json({ error: "The RPC did not answer", details: detail, code: "RPC_ERROR" }, { status: 502, headers: { "Cache-Control": "no-store" } })
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = req.nextUrl
    const walletAddress = searchParams.get("address")
    const tokenAddressesParam = searchParams.get("tokenAddresses")

    // Validate wallet address
    if (!walletAddress || !/^0x[a-fA-F0-9]{40}$/.test(walletAddress)) {
      return NextResponse.json(
        { error: "Invalid or missing wallet address" },
        { status: 400 }
      )
    }

    // Network from the query. Absent means the default. A name the app does not know is an error.
    const network = resolveNetwork(searchParams.get("network"))
    if (!network) {
      return NextResponse.json(
        { error: "Unsupported network" },
        { status: 400 }
      )
    }

    // Parse token addresses filter
    const requestedTokenAddresses = tokenAddressesParam
      ? tokenAddressesParam.split(",").map(addr => addr.toLowerCase() as Address)
      : null

    // Check cache (include network in cache key)
    const cacheKey = `${walletAddress}-${network}-${tokenAddressesParam || "all"}`
    const fresh = searchParams.get("fresh") === "1"
    const cached = fresh ? undefined : cache.get(cacheKey)
    if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
      return NextResponse.json(cached.data, {
        headers: { "X-Cache-Status": "HIT", "Cache-Control": PRIVATE_NO_STORE },
      })
    }

    // Create public client - Server-side direct RPC (not proxy like client-side)
    // Note: createProxyTransport doesn't work in server-side API routes
    const isMonad = network === "monad-testnet" || network === "monad-mainnet"
    const rpcUrl = isMonad
      ? (network === "monad-mainnet"
          ? "https://rpc.monad.xyz"
          : `https://monad-testnet.g.alchemy.com/v2/${env.ALCHEMY_API_KEY}`)
      : `https://eth-sepolia.g.alchemy.com/v2/${env.ALCHEMY_API_KEY}`

    console.log(`[Balances API] Using network: ${network}, RPC: ${rpcUrl.replace(env.ALCHEMY_API_KEY || '', '***')}`)

    const publicClient = createPublicClient({
      chain: networks[network].viemChain,
      transport: http(rpcUrl)
    })

    // Get network-specific token list from backend
    const networkTokenList = await fetchTokensFromBackend(network)

    // Filter tokens to fetch
    // If specific tokens requested, use those; otherwise fetch ALL tokens from TOKEN_LIST
    // This ensures any token the user swapped will show up in portfolio
    const tokensToFetch = requestedTokenAddresses
      ? networkTokenList.filter(t =>
          requestedTokenAddresses.includes(t.address.toLowerCase() as Address)
        )
      : networkTokenList // Fetch ALL tokens, not just priority ones

    const balances: TokenBalance[] = []
    let totalUsdValue = 0

    // USD prices from the backend market list. A failure leaves every price empty (value 0), never a guess.
    let tokenPrices: Record<string, number | null> = {}
    try {
      tokenPrices = await getUsdPrices(tokensToFetch.map(t => t.address))
    } catch (error) {
      console.warn('[Balances API] Failed to fetch prices from backend:', error instanceof Error ? error.message : error)
    }
    const priceOf = (token: { address: string; symbol: string }): number | null => {
      const price = tokenPrices[token.address.toLowerCase()]
      return typeof price === "number" ? price : null
    }

    // Separate native and ERC20 tokens
    const nativeToken = tokensToFetch.find(t => t.isNative)
    const erc20Tokens = tokensToFetch.filter(t => !t.isNative)

    // ✅ OPTIMIZED: Fetch native balance separately (can't be batched)
    let nativeBalance: bigint = 0n
    if (nativeToken) {
      try {
        nativeBalance = await publicClient.getBalance({
          address: walletAddress as Address
        })
      } catch (error) {
        // A zero here would hide the wallet's MON. Fail the request instead.
        console.error('[Balances API] Failed to fetch native balance:', error)
        return rpcError("native balance")
      }
    }

    // ✅ OPTIMIZED: Batch all ERC20 balances in ONE multicall (N calls → 1 call)
    let erc20Results: { status: 'success' | 'failure'; result?: bigint; error?: Error }[] = []

    if (erc20Tokens.length > 0) {
      console.log(`[Balances API] Multicall batching ${erc20Tokens.length} token balance queries`)

      const contracts = erc20Tokens.map(token => ({
        address: token.address as Address,
        abi: erc20Abi,
        functionName: 'balanceOf' as const,
        args: [walletAddress as Address],
      }))

      try {
        erc20Results = await publicClient.multicall({
          contracts,
          allowFailure: true // Continue even if some calls fail
        }) as { status: 'success' | 'failure'; result?: bigint; error?: Error }[]
      } catch (error) {
        console.error('[Balances API] Multicall failed:', error)
        return rpcError("batched token read")
      }
      // Every call failing means the read did not work, not that the wallet is empty.
      if (erc20Results.every((r) => r?.status !== 'success')) return rpcError("token reads")
    }

    // Process native token balance
    if (nativeToken) {
      const formatted = formatRaw(nativeBalance, nativeToken.decimals)
      const usdPrice = priceOf(nativeToken)
      const usdValue = usdPrice === null ? 0 : parseFloat(formatted) * usdPrice
      totalUsdValue += usdValue

      balances.push({
        tokenAddress: nativeToken.address,
        symbol: nativeToken.symbol,
        name: nativeToken.name,
        decimals: nativeToken.decimals,
        balance: nativeBalance.toString(),
        formatted,
        usdValue,
        priceUsd: usdPrice,
        isNative: true,
      })
    }

    // Process ERC20 token balances from multicall results
    const failedTokens: Address[] = []
    for (let i = 0; i < erc20Tokens.length; i++) {
      const token = erc20Tokens[i]
      const result = erc20Results[i]

      if (result?.status !== 'success' || result.result === undefined) {
        failedTokens.push(token.address as Address)
        continue
      }
      const rawBalance: bigint = result.result

      const formatted = formatRaw(rawBalance, token.decimals)
      const usdPrice = priceOf(token)
      const usdValue = usdPrice === null ? 0 : parseFloat(formatted) * usdPrice
      totalUsdValue += usdValue

      balances.push({
        tokenAddress: token.address,
        symbol: token.symbol,
        name: token.name,
        decimals: token.decimals,
        balance: rawBalance.toString(),
        formatted,
        usdValue,
        priceUsd: usdPrice,
        isNative: false,
      })
    }

    console.log(`[Balances API] Fetched ${balances.length} token balances (1 native + ${erc20Tokens.length} ERC20 via multicall)`)

    const response: BalanceResponse = {
      address: walletAddress as Address,
      balances,
      totalUsdValue,
      timestamp: new Date().toISOString(),
      ...(failedTokens.length > 0 && { failedTokens }),
    }

    // Cache response
    cache.set(cacheKey, { data: response, timestamp: Date.now() })

    return NextResponse.json(response, {
      headers: { "X-Cache-Status": fresh ? "BYPASS" : "MISS", "Cache-Control": PRIVATE_NO_STORE },
    })
  } catch (error) {
    console.error("[Balances API] Error:", error)
    return NextResponse.json(
      { error: "Failed to fetch balances" },
      { status: 500 }
    )
  }
}
