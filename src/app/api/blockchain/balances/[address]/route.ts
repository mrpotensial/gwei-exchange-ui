import { NextRequest, NextResponse } from "next/server"
import { TOKEN_LIST } from "@/config/tokens"
import { Address, createPublicClient, erc20Abi, http } from "viem"
import { networks } from "@/config/network"
import { resolveNetwork } from "../../../_lib/network"
import { getCached, setCached } from "@/lib/cache"
import { CACHE_KEYS, CACHE_TTL } from "@/lib/cache-keys"
import { env } from "@/env.mjs"

// Note: Cannot use Edge Runtime because it requires Node.js APIs

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ address: string }> }
) {
  try {
    const { address: rawAddress } = await params
    const address = rawAddress as Address

    // Validate address format
    if (!/^0x[a-fA-F0-9]{40}$/.test(address)) {
      return NextResponse.json(
        { error: "Invalid address format" },
        { status: 400 }
      )
    }

    // Network: monad-mainnet, monad-testnet, mainnet, testnet, monad (testnet) or sepolia. Absent means the default.
    const network = resolveNetwork(req.nextUrl.searchParams.get("network"))
    if (!network) {
      return NextResponse.json(
        { error: "Unsupported network" },
        { status: 400 }
      )
    }

    // Check cache first (the key includes the network)
    const cacheKey = CACHE_KEYS.balances(address) + `:${network}`
    const cached = getCached(cacheKey)

    if (cached) {
      return NextResponse.json(cached, {
        headers: {
          "Content-Type": "application/json",
          "X-Cache-Status": "HIT",
          "Cache-Control": "public, s-maxage=30, stale-while-revalidate=60",
          "CDN-Cache-Control": "public, s-maxage=30",
        },
      })
    }

    // Get RPC URL for the network
    const isMonad = network === "monad-testnet" || network === "monad-mainnet"
    const rpcUrl = isMonad
      ? (network === "monad-mainnet"
          ? "https://rpc.monad.xyz"
          : `https://monad-testnet.g.alchemy.com/v2/${env.ALCHEMY_API_KEY}`)
      : `https://eth-sepolia.g.alchemy.com/v2/${env.ALCHEMY_API_KEY}`

    // Create public client with direct HTTP transport (server-side)
    const publicClient = createPublicClient({
      chain: networks[network].viemChain,
      transport: http(rpcUrl)
    })

    // Fetch native balance
    const nativeBalance = await publicClient.getBalance({
      address: address as Address
    })

    // Development mode: Only fetch important tokens to reduce RPC calls
    const isDevelopment = process.env.NODE_ENV === 'development'
    const importantTokenSymbols = ['WMON', 'USDC', 'USDT', 'YAKI', 'DAK']

    const tokensToFetch = isDevelopment
      ? TOKEN_LIST.filter(t => !t.isNative && importantTokenSymbols.includes(t.symbol))
      : TOKEN_LIST.filter(t => !t.isNative)

    console.log(`[Balances API] Fetching ${tokensToFetch.length} tokens (dev mode: ${isDevelopment})`)

    // Fetch token balances in parallel
    const tokenBalancePromises = tokensToFetch.map(async (token) => {
      try {
        const balance = await publicClient.readContract({
          address: token.address,
          abi: erc20Abi,
          functionName: 'balanceOf',
          args: [address as Address]
        }) as bigint

        return {
          tokenAddress: token.address,
          balance: `0x${balance.toString(16)}`,
          error: null
        }
      } catch (error) {
        console.error(`Failed to fetch balance for ${token.symbol}:`, error)
        return {
          tokenAddress: token.address,
          balance: "0x0",
          error: error instanceof Error ? error.message : "Unknown error"
        }
      }
    })

    const tokenBalances = await Promise.all(tokenBalancePromises)

    const responseData = {
      address,
      nativeBalance: `0x${nativeBalance.toString(16)}`,
      tokenBalances,
      timestamp: new Date().toISOString(),
    }

    // Cache the response
    setCached(cacheKey, responseData, CACHE_TTL.balances)

    return NextResponse.json(responseData, {
      headers: {
        "Content-Type": "application/json",
        "X-Cache-Status": "MISS",
        "Cache-Control": "public, s-maxage=30, stale-while-revalidate=60",
        "CDN-Cache-Control": "public, s-maxage=30",
      },
    })
  } catch (error) {
    console.error("Balance API error:", error)
    return NextResponse.json(
      { error: "Failed to fetch balances" },
      { status: 500 }
    )
  }
}
