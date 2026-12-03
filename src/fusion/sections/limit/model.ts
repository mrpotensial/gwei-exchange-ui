/**
 * Pure helpers for the limit section: row models, labels and the toast copy. No React, no data calls.
 * Copy source: design-v2/docs/04-limit-order.md and N-Order-Toasts-Limit in 05-order-states.md.
 */
import { MISSING, formatAmount, formatTime } from "@/fusion/lib/format"
import { getMode, type FillRow, type LimitEvent, type LimitFill, type LimitOrder, type OrderHistoryRow, type PairRef } from "@/fusion/data"
import { mulDec } from "@/fusion/data/decimal-math"

export type LimitLayout = "desktop" | "mobile"
export type HistorySub = "orders" | "fills"

/** "3,030.30": two decimals at least, up to six. */
export function fmtAmount(value: string | null | undefined): string {
  return formatAmount(value, { minDecimals: 2, maxDecimals: 6 })
}

/** "0.033000": six decimals at least, up to eight for a tiny rate. */
export function fmtRate(value: string | null | undefined): string {
  return formatAmount(value, { minDecimals: 6, maxDecimals: 8 })
}

/** "40%": whole percent. */
export function fmtPercent(value: number): string {
  return `${Math.round(value)}%`
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]

/**
 * Time zone of the history stamps. Real rows show in the device zone. The mock fixtures are authored as the board moment
 * (6 Oct 02:09, which is UTC), so a mock source shows UTC and every viewer sees the board times. A live limit and portfolio
 * source never use UTC.
 */
export function historyTimeZone(): "device" | "utc" {
  return getMode("limit") === "mock" || getMode("portfolio") === "mock" ? "utc" : "device"
}

const pad2 = (n: number) => String(n).padStart(2, "0")

/** "6 Oct 02:09" (the boards show this shape). The zone comes from `historyTimeZone()`. */
export function fmtStamp(ms: number): string {
  const d = new Date(ms)
  if (Number.isNaN(d.getTime())) return MISSING
  if (historyTimeZone() === "utc") return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${pad2(d.getUTCHours())}:${pad2(d.getUTCMinutes())}`
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${formatTime(d, { seconds: false })}`
}

export function baseSymbol(pairLabel: string): string {
  return pairLabel.split(" / ")[0] ?? pairLabel
}

export function quoteSymbol(pairLabel: string): string {
  return pairLabel.split(" / ")[1] ?? ""
}

export const sameAddress = (a: string | undefined, b: string | undefined): boolean => !!a && !!b && a.toLowerCase() === b.toLowerCase()

/**
 * An order belongs to a pair when its base and quote tokens both match: the ticket opens any pair, so WMON / USDC and WMON / MON
 * orders must not mix. A missing pair matches every order.
 */
export function matchesPair(order: Pick<LimitOrder, "pair">, pair?: PairRef): boolean {
  return !pair || (sameAddress(order.pair.base, pair.base) && sameAddress(order.pair.quote, pair.quote))
}

// Order rows ---------------------------------------------------------------------------------------------------

export interface OpenOrderView {
  order: LimitOrder
  sideLabel: "Buy" | "Sell"
  amount: string
  price: string
  percent: number
  /** "1,212.12 / 3,030.30" for a part filled order, else `null`. */
  partText: string | null
  /** "Cancel order, Buy 3,030.30 WMON at 0.033000". */
  aria: string
}

export function openOrderView(order: LimitOrder): OpenOrderView {
  const sideLabel = order.side === "buy" ? "Buy" : "Sell"
  const base = baseSymbol(order.pairLabel)
  const percent = order.filledPercent
  return {
    order,
    sideLabel,
    amount: fmtAmount(order.size),
    price: fmtRate(order.rate),
    percent,
    partText: percent > 0 ? `${fmtAmount(order.filledSize)} / ${fmtAmount(order.size)}` : null,
    aria: `Cancel order, ${sideLabel} ${fmtAmount(order.size)} ${base} at ${fmtRate(order.rate)}`,
  }
}

// History rows -------------------------------------------------------------------------------------------------

export const STATUS_LABEL: Record<OrderHistoryRow["status"], string> = {
  filled: "Filled",
  partial: "Partly filled",
  cancelled: "Cancelled",
  failed: "Failed",
}

/** A limit order from the limit service as a history row (the same shape the portfolio service uses). */
export function orderToHistoryRow(o: LimitOrder): OrderHistoryRow {
  return {
    id: o.id,
    time: o.createdAt,
    kind: "limit",
    side: o.side,
    pairLabel: o.pairLabel,
    size: o.size,
    price: o.rate,
    filledPercent: o.filledPercent,
    status: o.status === "open" ? "partial" : o.status,
    txHash: o.placeTx,
  }
}

export function fillToRow(f: LimitFill): FillRow {
  return { id: f.id, time: f.time, pairLabel: f.pairLabel, side: f.side, size: f.size, price: f.price, total: f.total, fee: f.fee, txHash: f.txHash }
}

/**
 * Merge the limit service rows with the portfolio rows (market orders). The limit service is the source for limit rows,
 * so a limit row from the portfolio service is dropped. Newest first. Ids are unique.
 */
export function mergeHistory(limitRows: readonly OrderHistoryRow[], portfolioRows: readonly OrderHistoryRow[], limitOn: boolean): OrderHistoryRow[] {
  const rows = limitOn ? [...limitRows, ...portfolioRows.filter((r) => r.kind !== "limit")] : [...portfolioRows.filter((r) => r.kind !== "limit")]
  const seen = new Set<string>()
  return rows
    .filter((r) => (seen.has(r.id) ? false : (seen.add(r.id), true)))
    .sort((a, b) => b.time - a.time)
}

export function mergeFills(limitRows: readonly FillRow[], portfolioRows: readonly FillRow[]): FillRow[] {
  const seen = new Set<string>()
  return [...limitRows, ...portfolioRows]
    .filter((r) => (seen.has(r.id) ? false : (seen.add(r.id), true)))
    .sort((a, b) => b.time - a.time)
}

export function fmtFee(fee: string | null): string {
  return fee === null ? MISSING : `≈ ${formatAmount(fee, { maxDecimals: 6 })} MON`
}

/** The fee without its unit, for the narrow Fills table whose header says "Fee (MON)": "0.0021", or the missing mark. */
export function fmtFeeShort(fee: string | null): string {
  return fee === null ? MISSING : formatAmount(fee, { maxDecimals: 6 })
}

/** "[0x…]" until a hash exists, then "0x7c1e…a94b". */
export const TX_PLACEHOLDER = "[0x…]"

// Toast copy ---------------------------------------------------------------------------------------------------

export interface ToastCopy {
  title: string
  line: string
  /** Third part of the fill toast on other pages: "WMON / USDC · 0.033000" (N-Limit-Filled-Markets). */
  detail?: string
}

/** The number in "Limit order 40% filled". */
const pct = (n: number) => `${Math.round(n)}%`

export const COPY = {
  placing: { title: "Placing limit order", line: "Waiting for confirmation" } as ToastCopy,
  cancelling: { title: "Cancelling order", line: "Waiting for confirmation" } as ToastCopy,
}

/** "Buy 3,030.30 WMON at 0.033000" / "Sell 1,000.00 WMON at 0.035700". */
export function placedCopy(order: Pick<LimitOrder, "side" | "size" | "rate" | "pairLabel">): ToastCopy {
  return {
    title: "Limit order placed",
    line: `${order.side === "buy" ? "Buy" : "Sell"} ${fmtAmount(order.size)} ${baseSymbol(order.pairLabel)} at ${fmtRate(order.rate)}`,
  }
}

/**
 * Fill toast. `where` is `trade` on the Trade and Portfolio pages ("3,030.30 WMON is in your wallet") and `other` on every
 * other page, where the line says what traded ("3,030.30 WMON for 100.00 USDC", N-Limit-Filled-Markets).
 */
export function fillCopy(event: Pick<LimitEvent, "kind" | "order" | "received">, where: "trade" | "other"): ToastCopy {
  const { order, received } = event
  const base = baseSymbol(order.pairLabel)
  const quote = quoteSymbol(order.pairLabel)
  const buy = order.side === "buy"
  if (event.kind === "partial") {
    return {
      title: `Limit order ${pct(order.filledPercent)} filled`,
      line: buy ? `${fmtAmount(order.filledSize)} ${base} at ${fmtRate(order.rate)}` : `Sold ${fmtAmount(order.filledSize)} ${base} at ${fmtRate(order.rate)}`,
    }
  }
  const got = received ? `${fmtAmount(received.amount)} ${received.symbol}` : `${fmtAmount(order.size)} ${base}`
  if (where === "other" && buy) {
    // size times rate, to cents: 3,030.30 at 0.033000 is 99.9999, shown as 100.00 as on the board.
    const spent = formatAmount(mulDec(order.size, order.rate), { minDecimals: 2, maxDecimals: 2 })
    return { title: "Limit order filled", line: `${fmtAmount(order.size)} ${base} for ${spent} ${quote}`, detail: `${order.pairLabel} · ${fmtRate(order.rate)}` }
  }
  return { title: "Limit order filled", line: `${got} is in your wallet` }
}

/** The funds that came back after a cancel: what the order still held. */
export function cancelledCopy(order: Pick<LimitOrder, "reserved" | "filledPercent">): ToastCopy {
  const back = `${fmtAmount(order.reserved.amount)} ${order.reserved.symbol} is back in your wallet`
  return { title: order.filledPercent > 0 ? `Order cancelled, ${pct(order.filledPercent)} filled` : "Order cancelled", line: back }
}

/** Place failure. `max` is the size limit when the service knows it, else the board keeps the placeholder. */
export function placeFailedCopy(code: string | undefined, layout: LimitLayout, max?: string | null, baseSym = "WMON", min?: string | null): ToastCopy {
  const nothing = layout === "mobile" ? " Nothing was spent." : ""
  if (code === "above_max_size") return { title: "Limit order failed", line: `Size is above the ${max ? fmtAmount(max).replace(/\.00$/, "") : "[max]"} ${baseSym} maximum${layout === "mobile" ? "." : ""}${nothing}` }
  if (code === "below_min_size") return { title: "Limit order failed", line: `Limit orders need at least ${min ? fmtAmount(min).replace(/\.00$/, "") : "[min]"} ${baseSym}.${nothing}` }
  if (code === "insufficient_balance") return { title: "Limit order failed", line: `Not enough balance.${nothing}` }
  if (code === "insufficient_gas") return { title: "Limit order failed", line: `Not enough MON for fees.${nothing}` }
  return { title: "Limit order failed", line: `The order did not go through.${nothing}` }
}

export function cancelFailedCopy(layout: LimitLayout): ToastCopy {
  return { title: "Couldn't cancel order", line: layout === "mobile" ? "It may have filled first." : "It may have filled first" }
}
