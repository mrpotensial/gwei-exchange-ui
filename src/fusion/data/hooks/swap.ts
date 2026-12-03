/**
 * Swap hooks. Contract: ../contracts/swap.ts. The quote hook keeps the old quote while it refreshes (`placeholderData`), so a
 * failed refresh leaves the old quote in `data`: check `isError` first and show the error.
 *
 *   useSwapQuote(params)       the quote, refreshed every 10 s. Debounce the amount 300 ms before you build `params`.
 *   useSwapFee(txCount)        network fee in MON, `null` data when it cannot be estimated
 *   useAllowance(token, amt)   decides "Approve and buy ..."
 *   useSwapRun(options)        builds the plan and runs it. `runner.state` drives the progress block. `runner.outcome` drives the toast.
 */
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query"
import { useCallback } from "react"

import { QUOTE_REFRESH_MS } from "../../lib/constants"
import type { QuoteParams, SwapPlanParams, SwapQuote } from "../contracts"
import { keys } from "../keys"
import { useActiveAddress, useNetwork, useService } from "../ServicesProvider"
import type { Address } from "../types"
import { usePlanRunner, type PlanRunnerOptions } from "./_plan"

/**
 * The quote. Pass `null` for an empty amount: no request, no details rows.
 * `data.priceImpactBps` is `null` when neither the quote nor the USD estimate can say: the impact row reads "Unknown" and neither the 1%
 * warning nor the max impact block applies. `data.priceImpactSource` is "estimate" for an estimate, which only warns. `data.minAmountOut`
 * is computed from `slippageBps` in the adapter.
 * Errors: `no_route` ("No route found"), `unsupported_network`, `invalid_input`, `timeout`, `unavailable`.
 * The caller debounces the amount (300 ms, `QUOTE_DEBOUNCE_MS`). `dataUpdatedAt` feeds "Quote updated 2s ago".
 * Pass `enabled: false` while an order submits ("Quote locked").
 */
export function useSwapQuote(params: QuoteParams | null, opts: { enabled?: boolean } = {}) {
  const svc = useService("swap")
  const network = useNetwork()
  return useQuery({
    queryKey: keys.swap.quote({ tokenIn: params?.tokenIn ?? ("0x" as Address), tokenOut: params?.tokenOut ?? ("0x" as Address), amountIn: params?.amountIn ?? "", slippageBps: params?.slippageBps ?? 0, network }),
    queryFn: () => svc.getQuote(params as QuoteParams),
    enabled: !!params && (opts.enabled ?? true),
    refetchInterval: QUOTE_REFRESH_MS,
    staleTime: 5_000,
    placeholderData: keepPreviousData,
    // Retry a network style error once. A no route, an unsupported network or a bad input will not change on a retry.
    retry: (count, error) => ((error as { retryable?: boolean }).retryable ? count < 1 : false),
  })
}

/** Network fee in MON for a number of transactions. `data` is `null` when the app cannot estimate ("-"). */
export function useSwapFee(txCount: number, opts: { enabled?: boolean } = {}) {
  const svc = useService("swap")
  const network = useNetwork()
  return useQuery({ queryKey: keys.swap.fee(txCount, network), queryFn: () => svc.estimateFee({ txCount }), enabled: (opts.enabled ?? true) && txCount > 0, staleTime: 15_000 })
}

/** Allowance for the aggregator. Decides "Approve and buy ...". */
export function useAllowance(token: Address | null | undefined, amount: string | null | undefined) {
  const svc = useService("swap")
  const network = useNetwork()
  const owner = useActiveAddress()
  return useQuery({
    queryKey: keys.swap.allowance({ token: token ?? ("0x" as Address), amount: amount ?? "", owner, network }),
    queryFn: () => svc.getAllowance({ token: token as Address, amount: amount as string }),
    enabled: !!token && !!amount && !!owner,
    staleTime: 5_000,
  })
}

/** Build the plan and run it. `runner.state` drives the progress block, `runner.outcome` drives the toast. */
export function useSwapRun(options?: PlanRunnerOptions) {
  const svc = useService("swap")
  return usePlanRunner((params: SwapPlanParams) => svc.plan(params), options)
}

/**
 * A fresh quote on demand, for "Retry" (a retry gets a new quote first) and for "Unwrap to MON" (a one off 1:1 quote).
 * It reads through the query cache with `staleTime: 0`, so the quote hook and this call share one request.
 */
export function useFetchSwapQuote(): (params: QuoteParams) => Promise<SwapQuote> {
  const svc = useService("swap")
  const network = useNetwork()
  const queryClient = useQueryClient()
  return useCallback(
    (params: QuoteParams) =>
      queryClient.fetchQuery({
        queryKey: keys.swap.quote({ tokenIn: params.tokenIn, tokenOut: params.tokenOut, amountIn: params.amountIn, slippageBps: params.slippageBps, network }),
        queryFn: () => svc.getQuote(params),
        staleTime: 0,
      }),
    [queryClient, svc, network],
  )
}
