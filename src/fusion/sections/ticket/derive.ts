/**
 * `deriveTicketState()`: the one pure function behind the Pro ticket (market and limit) and the Lite card.
 * It reads plain values, never a hook, and returns the button, the hint and the details mode of the ticket.
 * First match wins. The order is the table in APP-MAP-03-05 section 0.4. The cards of T-OrderStates,
 * N-Order-States-More and N-Order-States-Mobile are its test table: see `derive.check.ts`.
 *
 * Relative imports only, so the check script compiles this file alone.
 */
import { addDecimal, cmpDecimal, subDecimal } from "../../data/live/swap.math"
import { cleanAmount, fmtBalance, fmtFixed2, fmtOut, fmtPercentFromBps, fmtTyped, isPositive } from "./fmt"

export type TicketVariant = "pro-market" | "pro-limit" | "lite"
export type QuoteStatus = "idle" | "loading" | "ready" | "noRoute" | "error"
export type PairKind = "swap" | "wrap" | "unwrap"

export interface QuoteInput {
  status: QuoteStatus
  /** Expected amount out, decimal. */
  amountOut: string | null
  /** `null` when no source can say: no warning, no block. The live adapter estimates it when the route cannot measure it. */
  priceImpactBps: number | null
  /** `SwapQuote.priceImpactSource`. Only an impact the route measured (`quote`) can block. */
  priceImpactSource: "quote" | "estimate" | null
}

export interface LimitInput {
  market: "loading" | "unavailable" | "ready"
  /** The rate as typed, base denominated. */
  rate: string
  /** Minimum size in base token. `null` keeps the placeholder `[min]`. */
  minSize: string | null
  /** The order size in base token. */
  size: string
  /** The rate crosses the book: the order fills now. */
  cross: "none" | "buyNow" | "sellNow"
}

export interface DeriveInput {
  variant: TicketVariant
  side: "buy" | "sell"
  layout: "desktop" | "mobile"
  crashed: boolean
  submitting: boolean
  loggedIn: boolean
  balancesLoaded: boolean
  /** The tokens of the pair are still loading (N-Trade-Loading). The button reads "Loading". Optional: absent means loaded. */
  pairLoading?: boolean
  paySymbol: string
  receiveSymbol: string
  payIsNative: boolean
  /** The pay amount as typed. */
  amount: string
  /** Available pay balance, decimal. `null` while unknown. */
  payBalance: string | null
  /** MON balance for fees. `null` while unknown. */
  monBalance: string | null
  /** Network fee in MON for the planned transactions. `null` when the app cannot estimate it. */
  feeMon: string | null
  pairKind: PairKind
  quote: QuoteInput
  maxImpactBps: number
  needsApproval: boolean
  limit?: LimitInput
}

export type TicketKind =
  | "crash"
  | "submitting"
  | "loggedOut"
  | "loadingPair"
  | "loadingBalances"
  | "enterAmount"
  | "insufficient"
  | "noMonFee"
  | "wrap"
  | "unwrap"
  | "quoting"
  | "noRoute"
  | "quoteError"
  | "overMaxImpact"
  | "highImpact"
  | "needsApproval"
  | "ready"
  | "limitFindingMarket"
  | "limitUnavailable"
  | "limitEnterRate"
  | "limitBelowMin"
  | "limitReady"

/** How the rows under the wells look. */
export type DetailsMode =
  | "none" // nothing: no amount, no quote
  | "skeleton" // grey bars
  | "quote" // Rate, Price impact, Min. received, Network fee, quote age, Route
  | "fee" // Rate, Network fee, the fee hint, quote age (not enough MON)
  | "wrap" // Type, Network fee
  | "limit" // Expiry, Network fee
  | "limitSkeleton"
  | "limitDash" // Expiry and Network fee read "–"

export interface TicketState {
  kind: TicketKind
  label: string
  /** The primary button takes a click. */
  enabled: boolean
  /** A spinner shows before the label (Getting quote, Finding market, Loading balances). */
  busy: boolean
  details: DetailsMode
  /**
   * `warn`: the grey impact row with "Above 1%". `block`: the row with the "Adjust" link. `gap`: the estimate is above the max, a
   * warning card that keeps the button on.
   */
  impact: "none" | "warn" | "block" | "gap"
  /** Set on "Insufficient": the amount that is missing, in the pay token. */
  need: string | null
  /** "You have 0.00 MON" with "Deposit MON". */
  noMon: boolean
  /** The MON balance for the "You have ... MON" line (set with `noMon`). */
  monHave: string | null
  /** A plain hint line ("Try a smaller amount or another pair."). Replaces the details on a no route card. */
  hint: string | null
  /** The primary action when enabled. */
  action: "swap" | "wrap" | "unwrap" | "limit" | "useMarket" | "login" | "reload" | "none"
  /** Label of the receive well. */
  receiveLabel: "You receive" | "You receive when filled"
  /** `useMarket`: the secondary "Use Market" button. `reload`: the secondary "Reload page" button. */
  secondary: "none" | "useMarket" | "reload"
}

/** "Buy 2,903.70 WMON", "Sell 1,000 WMON", "Swap 100 USDC", "Wrap 100.00 MON". */
export function readyLabel(i: DeriveInput, approve: boolean): string {
  const amount = cleanAmount(i.amount)
  if (i.pairKind === "wrap") return `Wrap ${fmtFixed2(amount)} ${i.paySymbol}`
  if (i.pairKind === "unwrap") return `Unwrap ${fmtFixed2(amount)} ${i.paySymbol}`
  const lead = approve ? "Approve and " : ""
  if (i.variant === "lite") return `${lead}${approve ? "swap" : "Swap"} ${fmtTyped(amount)} ${i.paySymbol}`
  if (i.side === "buy") return `${lead}${approve ? "buy" : "Buy"} ${fmtOut(i.quote.amountOut)} ${i.receiveSymbol}`
  return `${lead}${approve ? "sell" : "Sell"} ${fmtTyped(amount)} ${i.paySymbol}`
}

function base(kind: TicketKind, label: string, patch: Partial<TicketState> = {}): TicketState {
  return {
    kind,
    label,
    enabled: false,
    busy: false,
    details: "none",
    impact: "none",
    need: null,
    noMon: false,
    monHave: null,
    hint: null,
    action: "none",
    receiveLabel: "You receive",
    secondary: "none",
    ...patch,
  }
}

function shortOf(balance: string | null, amount: string): string {
  return subDecimal(cleanAmount(amount), cleanAmount(balance))
}

export function deriveTicketState(i: DeriveInput): TicketState {
  const limit = i.variant === "pro-limit"
  const lim = i.limit
  const amountOk = isPositive(i.amount)
  const insufficient = amountOk && cmpDecimal(cleanAmount(i.amount), cleanAmount(i.payBalance)) > 0
  // Paying with native MON: the amount leaves the wallet first (the wrap), and the fee of every step must still fit in what is left.
  // Otherwise the wrap could confirm and the approve or the swap fail for lack of gas, which leaves the user with WMON.
  const noMon =
    i.monBalance !== null &&
    i.feeMon !== null &&
    (i.payIsNative
      ? amountOk && cmpDecimal(addDecimal(cleanAmount(i.amount), cleanAmount(i.feeMon)), cleanAmount(i.monBalance)) > 0
      : cmpDecimal(cleanAmount(i.monBalance), cleanAmount(i.feeMon)) < 0)
  const monHave = fmtBalance(i.monBalance)
  const receiveLabel: TicketState["receiveLabel"] = limit && lim && lim.cross === "none" ? "You receive when filled" : "You receive"
  const withLabel = (s: TicketState): TicketState => ({ ...s, receiveLabel })

  // 1. Render error.
  if (i.crashed) return base("crash", "Try again", { enabled: true, action: "reload", secondary: "reload" })
  // 2. Submission in flight. The progress block replaces the button, so the label is only a name.
  if (i.submitting) {
    return withLabel(base("submitting", limit ? "Placing limit order" : "Submitting", { details: limit ? "limit" : "quote" }))
  }
  // Logged out: the button opens Log in. The wells stay usable so a visitor can try an amount.
  if (!i.loggedIn) {
    return withLabel(
      base("loggedOut", i.variant === "lite" ? "Log in to swap" : "Log in to trade", {
        enabled: true,
        action: "login",
        details: "none",
      }),
    )
  }
  // The pair or its tokens still load (N-Trade-Loading). A plain disabled "Loading", no spinner, and it beats the balances.
  if (i.pairLoading) return withLabel(base("loadingPair", "Loading"))
  // 3. Balances not loaded.
  if (!i.balancesLoaded) return withLabel(base("loadingBalances", "Loading balances", { busy: true }))

  if (limit && lim) return withLabel(deriveLimit(i, lim, { amountOk, insufficient, noMon }))

  // 4. No amount.
  if (!amountOk) return base("enterAmount", "Enter amount")
  // 5. Amount above the balance.
  if (insufficient) {
    return base("insufficient", `Insufficient ${i.paySymbol}`, {
      need: shortOf(i.payBalance, i.amount),
      details: i.quote.status === "ready" ? "quote" : i.quote.status === "loading" ? "skeleton" : "none",
    })
  }
  // 6. No MON for the network fee.
  if (noMon) {
    return base("noMonFee", "Not enough MON for fees", {
      noMon: true,
      monHave,
      details: i.quote.status === "ready" ? "fee" : i.quote.status === "loading" ? "skeleton" : "none",
    })
  }
  // 7. MON and WMON: 1:1, no route, no quote.
  if (i.pairKind === "wrap" || i.pairKind === "unwrap") {
    return base(i.pairKind, readyLabel(i, false), { enabled: true, details: "wrap", action: i.pairKind })
  }
  // 8. Quote loading.
  if (i.quote.status === "idle" || i.quote.status === "loading") {
    return base("quoting", "Getting quote", { busy: true, details: "skeleton" })
  }
  // 9. No liquidity.
  if (i.quote.status === "noRoute") {
    return base("noRoute", "No route found", { hint: "Try a smaller amount or another pair." })
  }
  // 10. A quote failure that is not "no route". No board draws it.
  if (i.quote.status === "error") {
    return base("quoteError", "Quote unavailable", { hint: "Could not get a quote. Try again in a moment." })
  }
  // 11. Impact above the user's max.
  if (impactOverMax(i.quote, i.maxImpactBps)) {
    return base("overMaxImpact", `Price impact above ${fmtPercentFromBps(i.maxImpactBps)}% max`, { details: "quote", impact: "block" })
  }
  const bps = i.quote.priceImpactBps
  // A measured impact warns above 1%. An estimate shows its card only above the max.
  const impact: TicketState["impact"] =
    bps === null ? "none" : i.quote.priceImpactSource === "estimate" ? (bps > i.maxImpactBps ? "gap" : "none") : bps > 100 ? "warn" : "none"
  // 13. Allowance below the amount.
  if (i.needsApproval && !i.payIsNative) {
    return base("needsApproval", readyLabel(i, true), { enabled: true, details: "quote", impact, action: "swap" })
  }
  // 12 and 14. Ready. A warning row keeps the button on.
  return base(impact === "warn" ? "highImpact" : "ready", readyLabel(i, false), { enabled: true, details: "quote", impact, action: "swap" })
}

function deriveLimit(i: DeriveInput, lim: LimitInput, f: { amountOk: boolean; insufficient: boolean; noMon: boolean }): TicketState {
  // 4. Market lookup.
  if (lim.market === "loading") return base("limitFindingMarket", "Finding market", { busy: true, details: "limitSkeleton" })
  // 5. No limit market (no pool) for the two tokens: the main button opens Market with the same tokens.
  if (lim.market === "unavailable") {
    return base("limitUnavailable", "Use Market", { enabled: true, details: "limitDash", action: "useMarket" })
  }
  // 6. Rate empty or zero.
  if (!isPositive(lim.rate)) return base("limitEnterRate", "Enter rate", { details: "limit" })
  // 7. Amount empty.
  if (!f.amountOk) return base("enterAmount", "Enter amount", { details: "limit" })
  // 8. Amount above the balance.
  if (f.insufficient) {
    return base("insufficient", `Insufficient ${i.paySymbol}`, { need: shortOf(i.payBalance, i.amount), details: "limit" })
  }
  // 9. Size below the market minimum.
  if (lim.minSize !== null && cmpDecimal(cleanAmount(lim.size), cleanAmount(lim.minSize)) < 0) {
    return base("limitBelowMin", "Below minimum size", { details: "none" })
  }
  // 10. No MON for the fee.
  if (f.noMon) return base("noMonFee", "Not enough MON for fees", { noMon: true, monHave: fmtBalance(i.monBalance), details: "limit" })
  // 11. Ready.
  return base("limitReady", "Place limit order", { enabled: true, details: "limit", action: "limit" })
}

/**
 * The route measured an impact above the user's max: the order must not be sent. The USD estimate never blocks, because it also
 * reads a list price that lags the pool.
 */
export function impactOverMax(q: Pick<QuoteInput, "priceImpactBps" | "priceImpactSource">, maxImpactBps: number): boolean {
  return q.priceImpactSource === "quote" && q.priceImpactBps !== null && q.priceImpactBps > maxImpactBps
}

/** True when the Lite/Pro switch and every ticket control must ignore input. */
export function isLockedKind(kind: TicketKind): boolean {
  return kind === "submitting"
}
