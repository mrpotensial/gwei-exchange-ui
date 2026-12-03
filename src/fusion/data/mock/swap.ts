/**
 * Mock `swap` adapter. Contract: ../contracts/swap.ts. Scenarios: design-v2/build/ctx/SERVICE-CATALOGUE.md section "swap".
 *
 * Data scenarios (localStorage `fusion:scenario`, development only):
 *   default       Buy 100 USDC gives 2,903.70 WMON (min 2,889.18 at 0.5%, impact under 0.01%). Sell 1,000 WMON gives 34.23 USDC.
 *                 Fee 0.0021 MON for each transaction. Route "USDC → WMON", Capricorn 60 and Uniswap V3 40. Allowance sufficient.
 *   loading       `getQuote` never resolves (also the other reads)
 *   error         reads reject with `unavailable`
 *   noroute       `getQuote` rejects with `no_route`
 *   highimpact    impact 2.84 percent (140 USDC gives 3,949.68 WMON)
 *   overmax       impact 6.40 percent (300 USDC gives 8,153.60 WMON)
 *   needsapproval `getAllowance` is insufficient and `plan` has the `approve` step
 *   nofee         `estimateFee` returns null
 *   nosplit       the route has no splits
 * Transaction scenarios (every plan): success, `fail-at-<stepId>`, `error-at-<stepId>`, `rejected`, `rejected-at-<stepId>`, `slow`.
 * Step ids: wrap, approve, swap, unwrap. Combine with "+", for example `needsapproval+fail-at-swap`.
 *
 * `quote.rate` is out per 1 in (see fixtures/swap.ts). The quote is computed from `amountIn`, so any amount works.
 */
import { NATIVE_OUT } from "../../lib/constants"
import { formatAmount } from "../../lib/format"
import { allowanceSchema, feeEstimateSchema, quoteParamsSchema, swapQuoteSchema, type AdapterContext, type MarketToken, type SwapQuote, type SwapService } from "../contracts"
import {
  BOARD_RATES,
  IMPACT_BPS,
  IMPACT_RATES,
  MOCK_AGGREGATOR,
  MOCK_ESTIMATED_GAS,
  MOCK_FEE_PER_TX,
  MOCK_VENUES,
  genericRate,
  mockImpactBps,
} from "../fixtures/swap"
import { MOCK_MON, MOCK_WMON, MOCK_WMON_PRICE, mockTokenByAddress } from "../fixtures/market"
import { applySlippage, cmpDecimal, fromUnits, mulDecimal, toUnits, truncateDecimal } from "../live/swap.math"
import { ServiceError, isAddress, parseResponse } from "../types"
import { buildMockPlan, hasScenario, mockLatency, type MockStepSpec } from "./_infra"
import { applyMockTrade } from "./portfolio"

const SVC = "swap" as const

function tokenOrThrow(address: string): MarketToken {
  const t = isAddress(address) ? mockTokenByAddress(address) : undefined
  if (!t) throw new ServiceError("no_route", "Mock: no route for an unknown token.")
  return t
}

/** The symbol that the rate table uses: native MON trades as WMON. */
const rateSymbol = (t: MarketToken) => (t.isNative ? "WMON" : t.symbol)

function routePath(tin: MarketToken, tout: MarketToken): string[] {
  const path = [tin.symbol, tout.symbol]
  // The contract swaps WMON. Native MON on either end goes through a wrap or an unwrap, so the route shows the WMON hop.
  if (tin.isNative) path.splice(1, 0, "WMON")
  if (tout.isNative) path.splice(path.length - 1, 0, "WMON")
  return path
}

function quoteKind(tin: MarketToken, tout: MarketToken): SwapQuote["kind"] {
  if (tin.isNative && tout.address === MOCK_WMON.address) return "wrap"
  if (tin.address === MOCK_WMON.address && tout.isNative) return "unwrap"
  return "swap"
}

export function createMockSwapService(_ctx: AdapterContext): SwapService {
  const has = (name: string) => hasScenario(SVC, name)
  /** Tokens whose approve step confirmed in this session: their allowance is enough from then on. */
  const granted = new Set<string>()
  const grantAllowance = (token: string) => {
    granted.add(token.toLowerCase())
  }
  const isGranted = (token: string) => granted.has(token.toLowerCase())

  function buildQuote(input: unknown): SwapQuote {
    const parsed = quoteParamsSchema.safeParse(input)
    if (!parsed.success) throw new ServiceError("invalid_input", "Invalid quote request.", { cause: parsed.error })
    const p = parsed.data
    if (has("noroute")) throw new ServiceError("no_route", "Mock scenario: no route.")
    const tin = tokenOrThrow(p.tokenIn)
    const tout = tokenOrThrow(p.tokenOut)
    if (tin.address === tout.address) throw new ServiceError("invalid_input", "Pick two different tokens.")
    if (cmpDecimal(p.amountIn, "0") <= 0) throw new ServiceError("invalid_input", "Enter an amount above zero.")

    const kind = quoteKind(tin, tout)
    const base = { kind, tokenIn: tin.address, tokenOut: tout.address, amountIn: p.amountIn, slippageBps: p.slippageBps, quotedAt: Date.now() }
    if (kind !== "swap") {
      return parseResponse(swapQuoteSchema, { ...base, amountOut: p.amountIn, minAmountOut: p.amountIn, rate: "1", priceImpactBps: 0, priceImpactSource: "quote", route: null, estimatedGas: null }, "mock swap.getQuote (wrap)")
    }

    const key = `${rateSymbol(tin)}>${rateSymbol(tout)}`
    const impactScenario = has("highimpact") ? "highimpact" : has("overmax") ? "overmax" : null
    let impact = impactScenario ? IMPACT_BPS[impactScenario] : mockImpactBps(p.amountIn, tin.price)
    let rate: string | null = (impactScenario && IMPACT_RATES[impactScenario][key]) || BOARD_RATES[key] || genericRate(tin.price, tout.price)
    if (!rate) throw new ServiceError("no_route", "Mock: no price for this pair.")
    if (impactScenario && !IMPACT_RATES[impactScenario][key]) {
      // A pair that is not on the boards: the scenario impact lowers the generic rate.
      rate = truncateDecimal(mulDecimal(rate, ((10_000 - impact) / 10_000).toFixed(4)), 12)
    }
    impact = Math.max(0, impact)

    const inRaw = toUnits(p.amountIn, tin.decimals)
    const outRaw = toUnits(mulDecimal(p.amountIn, rate), tout.decimals)
    if (inRaw <= BigInt(0) || outRaw <= BigInt(0)) throw new ServiceError("no_route", "Mock: the amount is too small.")
    return parseResponse(
      swapQuoteSchema,
      {
        ...base,
        amountOut: fromUnits(outRaw, tout.decimals),
        minAmountOut: fromUnits(applySlippage(outRaw, p.slippageBps), tout.decimals),
        rate,
        priceImpactBps: impact,
        priceImpactSource: "quote",
        route: { path: routePath(tin, tout), splits: has("nosplit") ? [] : MOCK_VENUES.map((v) => ({ ...v })) },
        estimatedGas: MOCK_ESTIMATED_GAS,
      },
      "mock swap.getQuote",
    )
  }

  return {
    getQuote: (params) => mockLatency(SVC, () => buildQuote(params)),

    estimateFee: ({ txCount }) =>
      mockLatency(SVC, () => {
        if (has("nofee") || !(txCount > 0)) return null
        const fee = mulDecimal(MOCK_FEE_PER_TX, String(Math.trunc(txCount)))
        return parseResponse(
          feeEstimateSchema,
          { fee: { amount: fee, symbol: "MON", usd: truncateDecimal(mulDecimal(fee, MOCK_WMON_PRICE), 8) }, txCount: Math.trunc(txCount) },
          "mock swap.estimateFee",
        )
      }),

    getAllowance: ({ token }) =>
      mockLatency(SVC, () => {
        const native = isAddress(token) && token.toLowerCase() === MOCK_MON.address
        const short = has("needsapproval") && !native && !isGranted(token)
        return parseResponse(allowanceSchema, { spender: MOCK_AGGREGATOR, allowance: short ? "0" : native ? "0" : "1000000000", sufficient: !short }, "mock swap.getAllowance")
      }),

    async plan(params) {
      const tin = tokenOrThrow(params.tokenIn)
      const tout = tokenOrThrow(params.tokenOut)
      const quote = params.quote
      const kind = quote.kind
      const amount = formatAmount(quote.amountIn)
      const received = formatAmount(quote.amountOut)
      const wrapFirst = tin.isNative
      // The approval is for the token the aggregator pulls: WMON when the user pays in MON.
      const spendAddress = wrapFirst ? MOCK_WMON.address : tin.address
      // A scenario with a short allowance stays short until the approve step has confirmed once (the plan then drops that step).
      const needsApproval = has("needsapproval") && !isGranted(spendAddress)
      const steps: MockStepSpec[] = []

      if (kind === "wrap") {
        steps.push({
          id: "wrap",
          kind: "wrap",
          label: `Wrapping ${amount} MON`,
          doneLabel: `Wrapped ${amount} MON`,
          failedLabel: "Wrap failed",
          onConfirmed: () => applyMockTrade({ pay: "MON", payAmount: quote.amountIn, receive: "WMON", receiveAmount: quote.amountOut, feeMon: MOCK_FEE_PER_TX }),
        })
        return buildMockPlan({ service: SVC, kind: "wrap", title: `Wrapping ${amount} MON`, steps, meta: { quote } })
      }
      if (kind === "unwrap") {
        steps.push({
          id: "unwrap",
          kind: "unwrap",
          label: `Unwrapping ${amount} WMON`,
          doneLabel: `Unwrapped ${amount} WMON`,
          failedLabel: "Unwrap failed",
          onConfirmed: () => applyMockTrade({ pay: "WMON", payAmount: quote.amountIn, receive: "MON", receiveAmount: quote.amountOut, feeMon: MOCK_FEE_PER_TX }),
        })
        return buildMockPlan({ service: SVC, kind: "unwrap", title: `Unwrapping ${amount} WMON`, steps, meta: { quote } })
      }

      const unwrapLast = tout.isNative && NATIVE_OUT === "unwrap"
      const spendSymbol = wrapFirst ? "WMON" : tin.symbol
      // The same neutral text as the live plan. The ticket renames this step by view and side ("Buying WMON", "Selling WMON").
      const swapOutSymbol = tout.isNative && !unwrapLast ? "WMON" : tout.symbol
      const swapLabel = `Swapping to ${swapOutSymbol}`
      const swapDone = `Swapped to ${swapOutSymbol}`
      const swapFailed = "Swap failed"

      steps.push({ id: "wrap", kind: "wrap", label: `Wrapping ${amount} MON`, doneLabel: `Wrapped ${amount} MON`, failedLabel: "Wrap failed", skip: !wrapFirst })
      steps.push({ id: "approve", kind: "approve", label: `Approving ${spendSymbol}`, doneLabel: `Approved ${spendSymbol}`, failedLabel: "Approval failed", skip: !needsApproval, output: () => grantAllowance(spendAddress) })
      // The wallet ends with MON only when the plan unwraps at the end. Otherwise a swap to MON delivers WMON (`NATIVE_OUT`).
      const heldOut = tout.isNative && unwrapLast ? "MON" : tout.isNative ? "WMON" : tout.symbol
      steps.push({
        id: "swap",
        kind: "swap",
        label: swapLabel,
        doneLabel: swapDone,
        failedLabel: swapFailed,
        output: () => ({ amountOut: quote.amountOut }),
        onConfirmed: () => applyMockTrade({ pay: tin.symbol, payAmount: quote.amountIn, receive: heldOut, receiveAmount: quote.amountOut, feeMon: MOCK_FEE_PER_TX }),
      })
      steps.push({ id: "unwrap", kind: "unwrap", label: `Unwrapping ${received} WMON`, doneLabel: `Unwrapped ${received} WMON`, failedLabel: "Unwrap failed", skip: !unwrapLast })

      // The token the wallet holds when the plan ends: WMON when the user swaps to MON and `NATIVE_OUT` is "wmon" (same as the live plan).
      const receives = tout.isNative && !unwrapLast ? "WMON" : tout.symbol
      return buildMockPlan({ service: SVC, kind: "swap", title: `Swapping ${amount} ${tin.symbol} for ${tout.symbol}`, steps, meta: { quote, nativeOut: NATIVE_OUT, receives } })
    },
  }
}

