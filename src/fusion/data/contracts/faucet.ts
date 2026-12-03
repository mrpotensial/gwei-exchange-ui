/**
 * `faucet` service: test tokens. Hidden when `NEXT_PUBLIC_FAUCET_ENABLED=false` (the registry then sets the mode to "off").
 *
 * Test tokens are on Monad Mainnet (chain 143), also when the network chip says Testnet. Each claim is an on-chain `mint` transaction that
 * needs MON for gas. `mint` is permissionless and has no cap on chain, so the client keeps a per-claim cooldown.
 * Live source: `src/hooks/useFaucet.ts`, `src/config/faucet.ts`. It bypasses `/api/rpc` today. The v2 adapter uses `ctx.rpcFor("mainnet")`.
 */
import { z } from "zod"

import type { Address } from "../types"
import { addressSchema, decimalSchema } from "../types"
import type { TxPlan } from "../steps"
import type { ServiceFactory } from "./context"

export const faucetRowSchema = z.object({
  symbol: z.string(),
  name: z.string(),
  address: addressSchema,
  decimals: z.number().int(),
  logoUrl: z.string().nullable(),
  category: z.enum(["stablecoin", "crypto"]),
  /** Tokens for one claim: "Claim 1,000 tUSDC2". */
  claimAmount: decimalSchema,
  /** `null` keeps the placeholder `[0.00]`. */
  balance: decimalSchema.nullable(),
  /** `null` keeps the placeholder `[≈ $0]`. */
  usd: decimalSchema.nullable(),
  /** ms. The client cooldown ends then. `null` when the token can be claimed now. */
  nextClaimAt: z.number().nullable(),
})
export type FaucetRow = z.infer<typeof faucetRowSchema>

export const faucetGasStateSchema = z.object({
  /** `false` shows "Needs MON for gas" (desktop) and "Needs MON" (mobile), and the `noGas` banner. */
  hasGas: z.boolean(),
  /** MON balance. */
  nativeBalance: decimalSchema,
})
export type FaucetGasState = z.infer<typeof faucetGasStateSchema>

export interface FaucetService {
  /**
   * The token cards with the wallet balances.
   * Live source: `FAUCET_TOKENS` (`src/config/faucet.ts`) and `balanceOf` on chain 143. USD is always `null` in live mode (the token cards show no value without a price source); the mock `funded` scenario keeps its values.
   * Errors: `unauthenticated`, `unavailable`, `network`.
   */
  listTokens(address: Address): Promise<FaucetRow[]>

  /** Native MON balance for the `noGas` state. Live source: `getBalance` on chain 143. */
  getGasState(address: Address): Promise<FaucetGasState>

  /**
   * Claim plan: one step `mint` (output `MintStepOutput`). Labels "Claiming tUSDC2", "Claimed tUSDC2", "Claim failed".
   * Live source: `mint(to, amount)` signed with the session key (`useFaucet.ts`), checked with `receipt.status`.
   * Errors: `insufficient_gas` ("Not enough MON for the network fee."), `rate_limited` (cooldown), `user_rejected`, `reverted`, `unauthenticated`.
   * Rewrite viem errors in plain words.
   */
  planClaim(params: { symbol: string }): Promise<TxPlan>
}

export type FaucetServiceFactory = ServiceFactory<FaucetService>
/** The write methods. `live/faucet.writes.ts` exports `createFaucetWrites(ctx)`. The live adapter spreads it in. */
export type FaucetWrites = Pick<FaucetService, "planClaim">
