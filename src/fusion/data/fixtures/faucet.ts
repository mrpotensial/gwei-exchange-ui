/**
 * Faucet fixtures. Mock mode only. Live mode never reads this file.
 * Token list and prices: `FAUCET_TOKENS` (src/config/faucet.ts), the same list as design-v2/brief/gwei-v2-data.json `faucet_testnet`.
 * Boards: G-Faucet (default, funded, noGas, claimError).
 */

/** Scenario `funded`: the balances on G-Faucet. Tokens in tokens. */
export const FAUCET_FUNDED_BALANCES: Record<string, string> = {
  tWMON2: "1000",
  tUSDC2: "1000",
  tUSDT: "0",
  tDAI: "0",
  tWBTC: "0.1",
  tWETH: "0",
}

/** MON in the mock wallet when the wallet has gas. The same wallet as the portfolio mock. */
export const FAUCET_MOCK_MON = "2480"

/** Scenario `cooldown`: this token waits, for this long. */
export const FAUCET_COOLDOWN_SYMBOL = "tUSDC2"
export const FAUCET_COOLDOWN_MS = 60_000
