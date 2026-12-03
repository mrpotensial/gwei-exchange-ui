/**
 * Lend math: health factor, projected health factor for a form amount, and the limits of each action.
 * Pure functions on numbers. No fetch, no React. Aave v3.0 rules (design-v2/build/ctx/APP-MAP-06-08.md, B4 and B6).
 *
 *   liq    = sum(supplied x price x liquidation threshold) over reserves with the collateral switch on
 *   debt   = sum(borrowed x price)
 *   HF     = liq / debt                      (`null` with no debt: "No debt")
 *   power  = sum(supplied x price x ltv)     (borrow power, collateral on)
 *   canBorrow = max(0, power - debt)
 *
 * Projected health factor for an action on one reserve:
 *   supply    (liq + amt x price x LT) / debt        only when the collateral switch of that reserve is on
 *   withdraw  (liq - amt x price x LT) / debt        only when the collateral switch of that reserve is on
 *   borrow    liq / (debt + amt x price)
 *   repay     liq / (debt - min(amt, borrowed) x price)
 *
 * The lend section (UI) owns the block labels and the banner. This file only answers numbers.
 * The pool rejects a borrow or a withdraw that takes the health factor to 1.00 or below, so the limits stop short of it.
 * The withdraw limit keeps a margin (`WITHDRAW_MARGIN`): the amount at health factor exactly 1.00 is liquidatable after one
 * block of interest, and the adapter's Max (`live/lend.writes.ts`, `maxSafeWithdraw`) sends the same 99%.
 */

/** Share of the health-factor-1.00 amount a withdraw may take. Must equal the margin in `maxSafeWithdraw` (99 / 100). */
export const WITHDRAW_MARGIN = 0.99

export type LendActionKind = "supply" | "withdraw" | "borrow" | "repay"

export interface LendMathReserve {
  symbol: string
  /** USD per token. The live oracle price. */
  priceUsd: number
  /** Percent, for example 80. */
  liquidationThreshold: number
  /** Percent, for example 75. */
  ltv: number
  /** Tokens. */
  supplied: number
  /** Tokens. */
  borrowed: number
  /** The "Use as collateral" switch. `unavailable` counts as on only when `supplied` is above zero and the pool reports collateral. */
  collateral: boolean
}

export interface LendTotals {
  /** USD value of the collateral switched on. */
  collateralUsd: number
  /** Liquidation value: collateral times its liquidation threshold. */
  liquidationUsd: number
  debtUsd: number
  /** Borrow power: collateral times its max LTV. */
  borrowPowerUsd: number
  canBorrowUsd: number
  /** `null` means no debt. */
  healthFactor: number | null
}

export function deriveTotals(reserves: readonly LendMathReserve[]): LendTotals {
  let collateralUsd = 0
  let liquidationUsd = 0
  let borrowPowerUsd = 0
  let debtUsd = 0
  for (const r of reserves) {
    const supplyUsd = r.supplied * r.priceUsd
    if (r.collateral) {
      collateralUsd += supplyUsd
      liquidationUsd += (supplyUsd * r.liquidationThreshold) / 100
      borrowPowerUsd += (supplyUsd * r.ltv) / 100
    }
    debtUsd += r.borrowed * r.priceUsd
  }
  return {
    collateralUsd,
    liquidationUsd,
    debtUsd,
    borrowPowerUsd,
    canBorrowUsd: Math.max(0, borrowPowerUsd - debtUsd),
    healthFactor: debtUsd > 0 ? liquidationUsd / debtUsd : null,
  }
}

function find(reserves: readonly LendMathReserve[], symbol: string): LendMathReserve | undefined {
  const s = symbol.toLowerCase()
  return reserves.find((r) => r.symbol.toLowerCase() === s)
}

export interface ProjectionInput {
  action: LendActionKind
  symbol: string
  /** Tokens. An empty or zero amount returns the current health factor. */
  amount: number
}

/**
 * Health factor after the action. `null` means no debt after the action. `Infinity` never leaves this function.
 * The result is the raw ratio: round to 2 decimals in the UI before it picks a tier.
 */
export function projectHealthFactor(reserves: readonly LendMathReserve[], input: ProjectionInput): number | null {
  const now = deriveTotals(reserves)
  const reserve = find(reserves, input.symbol)
  const amount = Number.isFinite(input.amount) && input.amount > 0 ? input.amount : 0
  if (!reserve || amount === 0) return now.healthFactor

  const valueUsd = amount * reserve.priceUsd
  const lt = reserve.liquidationThreshold / 100

  switch (input.action) {
    case "supply": {
      // Aave v3 switches the collateral flag on at the first supply of a reserve.
      if (!reserve.collateral && reserve.supplied > 0) return now.healthFactor
      return now.debtUsd > 0 ? (now.liquidationUsd + valueUsd * lt) / now.debtUsd : null
    }
    case "withdraw": {
      if (!reserve.collateral) return now.healthFactor
      return now.debtUsd > 0 ? (now.liquidationUsd - valueUsd * lt) / now.debtUsd : null
    }
    case "borrow": {
      const debt = now.debtUsd + valueUsd
      return debt > 0 ? now.liquidationUsd / debt : null
    }
    case "repay": {
      const repaid = Math.min(amount, reserve.borrowed) * reserve.priceUsd
      const debt = Math.max(0, now.debtUsd - repaid)
      return debt > 0 ? now.liquidationUsd / debt : null
    }
  }
}

/**
 * The most the user can withdraw of a reserve, in tokens: `min(health limit, available liquidity)`.
 * Health limit with no debt: everything supplied. With debt and collateral on: `WITHDRAW_MARGIN` of the amount that takes the
 * health factor to 1.00 (`min(supplied, 0.99 x (liq - debt) / (price x LT))`), so the limit and a typed amount at the limit stay
 * above 1.00. The pool pays out only the cash it holds, so `limitedBy` says which one binds ("Only 13,200.00 tUSDC2 available").
 * The caller must send this exact amount, never `maxUint256`, when it is capped.
 */
export function maxWithdraw(
  reserves: readonly LendMathReserve[],
  symbol: string,
  availableLiquidity: number,
): { amount: number; capped: boolean; limitedBy: "health" | "liquidity" } {
  const reserve = find(reserves, symbol)
  if (!reserve) return { amount: 0, capped: false, limitedBy: "health" }
  const now = deriveTotals(reserves)
  let byHealth = reserve.supplied
  if (now.debtUsd > 0 && reserve.collateral) {
    const lt = reserve.liquidationThreshold / 100
    const room = (WITHDRAW_MARGIN * (now.liquidationUsd - now.debtUsd)) / (reserve.priceUsd * lt)
    byHealth = Math.max(0, Math.min(reserve.supplied, room))
  }
  if (availableLiquidity < byHealth) return { amount: Math.max(0, availableLiquidity), capped: true, limitedBy: "liquidity" }
  return { amount: byHealth, capped: byHealth < reserve.supplied, limitedBy: "health" }
}

/**
 * The most the user can borrow of a reserve, in tokens: `min(canBorrow in tokens, available liquidity)`.
 * `limitedBy` says which one binds ("Only 13,200.00 tUSDC2 available" when liquidity is the limit).
 */
export function maxBorrow(
  reserves: readonly LendMathReserve[],
  symbol: string,
  availableLiquidity: number,
): { amount: number; limitedBy: "collateral" | "liquidity" } {
  const reserve = find(reserves, symbol)
  if (!reserve || reserve.priceUsd <= 0) return { amount: 0, limitedBy: "collateral" }
  const now = deriveTotals(reserves)
  const byCollateral = now.canBorrowUsd / reserve.priceUsd
  if (availableLiquidity < byCollateral) return { amount: Math.max(0, availableLiquidity), limitedBy: "liquidity" }
  return { amount: byCollateral, limitedBy: "collateral" }
}

/**
 * Repay Max: `min(debt, wallet balance)`. `sendMax` is true only when the wallet covers the whole debt, so the adapter may send
 * `maxUint256`. Otherwise it sends the exact wallet amount.
 */
export function maxRepay(reserves: readonly LendMathReserve[], symbol: string, walletBalance: number): { amount: number; sendMax: boolean } {
  const reserve = find(reserves, symbol)
  if (!reserve) return { amount: 0, sendMax: false }
  const amount = Math.min(reserve.borrowed, walletBalance)
  return { amount, sendMax: reserve.borrowed > 0 && walletBalance >= reserve.borrowed }
}
