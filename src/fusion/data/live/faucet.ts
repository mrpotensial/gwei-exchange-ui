/**
 * Live faucet adapter, the read methods. Contract: ../contracts/faucet.ts.
 * The write method (`planClaim`) lives in ./faucet.writes.ts and is spread in at the end.
 *
 * Test tokens live on Monad Mainnet (chain 143), also when the network chip says Testnet. Reads use `ctx.rpcFor("mainnet")`.
 * - `listTokens`: `FAUCET_TOKENS` (src/config/faucet.ts) and one `balanceOf` multicall. USD is balance times the static config price
 *   (the test tokens have no market price). A balance that cannot be read is `null` (the board placeholder `[0.00]`), never 0.
 * - `getGasState`: native MON balance on chain 143. `hasGas` is true when the balance covers one mint at the current gas price.
 *   When the gas price is not available the rule is "any MON at all".
 * - Cooldown: `nextClaimAt` comes from the device cooldown (`chain/faucetClaims.ts`). `planClaim` records it when the claim confirms.
 *
 * Whether the faucet shows at all is decided by `isEnabled("faucet")` (the registry maps `NEXT_PUBLIC_FAUCET_ENABLED=false` to mode off)
 * and by `NETWORK_FEATURES` for the network chip: see `useFaucetAvailability` in hooks/faucet.ts.
 */
import { erc20Abi, formatEther, parseGwei, type ContractFunctionParameters } from "viem"

import { FAUCET_TOKENS } from "../../lib/constants"
import { faucetGasStateSchema, faucetRowSchema, type AdapterContext, type FaucetGasState, type FaucetRow, type FaucetService } from "../contracts"
import { unitsToDec } from "../decimal-math"
import { ServiceError, isAddress, isServiceError, parseResponse, type Address } from "../types"
import { readNextClaimAt } from "../chain/faucetClaims"
import { readGasEstimate } from "./_gas"
import { createFaucetWrites } from "./faucet.writes"

/** Gas limit that a `mint` call needs, with headroom. Used only to decide "Needs MON for gas". */
const MINT_GAS = BigInt(80_000)

type McResult = { status: "success"; result: unknown } | { status: "failure"; error: Error }

function failure(source: string, error: unknown): ServiceError {
  if (isServiceError(error)) return error
  const message = error instanceof Error ? error.message : String(error)
  return new ServiceError("unavailable", `${source} failed: ${message}`, { cause: error })
}

export function createLiveFaucetService(ctx: AdapterContext): FaucetService {
  async function listTokens(address: Address): Promise<FaucetRow[]> {
    if (!isAddress(address)) throw new ServiceError("unauthenticated", "Log in to see your test tokens.")
    let results: McResult[] | null = null
    try {
      results = (await ctx.rpcFor("mainnet").multicall({
        contracts: FAUCET_TOKENS.map((t): ContractFunctionParameters => ({ address: t.address, abi: erc20Abi, functionName: "balanceOf", args: [address] })),
        allowFailure: true,
      })) as McResult[]
    } catch {
      results = null
    }
    if (results === null) {
      // Not one read worked: the RPC is down, so the page cannot say anything about balances. Fail the call.
      throw new ServiceError("unavailable", "The test token balances could not be read.", { retryable: true })
    }
    const now = Date.now()
    return FAUCET_TOKENS.map((t, i) => {
      const r = results?.[i]
      const raw = r && r.status === "success" && typeof r.result === "bigint" ? r.result : null
      const balance = raw === null ? null : unitsToDec(raw, t.decimals)
      return parseResponse(
        faucetRowSchema,
        {
          symbol: t.symbol,
          name: t.name,
          address: t.address,
          decimals: t.decimals,
          logoUrl: t.logoUrl,
          category: t.category,
          claimAmount: t.mintAmount,
          balance,
          // The test tokens have no market value, so live mode gives no USD value (the board placeholder shows).
          usd: null,
          nextClaimAt: readNextClaimAt(address, t.symbol, now),
        },
        "faucet.listTokens",
      )
    })
  }

  async function getGasState(address: Address): Promise<FaucetGasState> {
    if (!isAddress(address)) throw new ServiceError("unauthenticated", "Log in to see your gas balance.")
    let balance: bigint
    try {
      balance = await ctx.rpcFor("mainnet").getBalance({ address })
    } catch (error) {
      throw failure("faucet.getGasState", error)
    }
    const estimate = await readGasEstimate(ctx, "mainnet")
    const need = estimate ? parseGwei(estimate.gasPrice) * MINT_GAS : BigInt(1)
    return parseResponse(faucetGasStateSchema, { hasGas: balance >= need, nativeBalance: formatEther(balance) }, "faucet.getGasState")
  }

  const reads: Omit<FaucetService, keyof ReturnType<typeof createFaucetWrites>> = {
    listTokens: (address) => listTokens(address).catch((e: unknown) => Promise.reject(failure("faucet.listTokens", e))),
    getGasState,
  }

  return { ...reads, ...createFaucetWrites(ctx) }
}
