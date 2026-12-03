/**
 * Live faucet writes: `faucet.planClaim()`.
 * Contract: ../contracts/faucet.ts (`FaucetWrites`).
 *
 * One step `mint`: `mint(wallet, claimAmount)` on the test token (`MockERC20`, anyone can call it). Test tokens are on Monad Mainnet
 * (chain 143), so the claim always runs on Mainnet, also when the network chip says Testnet.
 * `mint` has no cap on chain: the client keeps a cooldown per wallet and token (`chain/faucetClaims.ts`).
 */
import { encodeFunctionData } from "viem"

import { FAUCET_TOKENS, MINTABLE_ERC20_ABI } from "../../lib/constants"
import { formatAmount } from "../../lib/format"
import { toUnits } from "../chain/amounts"
import { readBalance } from "../chain/erc20"
import { recordClaim, readNextClaimAt } from "../chain/faucetClaims"
import { CONTRACT_NETWORK, requireActiveAddress } from "../chain/network"
import { chainStep } from "../chain/tx"
import type { AdapterContext, FaucetWrites } from "../contracts"
import { makePlan, type MintStepOutput, type TxPlan } from "../steps"
import { ServiceError, type Address } from "../types"

const ZERO = BigInt(0)

export function createFaucetWrites(ctx: AdapterContext): FaucetWrites {
  return { planClaim: (params) => planClaim(ctx, params) }
}

async function planClaim(ctx: AdapterContext, params: { symbol: string }): Promise<TxPlan> {
  const owner: Address = requireActiveAddress(ctx)
  const token = FAUCET_TOKENS.find((t) => t.symbol.toLowerCase() === String(params.symbol).toLowerCase())
  if (!token) throw new ServiceError("invalid_input", `${params.symbol} is not a test token.`, { retryable: false })

  const nextClaimAt = readNextClaimAt(owner, token.symbol)
  if (nextClaimAt !== null) throw new ServiceError("rate_limited", "Wait before you claim this token again.", { retryable: false, detail: { nextClaimAt } })

  // A claim needs MON for the network fee. Check it first, so the user sees "Not enough MON" and nothing is signed.
  let native = ZERO
  try {
    native = await readBalance(ctx, CONTRACT_NETWORK, "0x0000000000000000000000000000000000000000", owner)
  } catch {
    native = BigInt(1) // The balance read failed. Let the transaction path report a real gas error.
  }
  if (native === ZERO) throw new ServiceError("insufficient_gas", "Not enough MON for the network fee.", { retryable: false })

  const amount = toUnits(token.mintAmount, token.decimals)
  const amountText = formatAmount(token.mintAmount, { maxDecimals: 6 })

  const step = chainStep(ctx, {
    id: "mint",
    kind: "mint",
    label: `Claiming ${token.symbol}`,
    doneLabel: `Claimed ${token.symbol}`,
    failedLabel: "Claim failed",
    network: CONTRACT_NETWORK,
    request: () => ({
      to: token.address,
      data: encodeFunctionData({ abi: MINTABLE_ERC20_ABI, functionName: "mint", args: [owner, amount] }),
    }),
    output: () => {
      recordClaim(owner, token.symbol)
      const output: MintStepOutput = { symbol: token.symbol, amount: token.mintAmount }
      return output
    },
  })

  return makePlan({
    kind: "faucet",
    title: `Claiming ${amountText} ${token.symbol}`,
    steps: [step],
    meta: { symbol: token.symbol, amount: token.mintAmount, txCount: 1 },
  })
}
