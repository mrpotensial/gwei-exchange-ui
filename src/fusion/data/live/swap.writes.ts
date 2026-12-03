/**
 * Live swap writes: `swap.plan()`.
 * Contract: ../contracts/swap.ts (`SwapWrites`).
 *
 * Steps (ids are fixed): `wrap?`, `approve?`, `swap`, `unwrap?`. A wrap alone and an unwrap alone are one-step plans.
 * - `wrap`: the pay token is native MON and the receive token is not WMON. `WMON.deposit{value}`.
 * - `approve`: the pay token is an ERC-20 (WMON after a wrap) and the allowance is short. Amount: `APPROVAL_MODE`.
 * - `swap`: `DexAggregator.swapWithBestRoute(tokenIn, tokenOut, amountIn, amountOutMin, deadline)`. `amountOutMin` is
 *   `quote.minAmountOut`, so the slippage the user chose applies. The output is decoded from the `SwapExecuted` event.
 * - `unwrap`: the receive token is native MON and `NATIVE_OUT` is "unwrap". Unwraps the amount the swap delivered.
 * Each step reports signing, submitted (hash), confirmed or failed. The runner checks `receipt.status`.
 * Only Mainnet has the aggregator: Testnet throws `unsupported_network`.
 */
import { decodeEventLog, encodeFunctionData, type Log } from "viem"

import { formatAmount } from "../../lib/format"
import { APPROVAL_MODE, NATIVE_ADDRESS, NATIVE_OUT, SWAP_DEADLINE_SECONDS, getDexAggregatorAddress } from "../../lib/constants"
import { aggregatorAbi, erc20Abi } from "../chain/abis"
import { fromUnits, toUnits } from "../chain/amounts"
import { approveStep, assertBalance, needsApproval, readBalance } from "../chain/erc20"
import { feePerGas } from "../chain/gas"
import { networkKeyOf, requireActiveAddress, requireNetworkFeature } from "../chain/network"
import { isNativeAddress, readTokenMeta, wmonAddressFor, type TokenMeta } from "../chain/tokens"
import { chainStep } from "../chain/tx"
import { unwrapStep, wrapStep } from "../chain/wmon"
import type { AdapterContext, SwapPlanParams, SwapWrites } from "../contracts"
import { makePlan, type SwapStepOutput, type TxPlan, type TxPlanStep } from "../steps"
import { ServiceError, sameAddress, type Address, type Network } from "../types"

const ZERO = BigInt(0)

/** Gas limit of the swap transaction, as in the fee estimate (`live/swap.ts`). Monad bills the limit, not the gas used. */
const GAS_LIMIT_SWAP = BigInt(200_000)
/** Gas limit of each extra transaction: wrap, approve, unwrap. */
const GAS_LIMIT_SIMPLE_TX = BigInt(60_000)

/**
 * A native MON payer spends the amount AND the fee of every step from the same balance. Throws `insufficient_balance` when the
 * balance is below the amount, and `insufficient_gas` when it covers the amount but not the amount plus the fees. When the gas price
 * cannot be read the check covers the amount only (the fee row shows "-" then too).
 */
async function assertNativeCoversFees(ctx: AdapterContext, network: Network, owner: Address, amountIn: bigint, steps: readonly { id: string }[]): Promise<void> {
  const balance = await readBalance(ctx, network, NATIVE_ADDRESS as Address, owner)
  if (balance < amountIn) throw new ServiceError("insufficient_balance", "The wallet holds less than this amount.", { retryable: false })
  const price = await feePerGas(ctx, network)
  if (price === null) return
  const gas = steps.reduce((sum, step) => sum + (step.id === "swap" ? GAS_LIMIT_SWAP : GAS_LIMIT_SIMPLE_TX), ZERO)
  if (balance < amountIn + gas * price) throw new ServiceError("insufficient_gas", "Not enough MON for the amount and the network fee.", { retryable: false })
}

export function createSwapWrites(ctx: AdapterContext): SwapWrites {
  return { plan: (params) => planSwap(ctx, params) }
}

/** What the swap delivered, from the receipt. `SwapExecuted` first, then the ERC-20 `Transfer` logs to the wallet. */
export function decodeSwapReceived(logs: readonly Log[], input: { aggregator: Address; owner: Address; tokenOut: Address }): { amountOut: bigint; priceImpactBps: number | null } | null {
  for (const log of logs) {
    if (!sameAddress(log.address, input.aggregator)) continue
    try {
      const event = decodeEventLog({ abi: aggregatorAbi, data: log.data, topics: log.topics as [`0x${string}`, ...`0x${string}`[]] })
      if (event.eventName === "SwapExecuted" && sameAddress(event.args.user, input.owner)) {
        return { amountOut: event.args.amountOut, priceImpactBps: Number(event.args.priceImpactBPS) }
      }
    } catch {
      /* not this event */
    }
  }
  let total = ZERO
  let found = false
  for (const log of logs) {
    if (!sameAddress(log.address, input.tokenOut)) continue
    try {
      const event = decodeEventLog({ abi: erc20Abi, data: log.data, topics: log.topics as [`0x${string}`, ...`0x${string}`[]] })
      if (event.eventName === "Transfer" && sameAddress(event.args.to, input.owner)) {
        total += event.args.value
        found = true
      }
    } catch {
      /* not a Transfer */
    }
  }
  return found ? { amountOut: total, priceImpactBps: null } : null
}

async function planSwap(ctx: AdapterContext, params: SwapPlanParams): Promise<TxPlan> {
  const network: Network = ctx.getNetwork()
  requireNetworkFeature(network, "swap")
  const owner = requireActiveAddress(ctx)
  const wmon = wmonAddressFor(network)

  const [tokenIn, tokenOut] = await Promise.all([readTokenMeta(ctx, network, params.tokenIn), readTokenMeta(ctx, network, params.tokenOut)])
  const amountIn = toUnits(params.amountIn, tokenIn.decimals)
  if (amountIn <= ZERO) throw new ServiceError("invalid_input", "Enter an amount.")
  const amountText = formatAmount(params.amountIn, { maxDecimals: 6 })

  const nativeIn = isNativeAddress(params.tokenIn)
  const nativeOut = isNativeAddress(params.tokenOut)
  const wmonIn = sameAddress(params.tokenIn, wmon)
  const wmonOut = sameAddress(params.tokenOut, wmon)

  // Wrap alone: MON to WMON. No quote, no route, one transaction.
  if (nativeIn && wmonOut) {
    const wrapSteps = [wrapStep(ctx, { network, amount: amountIn, amountText })]
    await assertNativeCoversFees(ctx, network, owner, amountIn, wrapSteps)
    return makePlan({
      kind: "wrap",
      title: `Wrapping ${amountText} MON`,
      steps: wrapSteps,
      meta: { quote: params.quote, txCount: 1 },
    })
  }
  // Unwrap alone: WMON to MON.
  if (wmonIn && nativeOut) {
    await assertBalance(ctx, network, params.tokenIn, owner, amountIn)
    return makePlan({
      kind: "unwrap",
      title: `Unwrapping ${amountText} WMON`,
      steps: [unwrapStep(ctx, { network, amount: amountIn, amountText })],
      meta: { quote: params.quote, txCount: 1 },
    })
  }

  // A real swap. The contract trades WMON, never native MON.
  const swapIn: Address = nativeIn ? wmon : params.tokenIn
  const swapOut: Address = nativeOut ? wmon : params.tokenOut
  if (sameAddress(swapIn, swapOut)) throw new ServiceError("invalid_input", "Pick two different tokens.")

  const minOut = toUnits(params.quote.minAmountOut, tokenOut.decimals)
  if (minOut <= ZERO) throw new ServiceError("invalid_input", "The quote has no minimum amount. Get a new quote.")

  await assertBalance(ctx, network, params.tokenIn, owner, amountIn)

  const aggregator = getDexAggregatorAddress(networkKeyOf(network))
  const swapInMeta: TokenMeta = nativeIn ? await readTokenMeta(ctx, network, wmon) : tokenIn
  const swapOutSymbol = nativeOut ? "WMON" : tokenOut.symbol
  const unwrapAfter = nativeOut && NATIVE_OUT === "unwrap"

  const steps: TxPlanStep[] = []
  if (nativeIn) steps.push(wrapStep(ctx, { network, amount: amountIn, amountText }))

  const approveInput = { network, token: swapInMeta, spender: aggregator, needed: amountIn }
  // After a wrap the WMON balance is not there yet, but the allowance is. Read it now so the plan shows the right step count.
  if (await needsApproval(ctx, approveInput, owner)) steps.push(approveStep(ctx, approveInput))

  let received: bigint | null = null
  steps.push(
    chainStep(ctx, {
      id: "swap",
      kind: "swap",
      label: `Swapping to ${swapOutSymbol}`,
      doneLabel: `Swapped to ${swapOutSymbol}`,
      failedLabel: "Swap failed",
      network,
      request: () => ({
        to: aggregator,
        data: encodeFunctionData({
          abi: aggregatorAbi,
          functionName: "swapWithBestRoute",
          // The deadline counts from the moment the transaction is built, so a retry gets a fresh one.
          args: [swapIn, swapOut, amountIn, minOut, BigInt(Math.floor(Date.now() / 1000) + SWAP_DEADLINE_SECONDS)],
        }),
      }),
      output: (sent) => {
        const decoded = decodeSwapReceived(sent.receipt.logs, { aggregator, owner, tokenOut: swapOut })
        received = decoded ? decoded.amountOut : null
        const output: SwapStepOutput & { priceImpactBps: number | null } = {
          amountOut: decoded ? fromUnits(decoded.amountOut, tokenOut.decimals) : null,
          priceImpactBps: decoded?.priceImpactBps ?? null,
        }
        return output
      },
    }),
  )

  if (unwrapAfter) {
    steps.push(
      unwrapStep(ctx, {
        network,
        // The real amount comes from the swap step. Without the event, the minimum the swap guaranteed is the safe amount.
        amount: () => received ?? minOut,
        amountText: formatAmount(params.quote.amountOut, { maxDecimals: 6 }),
      }),
    )
  }

  // Paying with MON: the amount, the wrap, the approval, the swap and any unwrap all come out of one balance.
  if (nativeIn) await assertNativeCoversFees(ctx, network, owner, amountIn, steps)

  return makePlan({
    kind: "swap",
    title: `Swapping ${amountText} ${tokenIn.symbol} for ${tokenOut.symbol}`,
    steps,
    meta: {
      quote: params.quote,
      txCount: steps.length,
      approvalMode: APPROVAL_MODE,
      nativeOut: NATIVE_OUT,
      /** The token the wallet holds when the plan ends. "WMON" when the user pays for MON and `NATIVE_OUT` is "wmon". */
      receives: nativeOut && !unwrapAfter ? "WMON" : tokenOut.symbol,
    },
  })
}
