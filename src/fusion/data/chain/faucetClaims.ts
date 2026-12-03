/**
 * Faucet claim cooldown, kept on the device. `mint` has no cap on chain, so the client rate limits each token.
 * `planClaim` (`live/faucet.writes.ts`) records a claim when its transaction confirms and refuses a claim during the cooldown.
 * The faucet read adapter uses `readNextClaimAt` for `FaucetRow.nextClaimAt`.
 */
import type { Address } from "../types"

/** Time between two claims of the same token by the same wallet. */
export const FAUCET_COOLDOWN_MS = 60_000

const KEY = "fusion:faucet-claims"

type Claims = Record<string, number>

function read(): Claims {
  try {
    if (typeof window === "undefined") return {}
    const raw = window.localStorage.getItem(KEY)
    const parsed: unknown = raw ? JSON.parse(raw) : {}
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as Claims) : {}
  } catch {
    return {}
  }
}

const slot = (address: Address, symbol: string) => `${address.toLowerCase()}:${symbol.toLowerCase()}`

/** ms when the wallet can claim this token again. `null` when it can claim now. */
export function readNextClaimAt(address: Address, symbol: string, now = Date.now()): number | null {
  const last = read()[slot(address, symbol)]
  if (typeof last !== "number") return null
  const next = last + FAUCET_COOLDOWN_MS
  return next > now ? next : null
}

export function recordClaim(address: Address, symbol: string, at = Date.now()): void {
  try {
    if (typeof window === "undefined") return
    const claims = read()
    // Keep the store small: drop claims whose cooldown is over.
    for (const [k, v] of Object.entries(claims)) if (typeof v !== "number" || v + FAUCET_COOLDOWN_MS <= at) delete claims[k]
    claims[slot(address, symbol)] = at
    window.localStorage.setItem(KEY, JSON.stringify(claims))
  } catch {
    /* storage blocked: the cooldown is not kept */
  }
}
