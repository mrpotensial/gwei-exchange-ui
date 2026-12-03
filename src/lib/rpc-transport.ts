import { custom, type Chain, type Transport } from "viem"

/**
 * Custom transport that uses our RPC proxy
 * This ensures all blockchain calls go through our secure proxy
 */
export function createProxyTransport(network: string): Transport {
  return custom({
    async request({ method, params }: { method: string; params?: unknown[] }) {
      const response = await fetch("/api/rpc", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          network,
          method,
          params,
        }),
      })

      // A broadcast must not be retried by viem: the node may already have the transaction, and a repeat only
      // returns "already known" or "nonce too low". Give those errors a code that viem does not retry (-32003).
      // A 429 comes from our own rate limiter before the node saw anything, so it keeps the retryable code (-32005)
      // for every method: `waitForReceipt` and `broadcast` match it by code, not by text.
      const broadcast = method === "eth_sendRawTransaction"
      const fail = (message: string, code: number): never => {
        throw Object.assign(new Error(message), broadcast || code === -32005 ? { code } : {})
      }

      if (!response.ok) {
        const limited = response.status === 429
        let detail = ""
        if (broadcast || limited) {
          try {
            detail = ((await response.json()) as { error?: { message?: string } })?.error?.message ?? ""
          } catch {
            /* no body */
          }
        }
        // `statusText` is empty over HTTP/2: name the status instead.
        const fallback = limited ? "Too many requests. Rate limit exceeded." : `RPC request failed (HTTP ${response.status}${response.statusText ? ` ${response.statusText}` : ""})`
        return fail(detail || fallback, limited ? -32005 : -32003)
      }

      const data = await response.json()

      if (data.error) {
        return fail(data.error.message || "RPC error", -32003)
      }

      return data.result
    },
  })
}

/**
 * Create a public client configuration for a specific network
 * Usage: const client = createPublicClient(createProxyClient('sepolia'))
 */
export function createProxyClient(network: string, chain: Chain) {
  return {
    chain,
    transport: createProxyTransport(network),
  }
}
