/**
 * Mock lend adapter. Contract: ../contracts/lend.ts. Scenarios: design-v2/build/ctx/SERVICE-CATALOGUE.md, section "lend".
 *
 * Data scenarios (combine with `+` and a transaction scenario, for example `risk+fail-at-supply`):
 *   default (supply position, example rates), loading, error (the market reads reject; the position still loads), detail-error, notfound, empty (also `new`), debt, risk, liquidatable,
 *   collateral-off (also `off`), whale, nohistory, live-rates, needsapproval (the button reads "Approve and supply ...").
 * Transaction scenarios (every plan): success, fail-at-<stepId>, error-at-<stepId>, rejected, rejected-at-<stepId>, slow.
 * Step ids: approve, supply, withdraw, borrow, repay, collateral.
 *
 * The mock keeps one state for the page life (`createMockStore("lend-mock")`). A confirmed plan changes it, so a supply shows in the
 * position and in the wallet balance without a reload.
 */
import { APPROVAL_MODE, LEND_DISPLAY_DECIMALS } from "../../lib/constants"
import { formatAmount } from "../../lib/format"
import type {
  AdapterContext,
  InterestModel,
  LendAmountParams,
  LendMarket,
  LendMarketList,
  LendMaxParams,
  LendPosition,
  LendService,
  LendWalletBalances,
  RatePoint,
  RateRange,
  ReserveBalance,
} from "../contracts"
import { numToDec } from "../decimal-math"
import {
  EXAMPLE_RATES,
  FIXTURE_POSITIONS,
  INTEREST_MODEL_POINTS,
  LEND_FIXTURE_RESERVES,
  LIVE_RATES,
  RATE_HISTORY_EXAMPLE,
  RATE_HISTORY_LIVE_7D,
  RATE_ROWS_FOR_RANGE,
  type FixtureHolding,
  type FixturePosition,
  type LendFixtureReserve,
  type PositionKey,
} from "../fixtures/lend"
import { deriveTotals, projectHealthFactor, type LendMathReserve } from "../lend-math"
import type { TxPlan } from "../steps"
import { ServiceError, sameAddress, type Address } from "../types"
import { MOCK_TIMING, buildMockPlan, createMockStore, dataParts, hasScenario, mockLatency, sleep, type MockStepSpec } from "./_infra"

// ---------------------------------------------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------------------------------------------
interface LendMockState {
  holdings: Record<string, FixtureHolding>
  wallet: Record<string, number>
  prices: Record<string, number>
  /** Symbols whose pool allowance covers the next action: set when an approve step confirms, spent by a supply or repay in "exact" mode. */
  approved: string[]
}

const SCENARIO_POSITION: Record<string, PositionKey> = {
  default: "supply",
  supply: "supply",
  debt: "debt",
  risk: "risk",
  liquidatable: "liquidatable",
  empty: "new",
  new: "new",
  "collateral-off": "off",
  off: "off",
  whale: "whale",
}

function positionKey(): PositionKey {
  for (const part of dataParts("lend")) {
    const key = SCENARIO_POSITION[part]
    if (key) return key
  }
  return "supply"
}

function seed(): LendMockState {
  const preset: FixturePosition = FIXTURE_POSITIONS[positionKey()]
  const holdings: Record<string, FixtureHolding> = {}
  for (const [symbol, h] of Object.entries(preset.holdings)) holdings[symbol] = { ...h }
  const prices: Record<string, number> = {}
  for (const r of LEND_FIXTURE_RESERVES) prices[r.symbol] = preset.prices?.[r.symbol] ?? r.priceUsd
  return { holdings, wallet: { ...preset.wallet }, prices, approved: [] }
}

function useExampleRates(): boolean {
  return !hasScenario("lend", "live-rates")
}

function ratesFor(symbol: string): { utilization: number; supplyApy: number; borrowApy: number } {
  const table = useExampleRates() ? EXAMPLE_RATES : LIVE_RATES
  return table[symbol] ?? { utilization: 0, supplyApy: 0, borrowApy: 0 }
}

function totalBorrowedUsd(reserve: LendFixtureReserve): number {
  if (useExampleRates()) return (reserve.totalSuppliedUsd * ratesFor(reserve.symbol).utilization) / 100
  return LIVE_RATES[reserve.symbol]?.totalBorrowedUsd ?? 0
}

function dp(symbol: string): number {
  return (LEND_DISPLAY_DECIMALS as Record<string, number>)[symbol] ?? LEND_DISPLAY_DECIMALS.default
}

function round(value: number, places: number): number {
  const f = 10 ** places
  return Math.round(value * f) / f
}

// ---------------------------------------------------------------------------------------------------------------
// Builders
// ---------------------------------------------------------------------------------------------------------------
function buildMarket(reserve: LendFixtureReserve, state: LendMockState): LendMarket {
  const rates = ratesFor(reserve.symbol)
  const price = state.prices[reserve.symbol] ?? reserve.priceUsd
  const borrowedUsd = totalBorrowedUsd(reserve)
  const availableUsd = Math.max(0, reserve.totalSuppliedUsd - borrowedUsd)
  return {
    symbol: reserve.symbol,
    name: reserve.name,
    address: reserve.address,
    decimals: reserve.decimals,
    logoUrl: reserve.logoUrl,
    supplyApy: rates.supplyApy,
    borrowApy: rates.borrowApy,
    totalSupplied: numToDec(round(reserve.totalSuppliedUsd, 2)),
    totalBorrowed: numToDec(round(borrowedUsd, 2)),
    utilization: rates.utilization,
    availableLiquidity: numToDec(round(price > 0 ? availableUsd / price : 0, 6)),
    priceUsd: numToDec(price),
    ltv: reserve.ltv,
    liquidationThreshold: reserve.liquidationThreshold,
    liquidationBonus: reserve.liquidationBonus,
    reserveFactor: reserve.reserveFactor,
    borrowingEnabled: reserve.borrowingEnabled,
    usageAsCollateralEnabled: reserve.usageAsCollateralEnabled,
    borrowRateType: "variable",
    aTokenAddress: reserve.aTokenAddress,
    variableDebtTokenAddress: reserve.variableDebtTokenAddress,
  }
}

function mathReserves(state: LendMockState): LendMathReserve[] {
  return LEND_FIXTURE_RESERVES.map((r) => {
    const h = state.holdings[r.symbol]
    return {
      symbol: r.symbol,
      priceUsd: state.prices[r.symbol] ?? r.priceUsd,
      liquidationThreshold: r.liquidationThreshold,
      ltv: r.ltv,
      supplied: h?.supplied ?? 0,
      borrowed: h?.borrowed ?? 0,
      collateral: h?.collateral ?? false,
    }
  })
}

function floor4(value: number): string {
  return (Math.floor(value * 10_000 + 1e-9) / 10_000).toFixed(4)
}

function buildPosition(state: LendMockState, address: Address): LendPosition {
  const totals = deriveTotals(mathReserves(state))
  let suppliedUsd = 0
  let earning = 0
  let paying = 0
  let borrowedUsd = 0
  const reserves: ReserveBalance[] = LEND_FIXTURE_RESERVES.map((r) => {
    const h = state.holdings[r.symbol] ?? { supplied: 0, borrowed: 0, collateral: false }
    const price = state.prices[r.symbol] ?? r.priceUsd
    const rates = ratesFor(r.symbol)
    const sUsd = h.supplied * price
    const bUsd = h.borrowed * price
    suppliedUsd += sUsd
    borrowedUsd += bUsd
    earning += sUsd * rates.supplyApy
    paying += bUsd * rates.borrowApy
    return {
      symbol: r.symbol,
      address: r.address,
      supplied: numToDec(round(h.supplied, 8)),
      suppliedUsd: numToDec(round(sUsd, 2)),
      borrowed: numToDec(round(h.borrowed, 8)),
      borrowedUsd: numToDec(round(bUsd, 2)),
      collateral: h.collateral ? "on" : "off",
      supplyApy: rates.supplyApy,
      borrowApy: rates.borrowApy,
    }
  })
  return {
    address,
    supplied: numToDec(round(suppliedUsd, 2)),
    borrowed: numToDec(round(borrowedUsd, 2)),
    canBorrow: numToDec(round(totals.canBorrowUsd, 2)),
    healthFactor: totals.healthFactor === null ? null : floor4(totals.healthFactor),
    earningApy: suppliedUsd > 0 ? earning / suppliedUsd : null,
    payingApy: borrowedUsd > 0 ? paying / borrowedUsd : null,
    liquidationThreshold: totals.collateralUsd > 0 ? round((totals.liquidationUsd / totals.collateralUsd) * 100, 2) : 0,
    ltv: totals.collateralUsd > 0 ? round((totals.borrowPowerUsd / totals.collateralUsd) * 100, 2) : 0,
    reserves,
    updatedAt: Date.now(),
  }
}

function rateRows(symbol: string, range: RateRange): RatePoint[] {
  if (hasScenario("lend", "nohistory")) return []
  const live = hasScenario("lend", "live-rates")
  const source = live ? RATE_HISTORY_LIVE_7D : RATE_HISTORY_EXAMPLE
  const wanted = live ? Number.POSITIVE_INFINITY : RATE_ROWS_FOR_RANGE[range]
  const rows = Number.isFinite(wanted) ? source.slice(-wanted) : source.slice()
  // The example series is tWMON2's. Other reserves scale it so that its last row meets their own rates.
  const lastRow = source[source.length - 1]
  const own = live ? (LIVE_RATES[symbol] ?? LIVE_RATES.tWMON2) : (EXAMPLE_RATES[symbol] ?? EXAMPLE_RATES.tWMON2)
  const k = (a: number, b: number) => (b === 0 ? 0 : a / b)
  const sSupply = symbol === "tWMON2" ? 1 : k(own.supplyApy, lastRow[1])
  const sBorrow = symbol === "tWMON2" ? 1 : k(own.borrowApy, lastRow[2])
  const sUtil = symbol === "tWMON2" ? 1 : k(own.utilization, lastRow[3])
  return rows.map(([t, supply, borrow, util]) => ({
    time: t * 1000,
    supplyApy: round(supply * sSupply, 4),
    borrowApy: round(borrow * sBorrow, 4),
    utilization: round(util * sUtil, 2),
  }))
}

function interestModel(symbol: string): InterestModel {
  return {
    symbol,
    points: INTEREST_MODEL_POINTS.map(([utilization, supplyApy, borrowApy]) => ({ utilization, supplyApy, borrowApy })),
    optimalUtilization: 80,
    currentUtilization: ratesFor(symbol).utilization,
  }
}

function findReserve(symbolOrAddress: string): LendFixtureReserve | undefined {
  const needle = symbolOrAddress.trim().toLowerCase()
  return LEND_FIXTURE_RESERVES.find((r) => r.symbol.toLowerCase() === needle || r.address.toLowerCase() === needle)
}

// ---------------------------------------------------------------------------------------------------------------
// Plans
// ---------------------------------------------------------------------------------------------------------------
function requireReserve(symbol: string): LendFixtureReserve {
  const reserve = findReserve(symbol)
  if (!reserve) throw new ServiceError("not_found", `Unknown reserve ${symbol}.`)
  return reserve
}

function parseAmount(value: string): number {
  const n = Number(value)
  if (!Number.isFinite(n) || n <= 0) throw new ServiceError("invalid_input", "Enter an amount above zero.")
  return n
}

function show(symbol: string, amount: number): string {
  return formatAmount(amount, { maxDecimals: dp(symbol) })
}

/** The same rule as `getAllowance`: the allowance covers the amount unless the `needsapproval` scenario is on. */
function needsApproval(state: LendMockState, symbol: string): boolean {
  if (!hasScenario("lend", "needsapproval")) return false
  return !state.approved.includes(symbol)
}

/** An exact approval is spent by the action that follows it. A standing approval stays. */
function spendApproval(approved: string[], symbol: string): string[] {
  return APPROVAL_MODE === "standing" ? approved : approved.filter((x) => x !== symbol)
}

function approveStep(store: ReturnType<typeof getStore>, symbol: string, skip: boolean): MockStepSpec {
  return {
    id: "approve",
    kind: "approve",
    label: `Approving ${symbol}`,
    doneLabel: `Approved ${symbol}`,
    failedLabel: "Approval failed",
    skip,
    onConfirmed: () => store.update((s) => (s.approved.includes(symbol) ? s : { ...s, approved: [...s.approved, symbol] })),
  }
}

function getStore() {
  return createMockStore<LendMockState>("lend-mock", seed)
}

function planSupply(params: LendAmountParams): TxPlan {
  const store = getStore()
  const state = store.get()
  const reserve = requireReserve(params.symbol)
  const amount = parseAmount(params.amount)
  if (state.holdings[reserve.symbol]?.borrowed) {
    throw new ServiceError("lend_blocked", `You borrow ${reserve.symbol}, so you cannot supply it.`, { detail: { reason: "supply_while_borrowing" } })
  }
  if (amount > (state.wallet[reserve.symbol] ?? 0)) throw new ServiceError("insufficient_balance", `Not enough ${reserve.symbol}.`)
  const skipApprove = !needsApproval(state, reserve.symbol)
  return buildMockPlan({
    service: "lend",
    kind: "lend",
    title: `Supplying ${show(reserve.symbol, amount)} ${reserve.symbol}`,
    meta: { action: "supply", symbol: reserve.symbol, amount: params.amount },
    steps: [
      approveStep(store, reserve.symbol, skipApprove),
      {
        id: "supply",
        kind: "supply",
        label: `Supplying ${reserve.symbol}`,
        doneLabel: `Supplied ${show(reserve.symbol, amount)} ${reserve.symbol}`,
        failedLabel: "Supply failed",
        onConfirmed: () =>
          store.update((s) => {
            const current = s.holdings[reserve.symbol] ?? { supplied: 0, borrowed: 0, collateral: false }
            const first = current.supplied === 0
            return {
              ...s,
              approved: spendApproval(s.approved, reserve.symbol),
              wallet: { ...s.wallet, [reserve.symbol]: (s.wallet[reserve.symbol] ?? 0) - amount },
              holdings: {
                ...s.holdings,
                [reserve.symbol]: { ...current, supplied: current.supplied + amount, collateral: first ? reserve.usageAsCollateralEnabled : current.collateral },
              },
            }
          }),
      },
    ],
  })
}

function planWithdraw(params: LendMaxParams): TxPlan {
  const store = getStore()
  const state = store.get()
  const reserve = requireReserve(params.symbol)
  const supplied = state.holdings[reserve.symbol]?.supplied ?? 0
  const amount = params.max ? supplied : parseAmount(params.amount)
  if (amount > supplied + 1e-9) throw new ServiceError("insufficient_balance", `You supplied less than ${amount} ${reserve.symbol}.`)
  const after = projectHealthFactor(mathReserves(state), { action: "withdraw", symbol: reserve.symbol, amount })
  if (after !== null && after <= 1) throw new ServiceError("health_factor", "Would drop health factor below 1.00.")
  return buildMockPlan({
    service: "lend",
    kind: "lend",
    title: `Withdrawing ${show(reserve.symbol, amount)} ${reserve.symbol}`,
    meta: { action: "withdraw", symbol: reserve.symbol, amount: numToDec(amount) },
    steps: [
      {
        id: "withdraw",
        kind: "withdraw",
        label: `Withdrawing ${reserve.symbol}`,
        doneLabel: `Withdrew ${show(reserve.symbol, amount)} ${reserve.symbol}`,
        failedLabel: "Withdraw failed",
        onConfirmed: () =>
          store.update((s) => {
            const current = s.holdings[reserve.symbol] ?? { supplied: 0, borrowed: 0, collateral: false }
            return {
              ...s,
              wallet: { ...s.wallet, [reserve.symbol]: (s.wallet[reserve.symbol] ?? 0) + amount },
              holdings: { ...s.holdings, [reserve.symbol]: { ...current, supplied: Math.max(0, current.supplied - amount) } },
            }
          }),
      },
    ],
  })
}

function planBorrow(params: LendAmountParams): TxPlan {
  const store = getStore()
  const state = store.get()
  const reserve = requireReserve(params.symbol)
  const amount = parseAmount(params.amount)
  const market = buildMarket(reserve, state)
  const holdings = state.holdings
  if ((holdings[reserve.symbol]?.supplied ?? 0) > 0) {
    throw new ServiceError("lend_blocked", `You supply ${reserve.symbol}, so you cannot borrow it.`, { detail: { reason: "borrow_while_supplying" } })
  }
  if (!reserve.borrowingEnabled || Number(market.availableLiquidity) <= 0) {
    throw new ServiceError("lend_blocked", `Nothing to borrow in ${reserve.symbol} yet.`, { detail: { reason: "no_liquidity" } })
  }
  const totals = deriveTotals(mathReserves(state))
  if (!Object.values(holdings).some((h) => h.supplied > 0)) {
    throw new ServiceError("lend_blocked", "Supply collateral to borrow.", { detail: { reason: "no_collateral" } })
  }
  if (totals.borrowPowerUsd <= 0) throw new ServiceError("lend_blocked", "No collateral.", { detail: { reason: "collateral_off" } })
  const price = state.prices[reserve.symbol] ?? reserve.priceUsd
  if (amount * price > totals.canBorrowUsd + 1e-9) throw new ServiceError("health_factor", "Exceeds borrow limit.")
  const after = projectHealthFactor(mathReserves(state), { action: "borrow", symbol: reserve.symbol, amount })
  if (after !== null && after <= 1) throw new ServiceError("health_factor", "Would drop health factor below 1.00.")
  return buildMockPlan({
    service: "lend",
    kind: "lend",
    title: `Borrowing ${show(reserve.symbol, amount)} ${reserve.symbol}`,
    meta: { action: "borrow", symbol: reserve.symbol, amount: params.amount },
    steps: [
      {
        id: "borrow",
        kind: "borrow",
        label: `Borrowing ${reserve.symbol}`,
        doneLabel: `Borrowed ${show(reserve.symbol, amount)} ${reserve.symbol}`,
        failedLabel: "Borrow failed",
        onConfirmed: () =>
          store.update((s) => {
            const current = s.holdings[reserve.symbol] ?? { supplied: 0, borrowed: 0, collateral: false }
            return {
              ...s,
              wallet: { ...s.wallet, [reserve.symbol]: (s.wallet[reserve.symbol] ?? 0) + amount },
              holdings: { ...s.holdings, [reserve.symbol]: { ...current, borrowed: current.borrowed + amount } },
            }
          }),
      },
    ],
  })
}

function planRepay(params: LendMaxParams): TxPlan {
  const store = getStore()
  const state = store.get()
  const reserve = requireReserve(params.symbol)
  const debt = state.holdings[reserve.symbol]?.borrowed ?? 0
  if (debt <= 0) throw new ServiceError("lend_blocked", "You have no debt to repay.", { detail: { reason: "no_debt" } })
  const wallet = state.wallet[reserve.symbol] ?? 0
  const amount = params.max ? Math.min(debt, wallet) : parseAmount(params.amount)
  if (amount > wallet + 1e-9) throw new ServiceError("insufficient_balance", `Not enough ${reserve.symbol}.`)
  const repaid = Math.min(amount, debt)
  return buildMockPlan({
    service: "lend",
    kind: "lend",
    title: `Repaying ${show(reserve.symbol, repaid)} ${reserve.symbol}`,
    meta: { action: "repay", symbol: reserve.symbol, amount: numToDec(repaid) },
    steps: [
      approveStep(store, reserve.symbol, !needsApproval(state, reserve.symbol)),
      {
        id: "repay",
        kind: "repay",
        label: `Repaying ${reserve.symbol}`,
        doneLabel: `Repaid ${show(reserve.symbol, repaid)} ${reserve.symbol}`,
        failedLabel: "Repay failed",
        onConfirmed: () =>
          store.update((s) => {
            const current = s.holdings[reserve.symbol] ?? { supplied: 0, borrowed: 0, collateral: false }
            return {
              ...s,
              approved: spendApproval(s.approved, reserve.symbol),
              wallet: { ...s.wallet, [reserve.symbol]: (s.wallet[reserve.symbol] ?? 0) - repaid },
              holdings: { ...s.holdings, [reserve.symbol]: { ...current, borrowed: Math.max(0, current.borrowed - repaid) } },
            }
          }),
      },
    ],
  })
}

function planSetCollateral(params: { symbol: string; enabled: boolean }): TxPlan {
  const store = getStore()
  const state = store.get()
  const reserve = requireReserve(params.symbol)
  const hasDebt = Object.values(state.holdings).some((h) => h.borrowed > 0)
  if (hasDebt) {
    throw new ServiceError("lend_blocked", "Locked while you have debt. Repay it to turn this off.", { detail: { reason: "collateral_locked_by_debt" } })
  }
  return buildMockPlan({
    service: "lend",
    kind: "collateral",
    title: `${params.enabled ? "Turning on" : "Turning off"} collateral for ${reserve.symbol}`,
    meta: { action: "collateral", symbol: reserve.symbol, enabled: params.enabled },
    steps: [
      {
        id: "collateral",
        kind: "collateral",
        label: `${params.enabled ? "Turning on" : "Turning off"} collateral`,
        doneLabel: params.enabled ? "Collateral on" : "Collateral off",
        failedLabel: "Couldn’t change collateral",
        onConfirmed: () =>
          store.update((s) => {
            const current = s.holdings[reserve.symbol] ?? { supplied: 0, borrowed: 0, collateral: false }
            return { ...s, holdings: { ...s.holdings, [reserve.symbol]: { ...current, collateral: params.enabled } } }
          }),
      },
    ],
  })
}

// ---------------------------------------------------------------------------------------------------------------
// Service
// ---------------------------------------------------------------------------------------------------------------
/** The same empty state for any wallet but Main: a new wallet has no supply, no debt and no test tokens. */
function newWalletState(base: LendMockState): LendMockState {
  return { holdings: {}, wallet: Object.fromEntries(Object.keys(base.wallet).map((s) => [s, 0])), prices: base.prices, approved: [] }
}

/** A mock read that follows `loading` but not `error` (see `getPosition`). */
async function readIgnoringError<T>(produce: () => T): Promise<T> {
  if (hasScenario("lend", "loading")) return new Promise<T>(() => undefined)
  await sleep(MOCK_TIMING.latencyMs)
  return produce()
}

export function createMockLendService(ctx: AdapterContext): LendService {
  /** The scenario holds the Main wallet. Another wallet of the account starts empty. With no account key yet, every address is Main. */
  const stateFor = (address: Address): LendMockState => {
    const key = ctx.identity.get().accountKey
    const base = getStore().get()
    return key === null || sameAddress(address, key) ? base : newWalletState(base)
  }

  return {
    listMarkets: () =>
      mockLatency("lend", (): LendMarketList => {
        const state = getStore().get()
        return {
          markets: LEND_FIXTURE_RESERVES.map((r) => buildMarket(r, state)),
          updatedAt: Date.now(),
          isExampleRates: useExampleRates(),
        }
      }),

    getMarket: (symbolOrAddress) =>
      mockLatency("lend", (): LendMarket | null => {
        if (hasScenario("lend", "detail-error")) throw new ServiceError("unavailable", "Mock scenario: detail-error", { retryable: true })
        if (hasScenario("lend", "notfound")) return null
        const reserve = findReserve(symbolOrAddress)
        return reserve ? buildMarket(reserve, getStore().get()) : null
      }),

    getRateHistory: (symbol, range) =>
      mockLatency("lend", (): RatePoint[] => {
        if (hasScenario("lend", "detail-error")) throw new ServiceError("unavailable", "Mock scenario: detail-error", { retryable: true })
        return rateRows(symbol, range)
      }),

    getInterestModel: (symbol) =>
      mockLatency("lend", (): InterestModel => {
        if (hasScenario("lend", "detail-error")) throw new ServiceError("unavailable", "Mock scenario: detail-error", { retryable: true })
        const reserve = findReserve(symbol)
        if (!reserve) throw new ServiceError("not_found", `Unknown reserve ${symbol}.`)
        return interestModel(reserve.symbol)
      }),

    // Scenario `error` rejects the market reads only. The position and the wallet balances still answer, so the board
    // L2-Lend `load: error` shows one "Try again" for the table next to a full "Your lending" card.
    getPosition: (address) =>
      readIgnoringError((): LendPosition => {
        if (!address) throw new ServiceError("unauthenticated", "Log in to see your position.")
        return buildPosition(stateFor(address), address)
      }),

    getWalletBalances: (address) =>
      readIgnoringError((): LendWalletBalances => {
        if (!address) throw new ServiceError("unauthenticated", "Log in to see your balances.")
        const wallet = stateFor(address).wallet
        const out: LendWalletBalances = {}
        for (const r of LEND_FIXTURE_RESERVES) out[r.symbol] = numToDec(round(wallet[r.symbol] ?? 0, 8))
        return out
      }),

    /**
     * Default: the allowance covers the amount (board default "Supply 100 tWMON2"). Scenario `needsapproval`: it does not
     * ("Approve and supply 100 tWMON2") until an approve step confirms, so "Approved, then failed" reads "Supply 100 tWMON2".
     */
    getAllowance: (params) => mockLatency("lend", () => ({ sufficient: !needsApproval(getStore().get(), requireReserve(params.symbol).symbol) })),

    planSupply: async (params) => {
      await sleep(80)
      return planSupply(params)
    },
    planWithdraw: async (params) => {
      await sleep(80)
      return planWithdraw(params)
    },
    planBorrow: async (params) => {
      await sleep(80)
      return planBorrow(params)
    },
    planRepay: async (params) => {
      await sleep(80)
      return planRepay(params)
    },
    planSetCollateral: async (params) => {
      await sleep(80)
      return planSetCollateral(params)
    },
  }
}
