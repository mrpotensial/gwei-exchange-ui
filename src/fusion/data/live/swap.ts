/**
 * Live `swap` adapter, the read methods. Contract: ../contracts/swap.ts. The write method `plan` comes from ./swap.writes.ts.
 *
 * Quote: `POST /api/swaps/quote` (on-chain aggregator first, backend fallback). The adapter repairs the known defects (V1, V2, D5):
 * - `minAmountOut` is computed here from the user's slippage. The on-chain quote ignores it.
 * - `rate` is out per 1 in, decimal-adjusted. The raw `pricing.price` ignores token decimals and is never used.
 * - `priceImpactBps` comes from the route only when it says `priceImpactSource: "quote"`. On the on-chain path the route sends 0 and
 *   "unknown" (older routes sent the slippage). Then the adapter puts the gap to the USD prices of the token directory in its place
 *   (`estimateImpactBps` in ./swap.math.ts) and marks it `priceImpactSource: "estimate"`. Without two precise prices it is `null`.
 * - The route splits are `[]` on the on-chain path (it has one aggregator contract, not venues). A backend quote with one DEX name
 *   gives that venue at 100 percent.
 * - A hard coded gas estimate ("200000", "150000") is `null`.
 * - A wrap (MON to WMON) and an unwrap (WMON to MON) are 1:1. They make no request.
 *
 * Fee: gas price from `eth_gasPrice` through /api/rpc times a gas limit. Monad bills the gas limit, not the gas used, so the limit is
 * what counts. The limits are upper bounds, not measurements: 200,000 for a swap and 60,000 for each extra transaction (wrap, approve,
 * unwrap). The row shows "-" (`null`) when the gas price cannot be read.
 */
import { z } from "zod"

import { ERC20_ABI, NATIVE_ADDRESS, NETWORK_KEY, WMON_ADDRESSES, getDexAggregatorAddress, isNetworkFeatureEnabled } from "../../lib/constants"
import { allowanceSchema, feeEstimateSchema, quoteParamsSchema, swapQuoteSchema, type AdapterContext, type Allowance, type FeeEstimate, type QuoteParams, type SwapQuote, type SwapService } from "../contracts"
import { ServiceError, isAddress, parseResponse, type Address } from "../types"
import { getMarketToken, getTokenInfo, nativeMonToken, peekToken, type DirToken } from "./market.dir"
import { apiRequest, errorCode, errorForResponse } from "./market.http"
import { applySlippage, estimateImpactBps, fromUnits, mulDecimal, rateFromRaw, toUnits, truncateDecimal } from "./swap.math"
import { createSwapWrites } from "./swap.writes"

/** Gas limit of the swap transaction. The quote route uses 200,000 as its own "conservative estimate". */
const GAS_LIMIT_SWAP = BigInt(200_000)
/** Gas limit of each extra transaction: wrap (`deposit`), approve, unwrap (`withdraw`). */
const GAS_LIMIT_SIMPLE_TX = BigInt(60_000)
/** Gas values that the route writes when it has no estimate. They are not estimates. */
const PLACEHOLDER_GAS = new Set(["200000", "150000"])
const QUOTE_SHARE_MS = 4_000
const QUOTE_TIMEOUT_MS = 15_000

const quoteResponseSchema = z
  .object({
    expectedAmountOut: z.string().regex(/^\d+$/, "Expected raw integer units"),
    minAmountOut: z.string().optional(),
    priceImpactBPS: z.number().nullish(),
    /** "quote": a real impact. "unknown": the on-chain path, where the route has no way to tell. Older routes omit the field. */
    priceImpactSource: z.string().nullish(),
    slippageBPS: z.number().optional(),
    /** Server time of the quote (ms). Older routes omit it. A cache hit keeps the time of the quote it returns. */
    quotedAt: z.number().finite().positive().nullish(),
    warnings: z.array(z.string()).optional(),
    estimatedGas: z.union([z.string(), z.number()]).nullish(),
    route: z
      .object({
        router: z.string().optional(),
        path: z.array(z.string()).optional(),
        dexName: z.string().optional(),
        poolAddress: z.string().nullish(),
      })
      .passthrough()
      .optional(),
  })
  .passthrough()
type QuoteResponse = z.infer<typeof quoteResponseSchema>

function prettyVenue(dexName: string): string {
  return dexName.replace(/[-_]+/g, " ").trim()
}

/** USD price from the token directory, however old. A lookup would wait on the search route, so a token it never loaded has none. */
function listedUsd(token: DirToken): string | null {
  return (token.isNative ? nativeMonToken() : peekToken(token.address))?.price ?? null
}

export function createLiveSwapService(ctx: AdapterContext): SwapService {
  const shared = new Map<string, { at: number; promise: Promise<QuoteResponse> }>()

  function guardNetwork(): { key: (typeof NETWORK_KEY)[keyof typeof NETWORK_KEY]; wmon: Address } {
    const network = ctx.getNetwork()
    if (!isNetworkFeatureEnabled(network, "swap")) {
      throw new ServiceError("unsupported_network", "Swaps are not available on this network.")
    }
    const key = NETWORK_KEY[network]
    return { key, wmon: WMON_ADDRESSES[key].toLowerCase() as Address }
  }

  async function tokenInfo(address: Address): Promise<DirToken> {
    const info = await getTokenInfo(address, { rpc: ctx.rpc })
    if (!info) throw new ServiceError("invalid_input", `Unknown token ${address}.`)
    return info
  }

  function fetchRawQuote(tin: DirToken, tout: DirToken, amountRaw: bigint, params: QuoteParams, networkKey: string): Promise<QuoteResponse> {
    const cacheKey = `${tin.address}|${tout.address}|${amountRaw}|${networkKey}`
    const hit = shared.get(cacheKey)
    if (hit && Date.now() - hit.at < QUOTE_SHARE_MS) return hit.promise
    const promise = (async () => {
      const source = "POST /api/swaps/quote"
      const res = await apiRequest("/api/swaps/quote", {
        method: "POST",
        timeoutMs: QUOTE_TIMEOUT_MS,
        body: {
          tokenIn: tin.address,
          tokenOut: tout.address,
          tokenInSymbol: tin.symbol,
          tokenOutSymbol: tout.symbol,
          tokenInDecimals: tin.decimals,
          tokenOutDecimals: tout.decimals,
          amountIn: amountRaw.toString(),
          slippageBPS: params.slippageBps,
          maxPriceImpactBPS: params.maxPriceImpactBps,
          network: networkKey,
        },
      })
      if (!res.ok) {
        const code = errorCode(res.body)
        // A backend 404 means "no liquidity". The route maps it to 422 NO_LIQUIDITY.
        if (res.status === 422 || code === "no_liquidity" || code === "no_route") throw new ServiceError("no_route", "No route for this pair and size.")
        throw errorForResponse(res, source)
      }
      const body = parseResponse(quoteResponseSchema, res.body, source)
      if (BigInt(body.expectedAmountOut) === BigInt(0)) throw new ServiceError("no_route", "The quote returns nothing.")
      return body
    })()
    shared.set(cacheKey, { at: Date.now(), promise })
    promise.catch(() => {
      if (shared.get(cacheKey)?.promise === promise) shared.delete(cacheKey)
    })
    return promise
  }

  function routePath(body: QuoteResponse, tin: DirToken, tout: DirToken): string[] {
    const fromRoute = body.route?.path
    const path = fromRoute && fromRoute.length > 2 ? [...fromRoute] : [tin.symbol, tout.symbol]
    // The contract swaps WMON. Native MON on either end goes through a wrap or an unwrap, so show the WMON hop.
    if (tin.isNative && path[1] !== "WMON") path.splice(1, 0, "WMON")
    if (tout.isNative && path[path.length - 2] !== "WMON") path.splice(path.length - 1, 0, "WMON")
    return path
  }

  const reads: Omit<SwapService, "plan"> = {
    async getQuote(input): Promise<SwapQuote> {
      const parsed = quoteParamsSchema.safeParse(input)
      if (!parsed.success) throw new ServiceError("invalid_input", "Invalid quote request.", { cause: parsed.error })
      const params = parsed.data
      const { key, wmon } = guardNetwork()
      const inAddr = params.tokenIn.toLowerCase() as Address
      const outAddr = params.tokenOut.toLowerCase() as Address
      if (inAddr === outAddr) throw new ServiceError("invalid_input", "Pick two different tokens.")

      const [tin, tout] = await Promise.all([tokenInfo(inAddr), tokenInfo(outAddr)])
      const inRaw = toUnits(params.amountIn, tin.decimals)
      if (inRaw <= BigInt(0)) throw new ServiceError("invalid_input", "Enter an amount above zero.")

      const native = NATIVE_ADDRESS.toLowerCase()
      const kind = inAddr === native && outAddr === wmon ? "wrap" : inAddr === wmon && outAddr === native ? "unwrap" : "swap"
      const base = { kind, tokenIn: inAddr, tokenOut: outAddr, amountIn: fromUnits(inRaw, tin.decimals), slippageBps: params.slippageBps, quotedAt: Date.now() } as const

      if (kind !== "swap") {
        // Wrap and unwrap are 1:1. There is no route and no request.
        return parseResponse(
          swapQuoteSchema,
          { ...base, amountOut: base.amountIn, minAmountOut: base.amountIn, rate: "1", priceImpactBps: 0, priceImpactSource: "quote", route: null, estimatedGas: null },
          "swap.getQuote (wrap)",
        )
      }

      const body = await fetchRawQuote(tin, tout, inRaw, params, key)
      // The age of the quote counts from the time the server made it, not from the time this call returned.
      const quotedAt = typeof body.quotedAt === "number" ? body.quotedAt : base.quotedAt
      const outRaw = BigInt(body.expectedAmountOut)
      const minRaw = applySlippage(outRaw, params.slippageBps)
      const rate = rateFromRaw(inRaw, tin.decimals, outRaw, tout.decimals) ?? "0"
      const dexName = body.route?.dexName ?? ""
      const onChain = dexName.toLowerCase().includes("on-chain")
      const impact = body.priceImpactBPS
      // The route says where the impact comes from. Without the field, only a backend quote carries a real value.
      const impactIsReal = body.priceImpactSource ? body.priceImpactSource === "quote" : !onChain
      const quoted = impactIsReal && typeof impact === "number" && Number.isFinite(impact) ? Math.max(0, Math.round(impact)) : null
      const amountOut = fromUnits(outRaw, tout.decimals)
      const estimate = quoted === null ? estimateImpactBps(base.amountIn, listedUsd(tin), amountOut, listedUsd(tout)) : null
      const gas = body.estimatedGas === null || body.estimatedGas === undefined ? null : String(body.estimatedGas)
      const splits = !onChain && dexName !== "" && dexName.toLowerCase() !== "unknown dex" ? [{ label: prettyVenue(dexName), percent: 100 }] : []

      return parseResponse(
        swapQuoteSchema,
        {
          ...base,
          quotedAt,
          amountOut,
          minAmountOut: fromUnits(minRaw, tout.decimals),
          rate,
          priceImpactBps: quoted ?? estimate,
          priceImpactSource: quoted !== null ? "quote" : estimate !== null ? "estimate" : null,
          route: { path: routePath(body, tin, tout), splits },
          estimatedGas: gas !== null && !onChain && !PLACEHOLDER_GAS.has(gas) ? gas : null,
        },
        "POST /api/swaps/quote (normalised)",
      )
    },

    async estimateFee({ txCount }): Promise<FeeEstimate | null> {
      if (!Number.isFinite(txCount) || txCount < 1) return null
      try {
        const gasPrice = await ctx.rpc.getGasPrice()
        if (gasPrice <= BigInt(0)) return null
        const gasLimit = GAS_LIMIT_SWAP + GAS_LIMIT_SIMPLE_TX * BigInt(Math.trunc(txCount) - 1)
        const fee = fromUnits(gasPrice * gasLimit, 18)
        const mon = await getMarketToken(WMON_ADDRESSES["monad-mainnet"]).catch(() => null)
        const usd = mon?.price ? truncateDecimal(mulDecimal(fee, mon.price), 8) : null
        return parseResponse(feeEstimateSchema, { fee: { amount: fee, symbol: "MON", usd }, txCount: Math.trunc(txCount) }, "swap.estimateFee")
      } catch {
        // Cannot read the gas price: the row shows the dash placeholder.
        return null
      }
    },

    async getAllowance({ token, amount }): Promise<Allowance> {
      const { key } = guardNetwork()
      if (!isAddress(token)) throw new ServiceError("invalid_input", "Invalid token address.")
      const spender = getDexAggregatorAddress(key)
      if (token.toLowerCase() === NATIVE_ADDRESS.toLowerCase()) {
        return parseResponse(allowanceSchema, { spender, allowance: "0", sufficient: true }, "swap.getAllowance (native)")
      }
      const owner = ctx.getActiveAddress()
      if (!owner) throw new ServiceError("unauthenticated", "Log in to read an allowance.")
      const info = await tokenInfo(token.toLowerCase() as Address)
      let raw: bigint
      try {
        raw = await ctx.rpc.readContract({ address: token as Address, abi: ERC20_ABI, functionName: "allowance", args: [owner, spender] })
      } catch (e) {
        throw new ServiceError("unavailable", "Could not read the allowance.", { cause: e, retryable: true })
      }
      const need = toUnits(amount, info.decimals)
      return parseResponse(allowanceSchema, { spender, allowance: fromUnits(raw, info.decimals), sufficient: raw >= need }, "swap.getAllowance")
    },
  }

  return { ...reads, ...createSwapWrites(ctx) }
}
