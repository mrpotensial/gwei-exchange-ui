/**
 * Live portfolio writes: `portfolio.planWithdraw()` (Withdraw from the wallet).
 * Contract: ../contracts/portfolio.ts (`PortfolioWrites`).
 *
 * One step `transfer`: a native MON transfer from the active wallet. An ERC-20 transfer is also built: pass `token` (an address)
 * in the params. The contract has no `token` field yet, so the Withdraw dialog sends MON only.
 * It signs with `ctx.signTransaction` (Turnkey session key) and sends through `/api/rpc`.
 * It never uses `@turnkey/viem createAccount` with the parent org id (`src/lib/web3.ts:123`).
 * The recipient is never prefilled and never defaulted.
 */
import { formatAmount } from "../../lib/format"
import { toUnits } from "../chain/amounts"
import { assertBalance, readBalance, transferRequest } from "../chain/erc20"
import { estimateTxFee } from "../chain/gas"
import { requireActiveAddress, requireNetworkFeature } from "../chain/network"
import { isNativeAddress, readTokenMeta } from "../chain/tokens"
import { chainStep } from "../chain/tx"
import type { AdapterContext, PortfolioWrites, WithdrawParams } from "../contracts"
import { makePlan, type TxPlan, type TxRequest } from "../steps"
import { ServiceError, isAddress, sameAddress, type Address } from "../types"

const ZERO = BigInt(0)
const NATIVE: Address = "0x0000000000000000000000000000000000000000"

export type WithdrawPlanParams = WithdrawParams & {
  /** An ERC-20 to send. Missing or the zero address means native MON. */
  token?: Address
}

export function createPortfolioWrites(ctx: AdapterContext): PortfolioWrites {
  return { planWithdraw: (params: WithdrawPlanParams) => planWithdraw(ctx, params) }
}

async function planWithdraw(ctx: AdapterContext, params: WithdrawPlanParams): Promise<TxPlan> {
  const network = ctx.getNetwork()
  requireNetworkFeature(network, "wallet")
  const owner = requireActiveAddress(ctx)

  if (!isAddress(params.to) || sameAddress(params.to, NATIVE)) throw new ServiceError("invalid_input", "Enter a valid address.", { retryable: false })
  const to: Address = params.to
  const tokenAddress: Address = params.token && isAddress(params.token) ? params.token : NATIVE
  const meta = await readTokenMeta(ctx, network, tokenAddress)
  const amount = toUnits(params.amount, meta.decimals)
  if (amount <= ZERO) throw new ServiceError("invalid_input", "Enter an amount.", { retryable: false })
  const amountText = formatAmount(params.amount, { maxDecimals: 6 })

  const request: TxRequest = isNativeAddress(tokenAddress) ? { to, value: amount } : transferRequest(tokenAddress, to, amount)

  // Pre-checks. Nothing is signed when the wallet cannot pay.
  const fee = await estimateTxFee(ctx, { from: owner, to: request.to, data: request.data, value: request.value }, network)
  if (meta.isNative) {
    const balance = await readBalance(ctx, network, NATIVE, owner)
    if (balance < amount) throw new ServiceError("insufficient_balance", "The wallet holds less than this amount.", { retryable: false })
    if (fee && balance < amount + fee.feeWei) throw new ServiceError("insufficient_balance", "The amount plus the network fee is more than the wallet holds.", { retryable: false })
  } else {
    await assertBalance(ctx, network, tokenAddress, owner, amount)
    const native = await readBalance(ctx, network, NATIVE, owner)
    if (fee && native < fee.feeWei) throw new ServiceError("insufficient_gas", "Not enough MON for the network fee.", { retryable: false })
  }

  const step = chainStep(ctx, {
    id: "transfer",
    kind: "transfer",
    label: `Withdrawing ${amountText} ${meta.symbol}`,
    doneLabel: `Withdrew ${amountText} ${meta.symbol}`,
    failedLabel: "Withdrawal failed",
    network,
    request: () => request,
  })

  return makePlan({
    kind: "withdraw",
    title: `Withdrawing ${amountText} ${meta.symbol}`,
    steps: [step],
    meta: { to, amount: params.amount, symbol: meta.symbol, fee: fee?.fee ?? null, txCount: 1 },
  })
}
