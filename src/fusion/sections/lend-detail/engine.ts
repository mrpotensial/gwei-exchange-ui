/**
 * Lend detail form engine. Pure TypeScript, no React, no fetch. It is the port of the board engine
 * (`derive`, `banner`, `position` in design-v2/project/L2-Lend-Detail.dc.html) on top of `data/lend-math.ts`.
 * `engine.check.cjs` runs the 20 cards of N-Lend-FormStates against it.
 *
 * Aave v3.0 rules: liquidatable below 1.00. A borrow or a withdraw that takes the health factor to 1.00 or
 * below is blocked before it is sent. The pool also rejects it.
 *
 * Imports are relative and `import type` only for types, so the check script can load this file without a bundler.
 */
import { deriveTotals, maxBorrow, maxRepay, maxWithdraw, projectHealthFactor, type LendMathReserve } from "../../data/lend-math"
import { formatAmount, formatFixed, formatUsd } from "../../lib/format"
import { formatHf, hfTier } from "../../lib/hf"

export type LendAction = "supply" | "withdraw" | "borrow" | "repay"

/** Where the form is in a transaction. `null` is idle. */
export type TxState = "approving" | "pending" | "success" | "error" | "refused" | "reverted" | "error-approved" | "no-gas" | "cancelled" | null

export const VERB: Record<LendAction, string> = { supply: "Supply", withdraw: "Withdraw", borrow: "Borrow", repay: "Repay" }
export const PAST: Record<LendAction, string> = { supply: "Supplied", withdraw: "Withdrew", borrow: "Borrowed", repay: "Repaid" }
const ING: Record<LendAction, string> = { supply: "Supplying", withdraw: "Withdrawing", borrow: "Borrowing", repay: "Repaying" }

/** The market on screen. Numbers in tokens, USD and percent. */
export interface EngineMarket {
  symbol: string
  /** Display decimals for amounts: 2, tWETH 4, tWBTC 6. */
  dp: number
  priceUsd: number
  supplyApy: number
  borrowApy: number
  /** Tokens the pool can pay out now: the limit of a borrow and of a withdraw. */
  availableLiquidity: number
  /** USD supplied in the market. 0 means nobody supplies it yet. */
  totalSuppliedUsd: number
}

export interface EngineInput {
  action: LendAction
  /** What the user typed. A decimal string without separators. */
  amount: string
  isMax: boolean
  tx: TxState
  /** The success line: "Supplied 100 tWMON2". Default is built from the amount. */
  doneText?: string
  /** The plan was refused before anything was signed (`tx: "refused"`): the reason, ready to show. */
  refusalText?: string
  market: EngineMarket
  /** Every reserve with the wallet's supplied and borrowed tokens and the collateral switch. */
  reserves: readonly LendMathReserve[]
  /** Wallet balance of this market's token. */
  wallet: number
  /** Supply and Repay only: the pool allowance is below the amount, so one click runs approve and then the action. */
  needsApproval: boolean
  /** The running plan has two steps (approve, then the action). Default: Supply and Repay. */
  twoSteps?: boolean
  /** Show the "Get test tokens" link. Off when the faucet flag is off. */
  faucet: boolean
  /** The user ticked "I understand this position could be liquidated" for this amount (`needsAck`). */
  acknowledged?: boolean
}

export type BannerKind = "none" | "spin" | "ok" | "warn" | "info"
export interface Banner {
  kind: BannerKind
  text: string
  /** `monadscan`: the result link. `faucet`: "Get test tokens". */
  link: "monadscan" | "faucet" | null
}

export interface HealthView {
  /** Now. `null` is "No debt". */
  now: number | null
  /** After this action. `undefined` when the value does not change, so the row shows one number. */
  next: number | null | undefined
}

export interface EngineView {
  action: LendAction
  symbol: string
  dp: number
  /** Tokens the chips and "Max" take a part of. */
  base: number
  /** Tokens in the field (the base when Max is on). */
  amount: number
  /** The block note, empty when the action is not blocked. */
  note: string
  label: string
  /** The button can run. */
  ok: boolean
  busy: boolean
  /** `faucet` when the amount is above the wallet balance. */
  reason: "faucet" | ""
  lowAfter: boolean
  /** A withdraw or a borrow that ends below 1.20: the button stays off until the user accepts the liquidation risk. */
  needsAck: boolean
  /** Collateral symbol for the warning texts. */
  collateralSymbol: string
  wallet: number
  supplied: number
  borrowed: number
  health: HealthView
  riskNow: boolean
  riskText: string
  /** Desktop: the well and the chips dim while the action is blocked (including "You have no debt to repay"). */
  locked: boolean
  /** Mobile: the same, except for Repay. */
  lockedMobile: boolean
  /** Desktop hides the health factor box when a borrow is blocked. */
  showHealth: boolean
  wellLabel: string
  balanceLabel: string
  /** "250.00" or "100.00 · Wallet 1,100.00". */
  balanceText: string
  usdText: string
  variableText: string
  apyLabel: string
  apyText: string
  /** Mobile sheet: the "Collateral" row. */
  showCollateral: boolean
  banner: Banner
}

const NONE: Banner = { kind: "none", text: "", link: null }
const EPS = 1e-9

/** "Wallet 1,000.00": at least 2 decimals, up to the market decimals. */
export function tok(value: number, dp: number): string {
  return formatAmount(value, { minDecimals: 2, maxDecimals: dp })
}
/** "100", "187.5": as many decimals as the amount has, up to the market decimals. */
export function amountText(value: number, dp: number): string {
  return formatAmount(value, { maxDecimals: dp })
}

export function parseAmount(text: string): number {
  const n = Number(String(text).replace(/,/g, ""))
  return Number.isFinite(n) && n > 0 ? n : 0
}

/**
 * A Max text for a value that went through a JS float (the borrow limit): at most 14 significant digits, so float
 * noise (a float carries about 16) can never push the amount above the real limit. Wallet balances do not need
 * this: they stay decimal strings from the source.
 */
export function floorFloatText(value: number, decimals: number): string {
  if (!(value > 0)) return ""
  const whole = Math.max(1, Math.floor(Math.log10(value)) + 1)
  return floorText(value, Math.max(0, Math.min(decimals, 14 - whole)))
}

/** The largest amount text at `dp` decimals that does not round above `value` (a Max text must never exceed the limit). */
export function floorText(value: number, dp: number): string {
  if (!(value > 0)) return ""
  const f = 10 ** dp
  const floored = Math.floor(value * f + 1e-7) / f
  return formatAmount(floored, { maxDecimals: dp, group: false })
}

function totalsOf(reserves: readonly LendMathReserve[]) {
  return deriveTotals(reserves)
}

/** The reserve that backs the position: the supplied reserve with the most collateral value. */
export function collateralSymbolOf(reserves: readonly LendMathReserve[]): string {
  const supplied = reserves.filter((r) => r.supplied > 0)
  if (supplied.length === 0) return "tWMON2"
  const on = supplied.filter((r) => r.collateral)
  const pool = on.length > 0 ? on : supplied
  return pool.reduce((a, b) => (b.supplied * b.priceUsd > a.supplied * a.priceUsd ? b : a)).symbol
}

export function deriveForm(input: EngineInput): EngineView {
  const { action, market, reserves } = input
  const sym = market.symbol
  const dp = market.dp
  const price = market.priceUsd
  const totals = totalsOf(reserves)
  const reserve = reserves.find((r) => r.symbol.toLowerCase() === sym.toLowerCase())
  const wal = input.wallet
  const sup = reserve?.supplied ?? 0
  const bor = reserve?.borrowed ?? 0

  const canTok = price > 0 ? totals.canBorrowUsd / price : 0
  const liqTok = market.availableLiquidity
  const w = maxWithdraw(reserves, sym, liqTok)
  const b = maxBorrow(reserves, sym, liqTok)
  const r = maxRepay(reserves, sym, wal)
  const bases: Record<LendAction, number> = { supply: wal, withdraw: w.amount, borrow: b.amount, repay: r.amount }
  const shown: Record<LendAction, number> = { supply: wal, withdraw: w.capped ? w.amount : sup, borrow: canTok, repay: bor }
  const base = bases[action]
  const amt = input.isMax ? base : parseAmount(input.amount)
  const verb = VERB[action]

  const supplied = reserves.filter((r2) => r2.supplied > 0)
  const collateralOn = totals.collateralUsd > 0
  const collateralSymbol = collateralSymbolOf(reserves)
  const offSymbol = (supplied.find((r2) => !r2.collateral) ?? supplied[0])?.symbol ?? "tWMON2"

  let note = ""
  let blockLabel = ""
  if (action === "borrow" && sup > 0) {
    note = `You supply ${sym}. Withdraw it before borrowing ${sym}.`
    blockLabel = "Withdraw supply to borrow"
  } else if (action === "borrow" && liqTok <= 0) {
    note = market.totalSuppliedUsd > 0 ? `All ${sym} is borrowed right now, so there is nothing to borrow.` : `Nobody supplies ${sym} yet, so there is nothing to borrow.`
    blockLabel = "Nothing to borrow yet"
  } else if (action === "borrow" && supplied.length > 0 && !collateralOn) {
    note = `Turn on Use as collateral for ${offSymbol} to borrow.`
    blockLabel = "No collateral"
  } else if (action === "borrow" && supplied.length === 0) {
    note = "Supply an asset as collateral first."
    blockLabel = "Supply collateral to borrow"
  } else if (action === "supply" && bor > 0) {
    note = `Repay your ${sym} debt before supplying ${sym}.`
    blockLabel = `Repay ${sym} first`
  } else if (action === "repay" && bor <= 0) {
    note = "You have no debt to repay"
    blockLabel = "You have no debt to repay"
  }

  let label = `${verb} ${sym}`
  let ok = true
  let reason: "faucet" | "" = ""
  if (note) {
    ok = false
    label = blockLabel
  } else if (amt <= 0) {
    label = "Enter amount"
    ok = false
  } else if (action === "withdraw" && amt > sup + EPS) {
    label = "Exceeds supplied"
    ok = false
  } else if (action === "withdraw" && amt > w.amount + EPS) {
    label = w.limitedBy === "liquidity" ? `Only ${tok(liqTok, dp)} ${sym} available` : "Health factor would be too low"
    ok = false
  } else if (action === "borrow" && amt > canTok + EPS) {
    label = "Exceeds borrow limit"
    ok = false
  } else if (action === "borrow" && amt > liqTok + EPS) {
    label = `Only ${tok(liqTok, dp)} ${sym} available`
    ok = false
  } else if (action === "supply" && amt > wal + EPS) {
    label = "Insufficient balance"
    ok = false
    reason = "faucet"
  } else if (action === "repay" && amt > bor + EPS) {
    label = "Exceeds debt"
    ok = false
  } else if (action === "repay" && amt > wal + EPS) {
    label = "Insufficient balance"
    ok = false
  }
  if (ok) {
    const text = `${verb} ${amountText(amt, dp)} ${sym}`
    label = input.needsApproval && (action === "supply" || action === "repay") ? `Approve and ${text.charAt(0).toLowerCase()}${text.slice(1)}` : text
  }

  // Health factor now and after this action.
  const now = totals.healthFactor
  const after = !note && amt > 0 ? projectHealthFactor(reserves, { action, symbol: sym, amount: action === "withdraw" ? Math.min(amt, sup) : amt }) : now
  const next = formatHf(after) !== formatHf(now) ? after : undefined
  const health: HealthView = { now, next }

  const lowAfter = next !== undefined && next !== null && next < 1.2 && next >= 1 && ok
  // Aave asks for this below 1.50. Only an action that lowers the health factor needs it: never a supply or a repay.
  const needsAck = ok && after !== null && after < 1.2 && (now === null || after < now)
  if (needsAck && !input.acknowledged) ok = false

  const busy = input.tx === "approving" || input.tx === "pending"
  if (busy) {
    const two = input.twoSteps ?? (action === "supply" || action === "repay")
    label = input.tx === "approving" ? `1 of 2 · Approving ${sym}` : `${two ? "2 of 2 · " : ""}${ING[action]}…`
    ok = false
  }

  const locked = !!note
  const lockedMobile = !!note && action !== "repay"
  const riskNow = hfTier(now).atRisk
  const riskText =
    hfTier(now).tier === "liquidatable"
      ? `Your health factor is below 1.00, so your ${collateralSymbol} can be liquidated now.`
      : `Your ${collateralSymbol} can be liquidated if the health factor falls below 1.00.`

  const view: EngineView = {
    action,
    symbol: sym,
    dp,
    base,
    amount: amt,
    note,
    label,
    ok,
    busy,
    reason,
    lowAfter,
    needsAck,
    collateralSymbol,
    wallet: wal,
    supplied: sup,
    borrowed: bor,
    health,
    riskNow,
    riskText,
    locked,
    lockedMobile,
    showHealth: !(locked && action === "borrow"),
    wellLabel: `${verb} amount`,
    balanceLabel: { supply: "Wallet", withdraw: w.capped ? "Can withdraw" : "Supplied", borrow: "Can borrow", repay: "Debt" }[action],
    balanceText: tok(shown[action], dp) + (action === "repay" ? ` · Wallet ${tok(wal, dp)}` : ""),
    usdText: `≈ ${formatUsd(amt * price)}`,
    variableText: action === "borrow" || action === "repay" ? "Variable rate only" : "",
    apyLabel: action === "borrow" || action === "repay" ? "Borrow APY" : "Supply APY",
    apyText: `${formatFixed(action === "borrow" || action === "repay" ? market.borrowApy : market.supplyApy, 2)}%`,
    showCollateral: action === "supply",
    banner: NONE,
  }
  view.banner = deriveBanner(input, view, market)
  return view
}

/** One status slot: tx progress or result wins, then a blocking note, then helpful hints. */
export function deriveBanner(input: EngineInput, d: EngineView, market: EngineMarket): Banner {
  const sym = market.symbol
  const amtText = `${amountText(d.amount, market.dp)} ${sym}`
  switch (input.tx) {
    case "approving":
      return { kind: "spin", text: "Approving token…", link: null }
    case "pending":
      return { kind: "spin", text: "Transaction pending…", link: null }
    case "success":
      return { kind: "ok", text: input.doneText ?? `${PAST[d.action]} ${amtText}`, link: "monadscan" }
    case "error":
      return { kind: "warn", text: `${VERB[d.action]} failed. Couldn’t reach the network, so nothing was sent.`, link: null }
    case "refused":
      return { kind: "warn", text: input.refusalText ?? `${VERB[d.action]} failed. Nothing was sent.`, link: null }
    case "reverted":
      return { kind: "warn", text: `${VERB[d.action]} failed on-chain. Only the network fee was spent.`, link: null }
    case "error-approved":
      return { kind: "warn", text: `${sym} approved, ${d.action} failed. Try again without a new approval.`, link: null }
    case "no-gas":
      return { kind: "warn", text: `${VERB[d.action]} failed. Not enough MON for the network fee.`, link: null }
    case "cancelled":
      return { kind: "info", text: `Signature cancelled, so the ${d.action} was not sent.`, link: null }
    default:
      break
  }
  if (d.note && d.action !== "repay") return { kind: "warn", text: d.note, link: null }
  if (d.reason === "faucet") {
    return {
      kind: "info",
      text: d.wallet > 0 ? `You need ${tok(d.amount - d.wallet, market.dp)} ${sym} more.` : `You have no ${sym}.`,
      link: input.faucet ? "faucet" : null,
    }
  }
  // Already liquidatable (health factor below 1.00 now): say so before the "small price drop" warning.
  if (d.riskNow && hfTier(d.health.now).tier === "liquidatable") return { kind: "warn", text: d.riskText, link: null }
  if (d.lowAfter) return { kind: "warn", text: `Liquidation below 1.00. A small ${d.collateralSymbol} price drop could liquidate you.`, link: null }
  if (d.riskNow) return { kind: "warn", text: d.riskText, link: null }
  if (d.action === "supply" && market.totalSuppliedUsd <= 0 && d.ok) return { kind: "info", text: `You’d be the first supplier of ${sym}.`, link: null }
  return NONE
}

// ---------------------------------------------------------------------------------------------------------------
// Your position
// ---------------------------------------------------------------------------------------------------------------
export interface PositionView {
  isNew: boolean
  hasSupply: boolean
  supplyText: string
  supplyUsd: string
  supplyEmpty: string
  /** The switch shows only when the wallet supplies this token. */
  hasSwitch: boolean
  collateralOn: boolean
  /** Collateral backs a borrow: the switch is locked. */
  locked: boolean
  lockText: string
  hasBorrow: boolean
  borrowText: string
  borrowUsd: string
  canBorrowText: string
  backed: boolean
  backedText: string
  /** Mobile card: "Backed by 500.00 tWMON2". */
  health: number | null
}

export function derivePosition(market: EngineMarket, reserves: readonly LendMathReserve[], dpOf: (symbol: string) => number): PositionView {
  const sym = market.symbol
  const totals = totalsOf(reserves)
  const reserve = reserves.find((r) => r.symbol.toLowerCase() === sym.toLowerCase())
  const sup = reserve?.supplied ?? 0
  const bor = reserve?.borrowed ?? 0
  const supplied = reserves.filter((r) => r.supplied > 0)
  const borrowed = reserves.filter((r) => r.borrowed > 0)
  const collateralOn = reserve?.collateral ?? false
  const locked = collateralOn && sup > 0 && totals.debtUsd > 0
  const backedBy = supplied.filter((r) => r.collateral)
  return {
    isNew: supplied.length === 0 && borrowed.length === 0,
    hasSupply: sup > 0,
    supplyText: `${tok(sup, market.dp)} ${sym}`,
    supplyUsd: formatUsd(sup * market.priceUsd),
    supplyEmpty: `0.00 ${sym}`,
    hasSwitch: sup > 0,
    collateralOn,
    locked,
    lockText: locked ? `Backing your ${borrowed.map((r) => `${tok(r.borrowed, dpOf(r.symbol))} ${r.symbol}`).join(" and ")} borrow. Repay it to turn this off.` : "",
    hasBorrow: bor > 0,
    borrowText: `${tok(bor, market.dp)} ${sym}`,
    borrowUsd: formatUsd(bor * market.priceUsd),
    canBorrowText: formatUsd(totals.canBorrowUsd),
    backed: sup <= 0 && backedBy.length > 0,
    backedText: `Backed by ${backedBy.map((r) => `${tok(r.supplied, dpOf(r.symbol))} ${r.symbol}`).join(" and ")} collateral`,
    health: totals.healthFactor,
  }
}
