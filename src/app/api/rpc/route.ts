import { NextRequest, NextResponse } from "next/server"
import { env } from "@/env.mjs"
import { rpcRateLimiter } from "@/lib/rate-limiter"

// SECURITY: Whitelist of allowed RPC methods
const ALLOWED_RPC_METHODS = new Set([
  // Read-only methods
  "eth_call",
  "eth_getBalance",
  "eth_blockNumber",
  "eth_getCode",
  "eth_getStorageAt",
  "eth_estimateGas",
  "eth_gasPrice",
  "eth_maxPriorityFeePerGas",
  "eth_feeHistory",
  "eth_chainId",
  "eth_getBlockByNumber",
  "eth_getBlockByHash",
  "eth_getTransactionByHash",
  "eth_getTransactionReceipt",
  "eth_getTransactionCount",
  "eth_getLogs",
  "eth_getBlockTransactionCountByNumber",
  "eth_getBlockTransactionCountByHash",
  "net_version",
  "net_listening",
  "web3_clientVersion",
  // Write methods (user-initiated transactions)
  "eth_sendRawTransaction",
])

// Map network names to their RPC URLs with fallbacks
const NETWORK_RPC_URLS: Record<string, { primary: string; fallback?: string }> = {
  sepolia: {
    primary: `https://eth-sepolia.g.alchemy.com/v2/${env.ALCHEMY_API_KEY}`,
    fallback: "https://rpc.sepolia.org",
  },
  // Monad Mainnet (Chain ID: 143)
  "monad-mainnet": {
    primary: "https://rpc.monad.xyz",
    fallback: "https://monad-mainnet.g.alchemy.com/v2/" + env.ALCHEMY_API_KEY,
  },
  // Monad Testnet (Chain ID: 10143)
  "monad-testnet": {
    primary: `https://monad-testnet.g.alchemy.com/v2/${env.ALCHEMY_API_KEY}`,
    fallback: "https://testnet-rpc.monad.xyz",
  },
  // Backward compatibility - "monad" maps to testnet
  monad: {
    primary: `https://monad-testnet.g.alchemy.com/v2/${env.ALCHEMY_API_KEY}`,
    fallback: "https://testnet-rpc.monad.xyz",
  },
}

// Circuit breaker for RPC endpoints
const circuitBreaker = new Map<string, { failures: number; lastFailure: number }>()
const CIRCUIT_BREAKER_THRESHOLD = 3 // Reduced from 5 to 3 - fail faster
const CIRCUIT_BREAKER_RESET_TIME = 30000 // Reduced from 60s to 30s - recover faster

function isCircuitOpen(url: string): boolean {
  const circuit = circuitBreaker.get(url)
  if (!circuit) return false

  // Reset if enough time has passed
  if (Date.now() - circuit.lastFailure > CIRCUIT_BREAKER_RESET_TIME) {
    circuitBreaker.delete(url)
    return false
  }

  return circuit.failures >= CIRCUIT_BREAKER_THRESHOLD
}

function recordFailure(url: string) {
  const circuit = circuitBreaker.get(url) || { failures: 0, lastFailure: 0 }
  circuit.failures++
  circuit.lastFailure = Date.now()
  circuitBreaker.set(url, circuit)
}

function recordSuccess(url: string) {
  circuitBreaker.delete(url)
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const { network, method, params, id = 1 } = body

    // Validate network
    if (!network || !NETWORK_RPC_URLS[network]) {
      return NextResponse.json(
        { error: "Invalid or missing network parameter" },
        { status: 400 }
      )
    }

    // Validate required fields
    if (!method) {
      return NextResponse.json(
        { error: "Missing method parameter" },
        { status: 400 }
      )
    }

    // SECURITY: Only allow whitelisted RPC methods
    if (!ALLOWED_RPC_METHODS.has(method)) {
      return NextResponse.json(
        {
          jsonrpc: "2.0",
          error: {
            code: -32601,
            message: `Method not allowed: ${method}`
          },
          id
        },
        { status: 403 }
      )
    }

    // Rate limiting - use IP address or network as key
    const clientIp = req.headers.get('x-forwarded-for') ||
                     req.headers.get('x-real-ip') ||
                     'unknown'
    const rateLimitKey = `${clientIp}-${network}`

    // Industrial approach: Skip rate limiting for localhost in development
    const isLocalhost = clientIp === '127.0.0.1' || clientIp === '::1' || clientIp === 'unknown'
    const isDevelopment = process.env.NODE_ENV === 'development'

    if (!isDevelopment || !isLocalhost) {
      if (!rpcRateLimiter.isAllowed(rateLimitKey)) {
        const resetTime = rpcRateLimiter.getResetTime(rateLimitKey)
        return NextResponse.json(
          {
            jsonrpc: "2.0",
            error: {
              code: -32005,
              message: `Rate limit exceeded. Try again in ${Math.ceil(resetTime / 1000)}s`
            },
            id
          },
          {
            status: 429,
            headers: {
              'Retry-After': String(Math.ceil(resetTime / 1000)),
              'X-RateLimit-Remaining': String(rpcRateLimiter.getRemaining(rateLimitKey))
            }
          }
        )
      }
    }

    const networkConfig = NETWORK_RPC_URLS[network]
    let rpcUrl = networkConfig.primary
    let response: Response | null = null
    let lastError: Error | null = null

    // A broadcast is not safe to repeat blindly. If the primary node does not answer in time it may still have accepted
    // the transaction, so the proxy does not send it to the fallback. The caller holds the signed bytes and checks the hash.
    const isBroadcast = method === "eth_sendRawTransaction"
    const attemptTimeoutMs = isBroadcast ? 15000 : 5000
    let primaryTimedOut = false

    // Try primary RPC first (if circuit not open)
    if (!isCircuitOpen(rpcUrl)) {
      try {
        response = await fetch(rpcUrl, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            jsonrpc: "2.0",
            id,
            method,
            params: params || [],
          }),
          signal: AbortSignal.timeout(attemptTimeoutMs) // 5s for reads, 15s for a broadcast
        })

        if (response.ok) {
          recordSuccess(rpcUrl)
        } else {
          recordFailure(rpcUrl)
          lastError = new Error(`RPC returned ${response.status}: ${response.statusText}`)
        }
      } catch (error) {
        recordFailure(rpcUrl)
        lastError = error as Error
        response = null
        primaryTimedOut = isBroadcast && error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError")
      }
    }

    // Try fallback if primary failed
    if ((!response || !response.ok) && networkConfig.fallback && !primaryTimedOut) {
      const fallbackUrl = networkConfig.fallback

      if (!isCircuitOpen(fallbackUrl)) {
        // Suppress primary RPC failure logs to reduce noise in development
        // Only log if both primary and fallback are failing
        const isDevelopment = process.env.NODE_ENV === 'development'
        if (!isDevelopment && !isCircuitOpen(rpcUrl)) {
          console.log(`[RPC] ${network} primary unavailable, using fallback`)
        }

        try {
          response = await fetch(fallbackUrl, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              jsonrpc: "2.0",
              id,
              method,
              params: params || [],
            }),
            signal: AbortSignal.timeout(attemptTimeoutMs)
          })

          if (response.ok) {
            recordSuccess(fallbackUrl)
            rpcUrl = fallbackUrl
          } else {
            recordFailure(fallbackUrl)
            lastError = new Error(`Fallback RPC returned ${response.status}: ${response.statusText}`)
          }
        } catch (error) {
          recordFailure(fallbackUrl)
          lastError = error as Error
          response = null
        }
      }
    }

    // If both failed, return error (suppress detailed logging to reduce noise)
    if (!response || !response.ok) {
      // Only log critical errors, not every single failure
      if (lastError && !lastError.message.includes('Not Found')) {
        console.error(`[RPC] All endpoints failed for ${network}:`, lastError.message)
      }
      throw lastError || new Error('All RPC endpoints failed')
    }

    const data = await response.json()

    // Return the result (SECURITY: no longer exposing X-RPC-Endpoint)
    return NextResponse.json(data, {
      headers: {
        "Cache-Control": "public, s-maxage=5", // Cache read-only calls briefly
        "X-RateLimit-Remaining": String(rpcRateLimiter.getRemaining(rateLimitKey))
      },
    })
  } catch (error) {
    // Suppress "Not Found" errors to reduce noise - these are expected when RPC is down
    if (!(error instanceof Error && error.message.includes('Not Found'))) {
      console.error("[RPC] Proxy error:", error)
    }

    return NextResponse.json(
      {
        jsonrpc: "2.0",
        error: {
          code: -32603,
          message: error instanceof Error ? error.message : "Internal RPC error"
        },
        id: 1
      },
      { status: 500 }
    )
  }
}

// SECURITY: Get allowed origins from environment
const ALLOWED_ORIGINS = [
  "https://gwei.exchange",
  "https://www.gwei.exchange",
  "https://app.gwei.exchange",
  process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : null,
  process.env.NODE_ENV === "development" ? "http://localhost:3000" : null,
  process.env.NODE_ENV === "development" ? "http://localhost:3001" : null,
].filter(Boolean) as string[]

function getCorsOrigin(req: NextRequest): string {
  const origin = req.headers.get("origin")
  if (origin && ALLOWED_ORIGINS.includes(origin)) {
    return origin
  }
  // Default to main domain for non-browser requests
  return "https://gwei.exchange"
}

// Handle OPTIONS for CORS preflight
export async function OPTIONS(req: NextRequest) {
  return NextResponse.json(
    {},
    {
      headers: {
        "Access-Control-Allow-Origin": getCorsOrigin(req),
        "Access-Control-Allow-Methods": "POST, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type",
        "Access-Control-Max-Age": "86400", // Cache preflight for 24 hours
      },
    }
  )
}

// Note: Using Node.js runtime for consistent behavior with other API routes
