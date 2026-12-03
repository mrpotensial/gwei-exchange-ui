/**
 * Pure model of the Lend list: rows, sorting and the "Your lending" card. No React, no data hooks.
 * Boards: L2-Lend, L2-Lend-Mobile, N-Lend-Debt, N-Lend-Risk, N-Lend-New (+ Mobile), N-Global-LoggedOut-Lend (+ Mobile).
 * Doc: docs/frontend/16-lend.md.
 */
import type { LendMarket, LendPosition, ReserveBalance } from "@/fusion/data"
import { LEND_DISPLAY_DECIMALS } from "@/fusion/lib/constants"
import { formatAmount, formatCompact, formatFixed, MISSING } from "@/fusion/lib/format"
import { hfTier, parseHf, roundHf, type HfInput } from "@/fusion/lib/hf"

/** Desktop sort columns. Mobile uses the four that have a number (`s`, `b`, `total`, `util`). */
export type SortKey = "asset" | "s" | "b" | "total" | "util" | "ltv"
export type SortDir = "asc" | "desc"

export const MOBILE_SORTS: ReadonlyArray<{ key: Exclude<SortKey, "asset" | "ltv">; label: string }> = [
  { key: "s", label: "Supply APY" },
  { key: "b", label: "Borrow APY" },
  { key: "total", label: "Total supplied" },
  { key: "util", label: "Utilization" },
]

export const DEFAULT_SORT: { key: SortKey; dir: SortDir } = { key: "s", dir: "desc" }

/** A column starts in this direction: names A to Z, numbers highest first (L2-Lend `COLS`). */
export function defaultDir(key: SortKey): SortDir {
  return key === "asset" ? "asc" : "desc"
}

/** The order of the boards. It breaks ties, so a list of equal rates (live rates are close to 0%) keeps the board order. */
const ORDER = ["tUSDC2", "tUSDT", "tWMON2", "tWETH", "tWBTC", "tDAI"]

function rank(symbol: string, index: number): number {
  const i = ORDER.indexOf(symbol)
  return i < 0 ? ORDER.length + index : i
}

const num = (value: string | null | undefined): number => {
  const n = Number(value)
  return Number.isFinite(n) ? n : 0
}

export function dpOf(symbol: string): number {
  return (LEND_DISPLAY_DECIMALS as Record<string, number>)[symbol] ?? LEND_DISPLAY_DECIMALS.default
}

/** "500.00", "0.5000" (tWETH), "0.500000" (tWBTC). */
export function tokenText(value: string, symbol: string): string {
  const dp = dpOf(symbol)
  return formatAmount(value, { minDecimals: dp, maxDecimals: dp })
}

export const pct = (value: number, dp = 2): string => `${formatFixed(value, dp)}%`

/** The two letters of the monogram circle: WM, UC, UT, WE, WB, DA. */
const LETTERS: Record<string, string> = { tWMON2: "WM", tUSDC2: "UC", tUSDT: "UT", tWETH: "WE", tWBTC: "WB", tDAI: "DA" }
export function lettersOf(symbol: string): string {
  return LETTERS[symbol] ?? symbol.replace(/^t/, "").slice(0, 2).toUpperCase()
}

export interface ListRow {
  symbol: string
  name: string
  logoUrl: string | null
  supplyApy: number
  borrowApy: number
  totalSupplied: number
  /** "$1.00M". */
  totalText: string
  utilization: number
  ltv: number
  /** Nobody supplies this reserve yet: "No supply yet" and a dash, and nothing to borrow. */
  idle: boolean
  /** The Borrow button works. `false` for an idle reserve or one with borrowing switched off. */
  canBorrow: boolean
  /** Token amounts the user holds here, as text (position rows only). */
  youBorrow: string | null
  youSupply: string | null
}

/** One row for each market, with the user's own amounts when there is a position. */
export function buildRows(markets: readonly LendMarket[], position: LendPosition | undefined): ListRow[] {
  return markets.map((m) => {
    const held: ReserveBalance | undefined = position?.reserves.find((r) => r.symbol === m.symbol)
    const total = num(m.totalSupplied)
    const idle = total <= 0
    return {
      symbol: m.symbol,
      name: m.name,
      logoUrl: m.logoUrl,
      supplyApy: m.supplyApy,
      borrowApy: m.borrowApy,
      totalSupplied: total,
      totalText: formatCompact(m.totalSupplied, { precise: true }),
      utilization: m.utilization,
      ltv: m.ltv,
      idle,
      canBorrow: !idle && m.borrowingEnabled,
      youBorrow: held && num(held.borrowed) > 0 ? tokenText(held.borrowed, m.symbol) : null,
      youSupply: held && num(held.supplied) > 0 ? tokenText(held.supplied, m.symbol) : null,
    }
  })
}

function sortValue(row: ListRow, key: Exclude<SortKey, "asset">): number {
  switch (key) {
    case "s":
      return row.supplyApy
    case "b":
      return row.borrowApy
    case "total":
      return row.totalSupplied
    case "util":
      return row.utilization
    case "ltv":
      return row.ltv
  }
}

/** Sort a copy. Equal values keep the order of the boards. */
export function sortRows(rows: readonly ListRow[], key: SortKey, dir: SortDir): ListRow[] {
  const sign = dir === "asc" ? 1 : -1
  return rows
    .map((row, index) => ({ row, index }))
    .sort((a, b) => {
      const cmp = key === "asset" ? a.row.symbol.localeCompare(b.row.symbol) : sortValue(a.row, key) - sortValue(b.row, key)
      return cmp * sign || rank(a.row.symbol, a.index) - rank(b.row.symbol, b.index)
    })
    .map((x) => x.row)
}

// ---------------------------------------------------------------------------------------------------------------
// The "Your lending" card
// ---------------------------------------------------------------------------------------------------------------
export interface LendCard {
  /** No supply and no debt: the card is one line. */
  isNew: boolean
  supplied: string
  /** "1.54%", or a dash with no supply. */
  earning: string
  borrowed: string
  /** "3.80%" when there is a debt. */
  paying: string | null
  canBorrow: string
  /** The user supplies but every collateral switch is off: "Collateral off". */
  collateralOff: boolean
  /** Health factor value as the tier code reads it. `null` is "No debt". */
  healthFactor: HfInput
  /** HF below 1.20 with a debt: the risk alert shows. */
  risk: boolean
  /** Reserve symbol of the largest collateral and of the largest debt, for the alert text. */
  collateralSymbol: string
  debtSymbol: string
}

const usd = (value: string): string => `$${formatFixed(value, 2)}`

function largest(position: LendPosition, kind: "supplied" | "borrowed"): string | null {
  const usdKey = kind === "supplied" ? "suppliedUsd" : "borrowedUsd"
  const held = position.reserves.filter((r) => num(r[kind]) > 0)
  if (held.length === 0) return null
  return held.reduce((a, b) => (num(b[usdKey]) > num(a[usdKey]) ? b : a)).symbol
}

export function deriveCard(position: LendPosition): LendCard {
  const supplied = num(position.supplied)
  const borrowed = num(position.borrowed)
  const isNew = supplied <= 0 && borrowed <= 0 && position.reserves.every((r) => num(r.supplied) <= 0 && num(r.borrowed) <= 0)
  const hf = parseHf(position.healthFactor)
  const supplying = position.reserves.filter((r) => num(r.supplied) > 0)
  return {
    isNew,
    supplied: usd(position.supplied),
    earning: position.earningApy === null ? MISSING : pct(position.earningApy),
    borrowed: usd(position.borrowed),
    paying: borrowed > 0 && position.payingApy !== null ? pct(position.payingApy) : null,
    canBorrow: usd(position.canBorrow),
    collateralOff: supplying.length > 0 && supplying.every((r) => r.collateral === "off"),
    healthFactor: position.healthFactor,
    risk: borrowed > 0 && hf !== null && hfTier(roundHf(hf)).atRisk,
    collateralSymbol: largest(position, "supplied") ?? "tWMON2",
    debtSymbol: largest(position, "borrowed") ?? "tUSDC2",
  }
}

/** "Your tWMON2 can be liquidated if the health factor falls below 1.00. Repay tUSDC2 or supply more." Same wording as the detail page. */
export function riskText(card: LendCard): string {
  const now =
    hfTier(card.healthFactor).tier === "liquidatable"
      ? `Your health factor is below 1.00, so your ${card.collateralSymbol} can be liquidated now.`
      : `Your ${card.collateralSymbol} can be liquidated if the health factor falls below 1.00.`
  return `${now} Repay ${card.debtSymbol} or supply more.`
}

/** Links of the list. Supply and Borrow carry the action the detail page opens. */
export const marketHref = (symbol: string, action?: "supply" | "borrow" | "repay"): string =>
  action ? `/lend/${symbol}?action=${action}` : `/lend/${symbol}`
