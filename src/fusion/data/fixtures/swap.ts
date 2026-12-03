/**
 * Mock swap fixtures. Mock mode only.
 *
 * Board numbers (T-Buy-1-Ready, T-OrderStates):
 * - Buy: 100 USDC gives 2,903.70 WMON, so 1 USDC gives 29.037 WMON. 500 USDC gives 14,518.50 WMON.
 * - Sell: 1,000 WMON gives 34.23 USDC, so 1 WMON gives 0.03423 USDC. Mid price 0.034336, half spread 0.3 percent.
 * - Min received at 0.5 percent slippage: 2,889.18 WMON.
 * - Price impact "< 0.01%" at 100 USDC and "0.02%" at 500 USDC.
 * - High impact: 140 USDC gives 3,949.68 WMON, impact 2.84 percent. Over max: 300 USDC gives 8,153.60 WMON, impact 6.40 percent.
 * - Network fee 0.0021 MON for each transaction (1 tx 0.0021, 2 tx 0.0042, 3 tx 0.0063).
 * - Route "USDC → WMON" split Capricorn 60 and Uniswap V3 40.
 *
 * `QuoteRate.rate` is OUT PER 1 IN, as the contract says. For a buy that is 29.037 (the ticket shows its inverse, 0.034439 USDC per WMON).
 */
import { getDexAggregatorAddress } from "../../lib/constants"
import type { Address } from "../types"
import { divDecimal, mulDecimal, truncateDecimal } from "../live/swap.math"

export const MOCK_FEE_PER_TX = "0.0021"
export const MOCK_ESTIMATED_GAS = "200000"
export const MOCK_AGGREGATOR: Address = getDexAggregatorAddress("monad-mainnet").toLowerCase() as Address

export const MOCK_VENUES: ReadonlyArray<{ label: string; percent: number }> = [
  { label: "Capricorn", percent: 60 },
  { label: "Uniswap V3", percent: 40 },
]

/** Out per 1 in on the boards. Keys are `IN>OUT` with MON written as WMON. */
export const BOARD_RATES: Readonly<Record<string, string>> = { "USDC>WMON": "29.037", "WMON>USDC": "0.03423" }

/** Rates of the two impact scenarios, for the board pay amounts (140 and 300 USDC). */
export const IMPACT_RATES: Readonly<Record<"highimpact" | "overmax", Record<string, string>>> = {
  highimpact: { "USDC>WMON": "28.212" },
  overmax: { "USDC>WMON": "27.1786667" },
}

export const IMPACT_BPS: Readonly<Record<"highimpact" | "overmax", number>> = { highimpact: 284, overmax: 640 }

/** Half spread of the generic rate: 0.3 percent. */
const GENERIC_FACTOR = "0.997"

/** Generic rate for a pair that is not on a board: USD price of in over USD price of out, minus the spread. `null` without both prices. */
export function genericRate(priceIn: string | null, priceOut: string | null): string | null {
  if (!priceIn || !priceOut) return null
  const ratio = divDecimal(priceIn, priceOut, 18)
  if (ratio === null) return null
  const rate = truncateDecimal(mulDecimal(ratio, GENERIC_FACTOR), 12)
  return rate === "0" ? null : rate
}

/**
 * Mock impact in basis points: 1 bp for each $250 of notional value. 100 USDC gives 0 ("< 0.01%"), 500 USDC gives 2 ("0.02%").
 * The notional value is `amount * price`, as numbers: it is a mock model, not money.
 */
export function mockImpactBps(amountIn: string, priceInUsd: string | null): number {
  const usd = Number(amountIn) * Number(priceInUsd ?? 0)
  if (!Number.isFinite(usd) || usd <= 0) return 0
  return Math.min(10_000, Math.round(usd / 250))
}
