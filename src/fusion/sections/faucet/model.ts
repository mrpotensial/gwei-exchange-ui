/**
 * Faucet model: grouping, order and the copy of a card. Pure functions, no React.
 * Boards: G-Faucet, N-Account-Faucet-Mobile. Contract: src/fusion/data/contracts/faucet.ts.
 */
import type { FaucetRow } from "@/fusion/data"
import { FAUCET_TOKENS } from "@/fusion/lib/constants"
import { formatAmount, formatUsd, isZero, MISSING } from "@/fusion/lib/format"

/** The order on the boards. A token that is not listed here goes to the end of its group. */
const ORDER = ["tUSDC2", "tUSDT", "tDAI", "tWMON2", "tWBTC", "tWETH"] as const

function rank(symbol: string): number {
  const i = (ORDER as readonly string[]).indexOf(symbol)
  return i < 0 ? ORDER.length : i
}

export interface FaucetGroups {
  stable: FaucetRow[]
  crypto: FaucetRow[]
}

/** "Stablecoins" and "Crypto", each in the board order. */
export function groupRows(rows: readonly FaucetRow[]): FaucetGroups {
  const sorted = [...rows].sort((a, b) => rank(a.symbol) - rank(b.symbol))
  return { stable: sorted.filter((r) => r.category === "stablecoin"), crypto: sorted.filter((r) => r.category === "crypto") }
}

/** "3 tokens", "1 token". */
export function countText(n: number): string {
  return `${n} ${n === 1 ? "token" : "tokens"}`
}

/** The letter tile: "tUSDC2" gives "U", "tWMON2" gives "W". */
export function letterOf(symbol: string): string {
  const s = symbol.replace(/^t/, "")
  return (s[0] ?? symbol[0] ?? "?").toUpperCase()
}

/** Tokens for one claim: "1,000", "0.1". */
export function amountText(row: Pick<FaucetRow, "claimAmount">): string {
  return formatAmount(row.claimAmount, { maxDecimals: 4 })
}

/** Desktop "Claim 1,000 tUSDC2". Mobile "Claim 1,000". */
export function claimLabel(row: FaucetRow, withSymbol: boolean): string {
  return withSymbol ? `Claim ${amountText(row)} ${row.symbol}` : `Claim ${amountText(row)}`
}

/** "1,000.00". A zero balance is always "0.00". A token that is claimed in fractions ("0.1 tWBTC") shows one decimal at least: "0.1". `null` (no wallet read) shows the dash. */
export function balanceText(row: FaucetRow): string {
  if (row.balance === null) return MISSING
  if (isZero(row.balance)) return "0.00"
  const min = Number(row.claimAmount) < 1 ? 1 : 2
  return formatAmount(row.balance, { minDecimals: min, maxDecimals: 4, showTiny: true })
}

/** Shown under a real balance when the token has no price. Test tokens have no market value. */
export const NO_VALUE_TEXT = "No market value"

/** "≈ $1,000". With no balance read the dash shows. With a real balance and no price: "No market value". */
export function usdText(row: FaucetRow): string {
  if (row.usd === null) return row.balance === null ? MISSING : NO_VALUE_TEXT
  return `≈ ${formatUsd(row.usd, { decimals: 0 })}`
}

/** A balance that is missing or zero reads grey. */
export function balanceIsDim(row: FaucetRow): boolean {
  return row.balance === null || isZero(row.balance)
}

/** MON in the wallet for the no-gas banner: "0.00". */
export function monText(native: string | undefined): string {
  if (native === undefined) return "0.00"
  return formatAmount(native, { minDecimals: 2, maxDecimals: 4 })
}

/** Seconds left to "0:42". */
export function countdownText(ms: number): string {
  const s = Math.max(1, Math.ceil(ms / 1000))
  const m = Math.floor(s / 60)
  return `${m}:${String(s % 60).padStart(2, "0")}`
}

/** The reason shown in a failed claim toast. */
export function reasonFor(code: string): string {
  switch (code) {
    case "insufficient_gas":
      return "Not enough MON for gas."
    case "rate_limited":
      return "Wait before you claim again."
    case "user_rejected":
      return "You cancelled it."
    case "reverted":
      return "It reverted."
    case "unauthenticated":
      return "Log in first."
    case "network":
    case "timeout":
    case "unavailable":
      return "The network is slow."
    default:
      return "Something went wrong. Try again in a moment."
  }
}

/** "0.1 tWBTC was not claimed. It reverted." */
export function failedLine(row: Pick<FaucetRow, "claimAmount" | "symbol"> | { symbol: string; amount: string }, reason: string): string {
  const amount = "amount" in row ? row.amount : row.claimAmount
  return `${formatAmount(amount, { maxDecimals: 4 })} ${row.symbol} was not claimed. ${reason}`
}

/** The six cards before the first wallet read: the static token list with no balance. The balance shows skeletons then. */
export function staticRows(): FaucetRow[] {
  return FAUCET_TOKENS.map((t) => ({
    symbol: t.symbol,
    name: t.name,
    address: t.address,
    decimals: t.decimals,
    logoUrl: null,
    category: t.category,
    claimAmount: t.mintAmount,
    balance: null,
    usd: null,
    nextClaimAt: null,
  }))
}
