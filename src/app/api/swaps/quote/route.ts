// app/api/swaps/quote/route.ts - Secure proxy with on-chain fallback
//
// Response fields added for Fusion:
//   priceImpactSource  "quote" when the number comes from a quote engine, "unknown" when nobody measured it.
//                      On-chain quotes give no impact, so they return priceImpactBPS 0 and source "unknown".
//                      The old code reported the slippage tolerance as impact. It no longer does.
//   minAmountOut       expectedAmountOut x (10000 - slippageBPS) / 10000, from the slippage in the request.
//   pricing.price      output per input in token units (decimals applied).
// Errors: 400 bad body or unknown network, 422 NO_LIQUIDITY (no route, answered in about 1 s),
//         422 UNSUPPORTED_NETWORK (no aggregator on the network), 502 BACKEND_ERROR, 504 timeout.
import { NextRequest, NextResponse } from "next/server"
import { getCached, setCached } from "@/lib/cache"
import { CACHE_KEYS } from "@/lib/cache-keys"
import { formatUnits } from "viem"
import { getTokenBySymbol, getTokenByAddress, TokenInfo } from "@/config/tokens"
import { networks, NetworkKey } from "@/config/network"
import { readOnChainQuote } from "../../_lib/quote"
import { resolveNetwork } from "../../_lib/network"

// A quote fixes a slippage floor for a real swap, so it may be reused only for a moment. The expiry is hard:
// a hit does not extend it (see setCached fixedExpiry).
const QUOTE_TTL_MS = 2_000

// Disable static caching for this route
export const dynamic = 'force-dynamic'
export const revalidate = 0

// Backend API configuration (SERVER-ONLY - not exposed to client)
const BACKEND_API_URL = process.env.BACKEND_API_URL || 'https://api.gwei.exchange'
const BACKEND_API_KEY = process.env.BACKEND_API_KEY // Optional: if backend requires API key

// RPC configuration for on-chain quotes
const ALCHEMY_API_KEY = process.env.ALCHEMY_API_KEY

// Public RPC for a retry when the primary RPC fails (the Alchemy key can be missing or wrong in development)
function getPublicRpcUrl(network: string): string | null {
  if (network === "monad-testnet") return 'https://testnet-rpc.monad.xyz'
  if (network === "sepolia") return 'https://rpc.sepolia.org'
  return null
}

// Helper to get RPC URL for a network
function getRpcUrl(network: string): string {
  if (network === "monad-mainnet") {
    return "https://rpc.monad.xyz"
  }
  if (network === "monad-testnet") {
    return ALCHEMY_API_KEY
      ? `https://monad-testnet.g.alchemy.com/v2/${ALCHEMY_API_KEY}`
      : 'https://testnet-rpc.monad.xyz'
  }
  // Sepolia
  return ALCHEMY_API_KEY
    ? `https://eth-sepolia.g.alchemy.com/v2/${ALCHEMY_API_KEY}`
    : 'https://rpc.sepolia.org'
}

/**
 * Resolve token info from address or symbol
 * Priority: address lookup > symbol lookup > create minimal TokenInfo for discovered tokens
 * This ensures correct token resolution even for tokens not in static config
 */
// Tokens built from the client's own symbol (not in any registry). Their symbol is not unique, so no symbol-keyed
// source (the backend fallback) may price them.
const clientDescribed = new WeakSet<object>()

function resolveToken(
  addressOrSymbol: string,
  symbolFallback: string | undefined,
  network: NetworkKey,
  decimals?: number
): TokenInfo | undefined {
  // First try to resolve by address (preferred - unique identifier)
  if (addressOrSymbol && addressOrSymbol.startsWith('0x') && addressOrSymbol.length === 42) {
    const tokenByAddress = getTokenByAddress(addressOrSymbol, network)
    if (tokenByAddress) return tokenByAddress

    // For discovered tokens not in static config, create minimal TokenInfo
    // This allows on-chain quotes to work with any token address
    if (symbolFallback) {
      const minimal: TokenInfo = {
        address: addressOrSymbol as `0x${string}`,
        symbol: symbolFallback,
        name: symbolFallback,
        decimals: decimals || 18, // Default to 18 decimals
      }
      clientDescribed.add(minimal)
      return minimal
    }
  }

  // Fallback to symbol lookup (for backward compatibility)
  const symbolToUse = symbolFallback || addressOrSymbol
  const tokenBySymbol = getTokenBySymbol(symbolToUse, network)
  if (tokenBySymbol) return tokenBySymbol

  console.warn(`[Swaps API] Failed to resolve token: ${addressOrSymbol} / ${symbolFallback}`)
  return undefined
}

export async function POST(req: NextRequest) {
  try {
    // Parse request body
    const body = await req.json()
    const {
      tokenIn,          // Can be address (preferred) or symbol (legacy)
      tokenOut,         // Can be address (preferred) or symbol (legacy)
      tokenInSymbol,    // Optional: symbol fallback for address lookup
      tokenOutSymbol,   // Optional: symbol fallback for address lookup
      tokenInDecimals,  // Optional: decimals for discovered tokens
      tokenOutDecimals, // Optional: decimals for discovered tokens
      amountIn,
      slippageBPS,
      maxPriceImpactBPS,
      routingStrategy,
      network: networkParam
    } = body

    // Validate required fields
    if (!tokenIn || !tokenOut || !amountIn) {
      return NextResponse.json(
        { error: 'Missing required fields: tokenIn, tokenOut, amountIn' },
        { status: 400 }
      )
    }

    // Network: monad-mainnet, monad-testnet, mainnet, testnet, monad (testnet) or sepolia. Absent means the default.
    const network: NetworkKey | null = resolveNetwork(typeof networkParam === 'string' ? networkParam : null)
    if (!network) {
      return NextResponse.json({ error: 'Unsupported network', code: 'INVALID_INPUT' }, { status: 400 })
    }

    // amountIn is a raw integer string. Reject anything else before BigInt() throws.
    if (typeof amountIn !== 'string' && typeof amountIn !== 'number') {
      return NextResponse.json({ error: 'amountIn must be a raw integer string', code: 'INVALID_INPUT' }, { status: 400 })
    }
    const amountInText = String(amountIn)
    if (!/^[0-9]+$/.test(amountInText) || BigInt(amountInText) <= 0n) {
      return NextResponse.json({ error: 'amountIn must be a positive raw integer', code: 'INVALID_INPUT' }, { status: 400 })
    }
    const requestedSlippage = Number.isFinite(Number(slippageBPS)) && Number(slippageBPS) >= 0 && Number(slippageBPS) < 10000
      ? Math.round(Number(slippageBPS))
      : 50

    // Create cache key based on request params (cache quotes for 5 seconds)
    // Use lowercase addresses for consistent cache keys
    const cacheKey = CACHE_KEYS.swapQuote(
      tokenIn.toLowerCase(),
      tokenOut.toLowerCase(),
      amountInText,
      requestedSlippage
    ) + `-${network}`
    const cached = getCached(cacheKey)

    if (cached && (cached as { __failure?: unknown }).__failure) {
      return NextResponse.json((cached as { __failure: unknown }).__failure, {
        status: 422,
        headers: { 'X-Cache-Status': 'HIT', 'Cache-Control': 'no-store' },
      })
    }

    if (cached) {
      return NextResponse.json(cached, {
        headers: {
          'X-Cache-Status': 'HIT',
          'Cache-Control': 'public, s-maxage=5, stale-while-revalidate=10',
        },
      })
    }

    // PRIORITY 1: Try on-chain quote first (direct from DexAggregator contract)
    // Resolve tokens by address first, then fall back to symbol
    // Pass decimals for discovered tokens not in static config
    const tokenInInfo = resolveToken(tokenIn, tokenInSymbol, network, tokenInDecimals)
    const tokenOutInfo = resolveToken(tokenOut, tokenOutSymbol, network, tokenOutDecimals)

    if (tokenInInfo && tokenOutInfo) {
      // Select RPC URL based on network. Retry once on the public RPC when the primary RPC fails.
      const rpcUrl = getRpcUrl(network)
      const readQuote = (url: string) =>
        readOnChainQuote(tokenInInfo, tokenOutInfo, BigInt(amountInText), url, networks[network].viemChain, network)

      let onChain = await readQuote(rpcUrl)
      const publicRpc = getPublicRpcUrl(network)
      if (!onChain.ok && onChain.reason === 'rpc' && publicRpc && publicRpc !== rpcUrl) {
        onChain = await readQuote(publicRpc)
      }

      if (onChain.ok) {
        // On-chain quote success. The minimum output uses the slippage of the request.
        const expectedOut = onChain.expectedAmountOut
        const minOut = (expectedOut * BigInt(10000 - requestedSlippage)) / 10000n
        const inUnits = Number(formatUnits(BigInt(amountInText), tokenInInfo.decimals))
        const outUnits = Number(formatUnits(expectedOut, tokenOutInfo.decimals))
        const price = inUnits > 0 ? outUnits / inUnits : 0

        const transformedData = {
          expectedAmountOut: expectedOut.toString(),
          minAmountOut: minOut.toString(),
          // The aggregator contract returns no price impact. 0 here means "not measured", not "no impact".
          priceImpactBPS: 0,
          priceImpactSource: 'unknown' as const,
          slippageBPS: requestedSlippage,
          quotedAt: Date.now(), // server time of the quote; a cache hit keeps it
          warnings: [],
          estimatedGas: '200000', // Conservative estimate for DEX swap
          route: {
            router: onChain.bestRouter,
            path: [tokenInInfo.symbol, tokenOutInfo.symbol], // Use symbols for display
            dexName: 'DexAggregator (On-Chain)',
          },
          pricing: {
            price,
            inversePrice: price > 0 ? 1 / price : 0,
            midPrice: price,
          },
        }

        // Cache the response. The expiry is fixed from the first write, so steady traffic cannot keep an old quote alive.
        setCached(cacheKey, transformedData, QUOTE_TTL_MS, { fixedExpiry: true })

        return NextResponse.json(transformedData, {
          headers: {
            'X-Cache-Status': 'MISS',
            'X-Data-Source': 'ON-CHAIN',
            'Cache-Control': 'public, s-maxage=5, stale-while-revalidate=10',
          },
        })
      }

      // No route and no aggregator are final answers. Do not wait for the slow backend.
      if (onChain.reason === 'no_route' || onChain.reason === 'no_contract') {
        const noContract = onChain.reason === 'no_contract'
        const failure = {
          error: noContract ? 'Swaps are not available on this network' : 'No route for this pair',
          details: onChain.detail,
          code: noContract ? 'UNSUPPORTED_NETWORK' : 'NO_LIQUIDITY',
        }
        // Remember the answer for a short time, so a polling client does not repeat the RPC calls.
        setCached(cacheKey, { __failure: failure }, QUOTE_TTL_MS, { fixedExpiry: true })
        return NextResponse.json(failure, {
          status: 422,
          headers: { 'X-Data-Source': 'ON-CHAIN', 'Cache-Control': 'no-store' },
        })
      }

      // The backend quotes Monad mainnet pools only. Its answer for another network would be wrong, so do not ask it.
      if (network !== 'monad-mainnet') {
        return NextResponse.json(
          { error: 'The RPC for this network did not answer', details: onChain.detail, code: 'RPC_ERROR' },
          { status: 502, headers: { 'X-Data-Source': 'ON-CHAIN' } }
        )
      }

      // The backend prices by symbol. A symbol is not unique, so only tokens known by ADDRESS may use it.
      // Otherwise a token called "USDC" would be quoted as the real USDC, and its minAmountOut would be wrong.
      if (clientDescribed.has(tokenInInfo) || clientDescribed.has(tokenOutInfo)) {
        return NextResponse.json(
          { error: 'The RPC did not answer and this token has no verified fallback quote', details: onChain.detail, code: 'RPC_ERROR' },
          { status: 502, headers: { 'X-Data-Source': 'ON-CHAIN' } }
        )
      }

      console.warn(`[Swaps API] On-chain quote failed (${onChain.detail}), trying the backend`)
    } else {
      if (!tokenInInfo) console.warn(`[Swaps API] Failed to resolve tokenIn: ${tokenIn}`)
      if (!tokenOutInfo) console.warn(`[Swaps API] Failed to resolve tokenOut: ${tokenOut}`)

      if (network !== 'monad-mainnet') {
        return NextResponse.json(
          { error: 'Swaps are not available on this network', code: 'UNSUPPORTED_NETWORK' },
          { status: 422 }
        )
      }
      // An unresolved token has no symbol the backend could trust.
      return NextResponse.json(
        { error: 'Token not recognised, no quote', code: 'UNKNOWN_TOKEN' },
        { status: 502 }
      )
    }

    // If we have resolved token info but on-chain failed, we can still try backend
    // Use resolved symbols for backend API (it might still use symbol lookup)
    const resolvedInSymbol = tokenInInfo?.symbol || tokenInSymbol || tokenIn
    const resolvedOutSymbol = tokenOutInfo?.symbol || tokenOutSymbol || tokenOut

    // FALLBACK: Use backend API if on-chain fails
    const requestBody = {
      tokenIn: resolvedInSymbol,   // Backend expects symbols
      tokenOut: resolvedOutSymbol, // Backend expects symbols
      amountIn: amountInText,
      slippageBPS: requestedSlippage,
      maxPriceImpactBPS: maxPriceImpactBPS || 500,
      routingStrategy: routingStrategy || 'BEST_PRICE',
      network, // Pass network to backend
    }

    // Call backend API
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
    }

    // Add API key if configured
    if (BACKEND_API_KEY) {
      headers['X-API-Key'] = BACKEND_API_KEY
    }

    const response = await fetch(`${BACKEND_API_URL}/api/swaps/quote`, {
      method: 'POST',
      headers,
      body: JSON.stringify(requestBody),
      signal: AbortSignal.timeout(6000), // 6 second timeout: the on-chain path is the fast path
    })

    if (!response.ok) {
      const errorText = await response.text()
      console.error('[Swaps API] Backend error:', response.status, errorText)

      // IMPORTANT: Don't forward 404 from backend - it means "no liquidity", not "route not found"
      // Use 422 (Unprocessable Entity) for business logic errors, 502 for actual backend failures
      const clientStatus = response.status === 404 ? 422 : (response.status >= 500 ? 502 : response.status)

      return NextResponse.json(
        {
          error: 'Failed to fetch quote from backend',
          details: errorText,
          status: response.status,
          code: response.status === 404 ? 'NO_LIQUIDITY' : 'BACKEND_ERROR'
        },
        { status: clientStatus }
      )
    }

    const backendData = await response.json()

    // Transform backend response to match frontend interface
    const transformedData = {
      expectedAmountOut: backendData.quote?.expectedAmountOut || backendData.expectedAmountOut || '0',
      minAmountOut: backendData.quote?.minAmountOut || backendData.minAmountOut || '0',
      priceImpactBPS: Number(backendData.quote?.priceImpactBPS ?? backendData.priceImpactBPS ?? 0) || 0,
      // "quote" only when the backend sent a number. A missing number is "unknown", not 0 impact.
      priceImpactSource: (backendData.quote?.priceImpactBPS ?? backendData.priceImpactBPS) !== undefined
        ? 'quote' as const
        : 'unknown' as const,
      slippageBPS: requestedSlippage,
      quotedAt: Date.now(),
      warnings: backendData.quote?.warnings || backendData.warnings || [],
      estimatedGas: backendData.quote?.estimatedGas || backendData.estimatedGas || '150000',

      route: {
        router: backendData.quote?.route?.routerAddress || backendData.route?.router || '0x0000000000000000000000000000000000000000',
        path: backendData.quote?.route?.path || [resolvedInSymbol, resolvedOutSymbol],
        dexName: backendData.quote?.route?.dexName || backendData.route?.dexName || 'Unknown DEX',
        poolAddress: backendData.quote?.route?.pairAddress || backendData.route?.poolAddress,
      },

      pricing: {
        price: parseFloat(backendData.quote?.effectivePrice || backendData.effectivePrice || '0'),
        inversePrice: backendData.quote?.pricing?.inversePrice ||
          (backendData.quote?.effectivePrice ? 1 / parseFloat(backendData.quote.effectivePrice) : 0),

        midPrice: parseFloat(backendData.quote?.effectivePrice || backendData.effectivePrice || '0'),
      },
    }

    // Cache the transformed response (fixed expiry, see QUOTE_TTL_MS)
    setCached(cacheKey, transformedData, QUOTE_TTL_MS, { fixedExpiry: true })

    return NextResponse.json(transformedData, {
      headers: {
        'X-Cache-Status': 'MISS',
        'Cache-Control': 'public, s-maxage=5, stale-while-revalidate=10',
      },
    })
  } catch (error: any) {
    console.error('[Swaps API] Error:', error)

    if (error.name === 'TimeoutError' || error.name === 'AbortError') {
      return NextResponse.json(
        { error: 'Request timeout - backend API took too long to respond' },
        { status: 504 }
      )
    }

    return NextResponse.json(
      {
        error: 'Internal server error',
        message: error.message || 'Unknown error'
      },
      { status: 500 }
    )
  }
}
