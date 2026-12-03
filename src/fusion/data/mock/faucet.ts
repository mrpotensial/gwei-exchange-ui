/**
 * Mock faucet adapter. Contract: ../contracts/faucet.ts. Scenarios: design-v2/build/ctx/SERVICE-CATALOGUE.md, section "faucet".
 *
 * Data scenarios (combine with `+` and a transaction scenario):
 *   default (6 tokens, balances null so the board placeholders show, gas available), funded, noGas, claimError, cooldown, loading, error.
 * `claimError` is the default data with every claim ending in a reverted transaction (same as the transaction scenario `fail-at-mint`).
 * Transaction scenarios (the claim plan): success, fail-at-mint, error-at-mint, rejected, slow.
 * Step id: mint.
 *
 * A confirmed claim adds the claim amount to the token balance in the mock (a `null` balance counts as zero), so the page updates.
 */
import { FAUCET_TOKENS } from "../../lib/constants"
import { formatAmount } from "../../lib/format"
import type { AdapterContext, FaucetGasState, FaucetRow, FaucetService } from "../contracts"
import { mulDec, numToDec, trimDec } from "../decimal-math"
import { FAUCET_COOLDOWN_MS, FAUCET_COOLDOWN_SYMBOL, FAUCET_FUNDED_BALANCES, FAUCET_MOCK_MON } from "../fixtures/faucet"
import { makePlan, type TxPlan } from "../steps"
import { ServiceError } from "../types"
import { buildMockPlan, createMockStore, hasScenario, mockLatency, sleep } from "./_infra"

interface FaucetMockState {
  /** Symbol to balance. `null` is the placeholder `[0.00]`. */
  balances: Record<string, string | null>
  /** ms. Fixed when the state is created, so the countdown does not restart on every read. */
  cooldownUntil: number | null
}

function seed(): FaucetMockState {
  const funded = hasScenario("faucet", "funded")
  const balances: Record<string, string | null> = {}
  for (const t of FAUCET_TOKENS) balances[t.symbol] = funded ? (FAUCET_FUNDED_BALANCES[t.symbol] ?? "0") : null
  return { balances, cooldownUntil: hasScenario("faucet", "cooldown") ? Date.now() + FAUCET_COOLDOWN_MS : null }
}

function getStore() {
  return createMockStore<FaucetMockState>("faucet-mock", seed)
}

function buildRows(state: FaucetMockState): FaucetRow[] {
  const now = Date.now()
  return FAUCET_TOKENS.map((t) => {
    const balance = state.balances[t.symbol] ?? null
    return {
      symbol: t.symbol,
      name: t.name,
      address: t.address,
      decimals: t.decimals,
      // The boards use letter tiles for the test tokens.
      logoUrl: null,
      category: t.category,
      claimAmount: t.mintAmount,
      balance,
      usd: balance === null ? null : mulDec(balance, numToDec(t.priceUSD)),
      nextClaimAt: t.symbol === FAUCET_COOLDOWN_SYMBOL && state.cooldownUntil !== null && state.cooldownUntil > now ? state.cooldownUntil : null,
    }
  })
}

function claimErrorsAlways(): boolean {
  return hasScenario("faucet", "claimError")
}

export function createMockFaucetService(_ctx: AdapterContext): FaucetService {
  return {
    listTokens: (address) =>
      mockLatency("faucet", (): FaucetRow[] => {
        if (!address) throw new ServiceError("unauthenticated", "Log in to see your test tokens.")
        return buildRows(getStore().get())
      }),

    getGasState: (address) =>
      mockLatency("faucet", (): FaucetGasState => {
        if (!address) throw new ServiceError("unauthenticated", "Log in to see your gas balance.")
        return hasScenario("faucet", "noGas") ? { hasGas: false, nativeBalance: "0" } : { hasGas: true, nativeBalance: FAUCET_MOCK_MON }
      }),

    planClaim: async ({ symbol }): Promise<TxPlan> => {
      await sleep(80)
      const token = FAUCET_TOKENS.find((t) => t.symbol.toLowerCase() === symbol.toLowerCase())
      if (!token) throw new ServiceError("not_found", `Unknown test token ${symbol}.`)
      if (hasScenario("faucet", "noGas")) throw new ServiceError("insufficient_gas", "Not enough MON for the network fee.")
      const store = getStore()
      const until = store.get().cooldownUntil
      if (token.symbol === FAUCET_COOLDOWN_SYMBOL && until !== null && until > Date.now()) {
        throw new ServiceError("rate_limited", "Wait a moment before you claim this token again.", { detail: { nextClaimAt: until } })
      }
      const shown = formatAmount(token.mintAmount, { maxDecimals: 4 })
      const plan = buildMockPlan({
        service: "faucet",
        kind: "faucet",
        title: `Claiming ${shown} ${token.symbol}`,
        meta: { symbol: token.symbol, amount: token.mintAmount },
        steps: [
          {
            id: "mint",
            kind: "mint",
            label: `Claiming ${token.symbol}`,
            doneLabel: `Claimed ${token.symbol}`,
            failedLabel: "Claim failed",
            output: { symbol: token.symbol, amount: token.mintAmount },
            onConfirmed: () => {
              if (claimErrorsAlways()) return
              store.update((s) => {
                const current = s.balances[token.symbol] ?? "0"
                const next = trimDec((Number(current) + Number(token.mintAmount)).toFixed(Math.min(token.decimals, 8)))
                return { ...s, balances: { ...s.balances, [token.symbol]: next } }
              })
            },
          },
        ],
      })
      if (!claimErrorsAlways()) return plan
      // `claimError`: the transaction is mined and reverts. The mock plan runs as in a success, then the step throws the revert.
      const steps = plan.steps.map((step) => ({
        ...step,
        execute: async (io: Parameters<typeof step.execute>[0]) => {
          const result = await step.execute(io)
          throw new ServiceError("reverted", "Mock scenario: claimError", { detail: { feeSpent: "0.0021", txHash: result.txHash } })
        },
      }))
      return makePlan({ kind: plan.kind, title: plan.title, steps, meta: plan.meta })
    },
  }
}
