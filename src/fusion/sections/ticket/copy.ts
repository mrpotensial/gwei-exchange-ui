/**
 * Toast copy and step text for market orders, wrap, unwrap and the limit order place step. Pure: it returns `ToastInput` values.
 *
 * Success follows the owner decision (BUILD-CONTEXT section 10): title "Swap complete", line "Received X for Y", and the hash only
 * behind the "View on explorer" link. The boards also draw "Buy complete" and "Bought 2,903.70 WMON"; the decision wins.
 * Everything else follows the boards, by view and side: Pro Buy says "Buying WMON" and "Buy failed", Pro Sell says
 * "Selling 1,000 WMON" and "Sell failed", Lite says "Swapping 1,000 MON for USDC" and "Swap failed".
 * The token in every line is the token the wallet really receives (`plan.meta.receives`): with `NATIVE_OUT` "wmon" a swap to MON
 * delivers WMON, so the toast says WMON.
 */
import type { ToastAction, ToastInput } from "@/fusion/ui"

import { fmtFixed2, fmtOut, fmtPercentFromBps, fmtTyped } from "./fmt"

export type OrderKind = "swap" | "wrap" | "unwrap"

export interface OrderCopy {
  kind: OrderKind
  /** The Pro ticket or the Lite card. Decides the words of a swap ("Buying", "Selling", "Swapping"). */
  mode: "pro" | "lite"
  /** The side of a Pro order. Lite is always "buy" here and says "Swap". */
  side: "buy" | "sell"
  layout: "desktop" | "mobile"
  /** Pay amount as typed. */
  amountIn: string
  symbolIn: string
  /** The token the wallet holds at the end (from `plan.meta.receives`, else the receive symbol). */
  symbolOut: string
}

export interface ErrorInfo {
  code: string
  /** MON the failed transaction spent, from the receipt. `null` when nothing was mined. */
  feeSpent: string | null
  slippageBps: number
  /** The step that failed ("wrap", "approve", "swap", "unwrap"). Absent reads as the swap step. */
  stepId?: string
}

export const EXPLORER_LABEL = "View on explorer"

export function explorerAction(href: string | null): ToastAction[] {
  return href ? [{ label: EXPLORER_LABEL, href, external: true, variant: "link" }] : []
}

/** The noun of a swap order in a title: "Buy", "Sell" or "Swap" (Lite). Wrap and unwrap keep their own. */
export function orderNoun(c: Pick<OrderCopy, "kind" | "mode" | "side">): string {
  if (c.kind === "wrap") return "Wrap"
  if (c.kind === "unwrap") return "Unwrap"
  return c.mode === "lite" ? "Swap" : c.side === "buy" ? "Buy" : "Sell"
}

/**
 * The text of the swap step of the progress block: Pro Buy "Buying WMON", Pro Sell "Selling WMON", Lite "Swapping to USDC".
 * The ticket owns it, because the data layer does not know the view or the side.
 */
export function swapStepText(c: Pick<OrderCopy, "mode" | "side" | "symbolIn" | "symbolOut">): { label: string; doneLabel: string; failedLabel: string } {
  if (c.mode === "lite") return { label: `Swapping to ${c.symbolOut}`, doneLabel: `Swapped to ${c.symbolOut}`, failedLabel: "Swap failed" }
  if (c.side === "buy") return { label: `Buying ${c.symbolOut}`, doneLabel: `Bought ${c.symbolOut}`, failedLabel: "Buy failed" }
  return { label: `Selling ${c.symbolIn}`, doneLabel: `Sold ${c.symbolIn}`, failedLabel: "Sell failed" }
}

/**
 * The pending toast. Pro Buy: "Buying WMON". Pro Sell: "Selling 1,000 WMON". Both with "Waiting for confirmation".
 * Lite desktop: "Swapping 1,000 MON for USDC" and "Waiting for confirmation on Monad". Lite mobile: "Swapping 1,000 MON" and
 * "For USDC, waiting for confirmation". A retry reads the same (the boards draw no "Retrying" title); a Lite retry after a wrap pays in WMON.
 */
export function pendingCopy(c: OrderCopy): ToastInput {
  const base = pendingText(c)
  // Desktop: only the Lite swap toast has the close button (N-Order-Lite-Submitting). Mobile toasts always have it.
  return c.layout === "desktop" ? { ...base, dismissible: c.mode === "lite" && c.kind === "swap" } : base
}

function pendingText(c: OrderCopy): ToastInput {
  if (c.kind === "wrap") return { title: `Wrapping ${fmtTyped(c.amountIn)} MON`, line: "Waiting for confirmation" }
  if (c.kind === "unwrap") return { title: `Unwrapping ${fmtTyped(c.amountIn)} WMON`, line: "Waiting for confirmation" }
  if (c.mode === "pro") {
    return c.side === "buy"
      ? { title: `Buying ${c.symbolOut}`, line: "Waiting for confirmation" }
      : { title: `Selling ${fmtTyped(c.amountIn)} ${c.symbolIn}`, line: "Waiting for confirmation" }
  }
  if (c.layout === "mobile") return { title: `Swapping ${fmtTyped(c.amountIn)} ${c.symbolIn}`, line: `For ${c.symbolOut}, waiting for confirmation` }
  return { title: `Swapping ${fmtTyped(c.amountIn)} ${c.symbolIn} for ${c.symbolOut}`, line: "Waiting for confirmation on Monad" }
}

export function stillConfirmingCopy(layout: "desktop" | "mobile" = "desktop"): ToastInput {
  return { title: "Still confirming", line: layout === "mobile" ? "Taking longer than usual." : "Taking longer than usual" }
}

export function successCopy(c: OrderCopy, amountOut: string | null): ToastInput {
  const mobile = c.layout === "mobile"
  // Desktop: the Pro Buy and Sell success toasts have the close button (T-Buy-4-Done, N-Order-Sell-Done). Lite, wrap and unwrap have none.
  // The flag is always set on desktop, because an update keeps the value of the progress toast it replaces. Mobile toasts always have it.
  const dismissible = mobile ? undefined : c.mode === "pro" && c.kind === "swap"
  if (c.kind === "wrap") {
    return mobile
      ? { title: `Received ${fmtFixed2(c.amountIn)} WMON`, line: "Wrapped MON", dismissible }
      : { title: "Wrap complete", line: `Wrapped ${fmtFixed2(c.amountIn)} MON to WMON`, dismissible }
  }
  if (c.kind === "unwrap") {
    return mobile
      ? { title: `Received ${fmtFixed2(c.amountIn)} MON`, line: "Unwrapped WMON", dismissible }
      : { title: "Unwrap complete", line: `Unwrapped ${fmtFixed2(c.amountIn)} WMON to MON`, dismissible }
  }
  const received = amountOut ? `${fmtOut(amountOut)} ${c.symbolOut}` : c.symbolOut
  // Mobile: one short line, so the toast stays on two lines and keeps the board height (TM-Buy-Done).
  return mobile
    ? { title: "Swap complete", line: `Received ${received}`, dismissible }
    : { title: "Swap complete", line: `Received ${received} for ${fmtTyped(c.amountIn)} ${c.symbolIn}`, dismissible }
}

export function cancelledCopy(c: OrderCopy): ToastInput {
  return { title: `${orderNoun(c)} cancelled`, line: "Signing was cancelled. Nothing was sent." }
}

export interface FailedCopy {
  title: string
  /** The plain line (mobile, and every reason that has no slippage link). */
  line: string
  /** Desktop revert: the line is `lead` followed by a link that opens the slippage settings. */
  lead: string | null
  link: string | null
  deposit: boolean
  /** Mobile revert: add the "Slippage" action. */
  slippageAction: boolean
}

/**
 * Error toast copy. The boards differ by layout: the desktop line reads "Price moved past your 0.5% slippage" with the
 * "0.5% slippage" link inside the line (N-Order-Failed, N-Order-Partial). The mobile Pro line adds "Only the network fee was spent."
 * and the toast has a "Slippage" action (N-Order-Failed-Mobile). The mobile Lite line stops at the slippage (N-Order-Partial-Mobile).
 * The 448 px desktop toast has no room for the fee sentence. The title follows the view and side: "Buy failed", "Sell failed", "Swap failed".
 */
export function failedCopy(c: OrderCopy, e: ErrorInfo, layout: "desktop" | "mobile"): FailedCopy {
  const title = `${orderNoun(c)} failed`
  const plain = (line: string, deposit = false): FailedCopy => ({ title, line, lead: null, link: null, deposit, slippageAction: false })
  if (e.code === "insufficient_gas") return plain(layout === "mobile" ? "No MON for the network fee." : "No MON for the network fee", true)
  if (e.code === "reverted") {
    // Only the swap step moves with the price. A wrap, an approve or an unwrap that reverts says so, not "slippage".
    const swapStep = (e.stepId ?? "swap") === "swap"
    // `feeSpent` is null when nothing was mined: the transaction failed its check before it was sent.
    const sent = e.feeSpent !== null
    if (c.kind !== "swap" || !swapStep) return plain(sent ? "The transaction reverted" : "This step would fail, so it was not sent.")
    const slip = `${fmtPercentFromBps(e.slippageBps)}% slippage`
    if (layout === "desktop") return { title, line: `Price moved past your ${slip}`, lead: "Price moved past your ", link: slip, deposit: false, slippageAction: false }
    // Lite can fail after a wrap, so the fee sentence would be wrong there: its line stops at the slippage (N-Order-Partial-Mobile).
    const tail = c.mode === "lite" ? "" : sent ? " Only the network fee was spent." : " The swap was not sent."
    return { title, line: `Price moved past your ${slip}.${tail}`, lead: null, link: null, deposit: false, slippageAction: true }
  }
  if (e.code === "network" || e.code === "timeout" || e.code === "unavailable") return plain("Could not reach the network. Nothing was sent.")
  return plain("Something went wrong. Check your wallet before you try again.")
}

export interface LimitCopy {
  side: "buy" | "sell"
  size: string
  baseSymbol: string
  rate: string
}

export function placingCopy(): ToastInput {
  return { title: "Placing limit order", line: "Waiting for confirmation" }
}

export function placedCopy(c: LimitCopy): ToastInput {
  return { title: "Limit order placed", line: `${c.side === "buy" ? "Buy" : "Sell"} ${fmtOut(c.size)} ${c.baseSymbol} at ${c.rate}` }
}

export function placeFailedCopy(code: string, c: { baseSymbol: string; maxSize: string | null; minSize: string | null }): { title: string; line: string } {
  const title = "Limit order failed"
  if (code === "above_max_size") return { title, line: `Size is above the ${c.maxSize ? fmtOut(c.maxSize) : "[max]"} ${c.baseSymbol} maximum` }
  if (code === "below_min_size") return { title, line: `Limit orders need at least ${c.minSize ? fmtOut(c.minSize) : "[min]"} ${c.baseSymbol}` }
  if (code === "limit_unavailable") return { title, line: `Limit orders are not available for ${c.baseSymbol}` }
  if (code === "insufficient_gas") return { title, line: "No MON for the network fee" }
  if (code === "insufficient_balance") return { title, line: "Not enough balance for this order" }
  return { title, line: "Something went wrong. Nothing was spent." }
}
