"use client"

/**
 * `useTicket`: every value and action behind the Pro ticket and the Lite card. The components only draw.
 * It reads the data hooks (`@/fusion/data`), keeps the draft (amount, tokens, rate, slippage), calls `deriveTicketState()`
 * and runs the orders (swap, wrap, unwrap, limit place) with the plan runner.
 */
import { useQueryClient } from "@tanstack/react-query"
import { useRouter } from "next/navigation"
import { createElement, Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react"

import {
  isAddress,
  isEnabled,
  keys,
  sameAddress,
  useActiveAddress,
  useAllowance,
  useExplorer,
  useFetchSwapQuote,
  useHideBalances,
  useIsLoggedIn,
  useLimitMarket,
  useNetwork,
  useOrderBook,
  usePairStats,
  usePlaceLimit,
  usePortfolioBalances,
  usePrefs,
  useService,
  useSetPrefs,
  useSwapFee,
  useSwapQuote,
  useSwapRun,
  useToken,
  useTradeDefaults,
  useTradeView,
  type Address,
  type PairRef,
  type PlanState,
  type SwapPlanParams,
  type SwapQuote,
  type Token,
  type TxOutcome,
  type TxPlan,
} from "@/fusion/data"
import { ESSENTIAL_TOKENS } from "@/config/tokens"
import { MON_FEE_RESERVE, NATIVE_ADDRESS, NATIVE_OUT, NETWORK_KEY, QUOTE_DEBOUNCE_MS, WMON_ADDRESSES } from "@/fusion/lib/constants"
import { formatAmount, formatPct, formatUsd, MISSING } from "@/fusion/lib/format"
import { secondsSince, useNow } from "@/fusion/lib/time"
import { tradePath } from "@/fusion/shell/routes"
import { openDeposit, openLogin, overlays } from "@/fusion/state/overlays"
import { LinkButton, toast, type ToastInput, type ToastKind } from "@/fusion/ui"
import { getToasts } from "@/fusion/ui/toast-store"

import { useBookTap } from "@/fusion/state/bookTap"
import { registrySymbol, symbolText, usdcAddress } from "../trade/lib"

import { limitToast } from "../limit/notify"
import { openSlippagePopover, useTicketBridge, useTicketLockStore } from "./bridge"
import {
  cancelledCopy,
  explorerAction,
  failedCopy,
  pendingCopy,
  orderNoun,
  stillConfirmingCopy,
  successCopy,
  swapStepText,
  type OrderCopy,
} from "./copy"
import { deriveTicketState, impactOverMax, type DeriveInput, type PairKind, type QuoteStatus, type TicketState, type TicketVariant } from "./derive"
import { cleanAmount, fmtBalance, fmtImpact, fmtLimitRate, fmtOut, fmtPercentFromBps, fmtRate, invert, isPositive, pctFrom, portionOf } from "./fmt"
import { addDecimal, cmpDecimal, divDecimal, mulDecimal, subDecimal, truncateDecimal } from "../../data/live/swap.math"

export type Side = "buy" | "sell"
export type TicketLayout = "desktop" | "mobile"
export type TicketMode = "pro" | "lite"

export interface TokenView {
  address: Address
  symbol: string
  logoUrl: string | null
  decimals: number
  isNative: boolean
  /** A token that no source knows. The chip shows the address and a "?" icon. */
  unknown?: boolean
}

const MON_FALLBACK: TokenView = { address: NATIVE_ADDRESS as Address, symbol: "MON", logoUrl: null, decimals: 18, isNative: true }

/** Logos of the tokens the app ships (`src/config/tokens.ts`). The live market list drops the wrong Monad logo that the backend puts on USDC and leaves `null`. */
const SHIPPED_LOGOS = new Map<string, string>(
  Object.values(ESSENTIAL_TOKENS)
    .flatMap((network) => Object.values(network))
    .filter((t): t is typeof t & { logoUrl: string } => !!t.logoUrl)
    .map((t) => [t.address.toLowerCase(), t.logoUrl]),
)

function toView(t: Token | null | undefined): TokenView | null {
  if (!t) return null
  const symbol = symbolText(t.symbol, t.address)
  if (symbol !== t.symbol) return { address: t.address, symbol, logoUrl: null, decimals: t.decimals, isNative: t.isNative, unknown: true }
  return { address: t.address, symbol, logoUrl: t.logoUrl ?? SHIPPED_LOGOS.get(t.address.toLowerCase()) ?? null, decimals: t.decimals, isNative: t.isNative }
}

/** How long the failed progress block of the Lite card stays before the card settles (Lite `failing` phase). */
const FAILED_BLOCK_MS = 1600
/** "Rate set from order book" shows this long on the limit rate note. */
const BOOK_NOTE_MS = 2000

function useDebounced<T>(value: T, ms: number): T {
  const [v, setV] = useState(value)
  useEffect(() => {
    const id = setTimeout(() => setV(value), ms)
    return () => clearTimeout(id)
  }, [value, ms])
  return v
}

export interface StepRow {
  id: string
  label: string
  status: "idle" | "active" | "done" | "failed" | "skipped"
}

function stepRows(state: PlanState, failed: boolean, swapText: ReturnType<typeof swapStepText> | null = null): StepRow[] {
  return state.steps
    .filter((s) => s.status !== "skipped")
    .map((s) => {
      const status: StepRow["status"] =
        s.status === "confirmed" ? "done" : s.status === "failed" ? "failed" : s.status === "signing" || s.status === "submitted" ? "active" : "idle"
      // The ticket owns the text of the swap step ("Buying WMON", "Selling WMON", "Swapping to USDC"): it knows the view and the side.
      const text = s.id === "swap" && swapText ? swapText : s
      // While the order runs a finished step keeps its participle ("Wrapping 1,000 MON"). After a failure the finished steps use past tense.
      const label = failed ? (s.status === "confirmed" ? text.doneLabel : s.status === "failed" ? text.failedLabel : text.label) : text.label
      return { id: s.id, label, status }
    })
}

export interface UseTicketOptions {
  pair: PairRef
  layout: TicketLayout
  mode: TicketMode
}

/** A quote older than this is replaced before an order uses its minimum (the refresh runs every 10 s). */
const QUOTE_MAX_AGE_MS = 15_000

/**
 * The side to keep when a token pick in the ticket opens another pair. The Trade page mounts a new ticket for the new pair, so the
 * pick leaves its side here and the next ticket takes it once.
 */
let carriedSide: Side | null = null

export function useTicket({ pair, layout, mode }: UseTicketOptions) {
  const desktop = layout === "desktop"
  const loggedIn = useIsLoggedIn()
  const network = useNetwork()
  const activeAddress = useActiveAddress()
  const explorer = useExplorer()
  const hide = useHideBalances()
  const router = useRouter()
  const { set: setTradeView } = useTradeView()

  // Pair and tokens -------------------------------------------------------------------------------------------
  const stats = usePairStats(pair)
  const balances = usePortfolioBalances()
  const wmonAddress = WMON_ADDRESSES[NETWORK_KEY[network]].toLowerCase() as Address
  const monToken = useToken(NATIVE_ADDRESS as Address).data
  const wmonToken = useToken(wmonAddress).data

  const [side, setSideState] = useState<Side>(() => {
    const s = carriedSide ?? "buy"
    carriedSide = null
    return s
  })
  // The Lite card after a failed swap that followed a wrap: the pay token is now WMON (the "partial" state).
  const [partialRaw, setPartial] = useState<{ amount: string } | null>(null)
  // The MON that a plan wrapped before a later step failed or was cancelled (Pro and Lite). The wallet now holds this much WMON, so Retry and
  // the next order pay from WMON: a new plan from MON would wrap the same amount a second time.
  const [wrappedHeld, setWrappedHeld] = useState<{ amount: string } | null>(null)
  const [failedBlock, setFailedBlock] = useState(false)
  // The card keeps its old pay token and details while the failed steps show (the `failing` phase), then settles on WMON.
  // `partialRaw` is the fact (Retry reads it); `partial` is what the card draws.
  const partial = failedBlock ? null : partialRaw
  const [payOverride, setPayOverride] = useState<Address | null>(null)
  const [receiveOverride, setReceiveOverride] = useState<Address | null>(null)
  const pairKey = `${pair.base}|${pair.quote}`
  useEffect(() => {
    setPayOverride(null)
    setReceiveOverride(null)
    setPartial(null)
    setWrappedHeld(null)
  }, [pairKey])

  const baseView = toView(stats.data?.pair.base)
  const quoteView = toView(stats.data?.pair.quote)

  const lite = mode === "lite"
  const baseAddr = pair.base.toLowerCase() as Address
  const quoteAddr = pair.quote.toLowerCase() as Address

  // Default tokens of each variant.
  // Lite (the URL rule): the card pays `from`, or the quote token of the page, and receives the base token of the page. The Trade page
  // passes `from` as the quote of the Lite pair, so both cases are `quoteAddr`. A pair of one token (from = base) pays MON instead.
  const litePay: Address = sameAddress(quoteAddr, baseAddr) ? (NATIVE_ADDRESS as Address) : quoteAddr
  const defaultPay: Address = lite ? litePay : side === "buy" ? quoteAddr : baseAddr
  const defaultReceive: Address = lite ? baseAddr : side === "buy" ? baseAddr : quoteAddr
  const payAddr = payOverride ?? defaultPay
  const receiveAddr = receiveOverride ?? defaultReceive

  const payAddress: Address = partial ? wmonAddress : payAddr

  const known = useMemo(() => {
    const map = new Map<string, TokenView>()
    const put = (t: TokenView | null) => {
      if (t) map.set(t.address.toLowerCase(), t)
    }
    for (const r of balances.data?.rows ?? []) put(toView(r.token))
    put(baseView)
    put(quoteView)
    put(toView(monToken))
    put(toView(wmonToken))
    return map
  }, [balances.data, baseView, quoteView, monToken, wmonToken])
  const fallbackPayQuery = useToken(known.has(payAddress.toLowerCase()) ? null : payAddress)
  const fallbackReceiveQuery = useToken(known.has(receiveAddr.toLowerCase()) ? null : receiveAddr)
  const fallbackPay = fallbackPayQuery.data
  const fallbackReceive = fallbackReceiveQuery.data
  const tokenOf = useCallback(
    (a: Address): TokenView => {
      const k = known.get(a.toLowerCase())
      if (k) return k
      if (sameAddress(a, NATIVE_ADDRESS)) return MON_FALLBACK
      if (fallbackPay && sameAddress(fallbackPay.address, a)) return toView(fallbackPay) as TokenView
      if (fallbackReceive && sameAddress(fallbackReceive.address, a)) return toView(fallbackReceive) as TokenView
      // While the token loads, a token the app ships shows its registry symbol and logo (N-Trade-Loading) instead of "…".
      return { address: a, symbol: registrySymbol(a) ?? "…", logoUrl: SHIPPED_LOGOS.get(a.toLowerCase()) ?? null, decimals: 18, isNative: false }
    },
    [known, fallbackPay, fallbackReceive],
  )

  const pay = tokenOf(payAddress)
  const chosenReceive = tokenOf(receiveAddr)
  // `NATIVE_OUT` is "wmon": a swap to MON delivers WMON, so the ticket names WMON. A WMON to MON order is an unwrap and delivers MON.
  const receiveIsWmonOut = chosenReceive.isNative && NATIVE_OUT === "wmon" && !sameAddress(payAddress, wmonAddress)
  const receive = receiveIsWmonOut ? tokenOf(wmonAddress) : chosenReceive
  const pairKind: PairKind =
    pay.isNative && sameAddress(receive.address, wmonAddress) ? "wrap" : sameAddress(pay.address, wmonAddress) && receive.isNative ? "unwrap" : "swap"
  // The tokens of the card load: Pro waits for the pair, Lite for the two tokens it shows (N-Trade-Loading).
  const pairLoading = lite ? fallbackPayQuery.isLoading || fallbackReceiveQuery.isLoading : stats.isPending
  // Lite only: the USD lines and the token cards under the card read the price and the 24h change of the two tokens.
  const payMarket = useToken(lite ? pay.address : null).data ?? null
  const receiveMarket = useToken(lite ? receive.address : null).data ?? null
  const baseSymbol = baseView?.symbol ?? "…"
  const quoteSymbol = quoteView?.symbol ?? "…"

  // Order type -------------------------------------------------------------------------------------------------
  const prefs = usePrefs()
  const setPrefs = useSetPrefs()
  const limitOn = isEnabled("limit")
  const orderType: "market" | "limit" = !lite && limitOn && prefs.data?.orderType === "limit" ? "limit" : "market"
  const isLimit = orderType === "limit"
  const variant: TicketVariant = lite ? "lite" : isLimit ? "pro-limit" : "pro-market"
  const setOrderType = (t: "market" | "limit") => setPrefs.mutate({ orderType: t })

  // Draft ------------------------------------------------------------------------------------------------------
  const [marketAmount, setMarketAmount] = useState("")
  const [limitAmount, setLimitAmount] = useState("")
  const amount = isLimit ? limitAmount : marketAmount
  const setAmount = (v: string) => {
    setKeptMon(false)
    if (isLimit) setLimitAmount(v)
    else setMarketAmount(v)
  }
  const [keptMon, setKeptMon] = useState(false)
  // "0.01 MON kept for network fees" belongs to the amount that Max filled: a new pay token (flip, Buy and Sell) clears it.
  useEffect(() => setKeptMon(false), [payAddress])
  const debouncedAmount = useDebounced(amount, QUOTE_DEBOUNCE_MS)

  const setSide = (s: Side) => {
    setSideState(s)
    setPayOverride(null)
    setReceiveOverride(null)
  }

  // Slippage: the active preset seeds it. A change applies to this order only.
  const defaults = useTradeDefaults().data
  const [slipOverride, setSlipOverride] = useState<{ slippageBps: number; maxImpactBps: number } | null>(null)
  const seedKey = defaults ? `${defaults.slippageBps}|${defaults.maxPriceImpactBps}` : ""
  useEffect(() => setSlipOverride(null), [seedKey])
  const slippageBps = slipOverride?.slippageBps ?? defaults?.slippageBps ?? 50
  const maxImpactBps = slipOverride?.maxImpactBps ?? defaults?.maxPriceImpactBps ?? 500

  // Balances ---------------------------------------------------------------------------------------------------
  const rows = balances.data?.rows
  const balancesLoaded = loggedIn ? balances.isSuccess : true
  const balanceOf = (a: Address): string | null => {
    if (!loggedIn) return null
    const row = rows?.find((r) => sameAddress(r.token.address, a))
    return row ? row.available : balances.isSuccess ? "0" : null
  }
  let payBalance = balanceOf(pay.address)
  // After a wrap that was followed by a failed swap the wallet holds the wrapped amount. The balance query can lag behind the wrap.
  if (partial && payBalance !== null && sameAddress(pay.address, wmonAddress) && cmpDecimal(payBalance, partial.amount) < 0) payBalance = partial.amount
  const receiveBalance = balanceOf(receive.address)
  const monBalance = balanceOf(NATIVE_ADDRESS as Address)

  // Quote ------------------------------------------------------------------------------------------------------
  const swapOn = isEnabled("swap")
  const cleaned = cleanAmount(debouncedAmount)
  const quoteWanted = !isLimit && swapOn && isPositive(debouncedAmount) && !sameAddress(pay.address, receive.address)
  const submittingFlag = useRef(false)
  const [locked, setLockedState] = useState(false)
  const quoteQuery = useSwapQuote(
    quoteWanted ? { tokenIn: pay.address, tokenOut: sameAddress(receive.address, wmonAddress) && pay.isNative ? wmonAddress : receive.address, amountIn: cleaned, slippageBps, maxPriceImpactBps: maxImpactBps } : null,
    { enabled: !locked },
  )
  const quote: SwapQuote | null = quoteQuery.data ?? null
  const typedChanged = cleanAmount(amount) !== cleaned
  const quoteError = quoteQuery.isError ? (quoteQuery.error as { code?: string } | null) : null
  let quoteStatus: QuoteStatus = "idle"
  if (quoteWanted || (isPositive(amount) && !isLimit)) {
    if (typedChanged || (quoteQuery.isPlaceholderData && !locked)) quoteStatus = "loading"
    else if (quoteQuery.isError) quoteStatus = quoteError?.code === "no_route" ? "noRoute" : "error"
    else if (quote) quoteStatus = "ready"
    else quoteStatus = quoteQuery.isPending && quoteWanted ? "loading" : "idle"
    // A wrap or an unwrap needs no quote.
    if (pairKind !== "swap") quoteStatus = "ready"
    else if (!swapOn) quoteStatus = "error"
    else if (sameAddress(pay.address, receive.address)) quoteStatus = "noRoute"
  }
  const quoteFresh = quoteQuery.dataUpdatedAt

  // Allowance and fee --------------------------------------------------------------------------------------------
  const allowToken: Address = pay.isNative ? wmonAddress : pay.address
  const allowance = useAllowance(pairKind === "swap" && !isLimit && quoteWanted ? allowToken : null, quoteWanted ? cleaned : null)
  const needsApproval = pairKind === "swap" && !!allowance.data && !allowance.data.sufficient
  const unwrapAfter = NATIVE_OUT === "unwrap" && receive.isNative && pairKind === "swap"
  const txCount = isLimit ? 1 : pairKind === "swap" ? (pay.isNative ? 1 : 0) + (needsApproval ? 1 : 0) + 1 + (unwrapAfter ? 1 : 0) : 1
  const feeQuery = useSwapFee(txCount, { enabled: loggedIn || swapOn })
  const feeMon = feeQuery.data?.fee.amount ?? null
  const feeText = feeMon ? `≈ ${formatAmount(feeMon, { maxDecimals: 4 })} MON` : MISSING

  // Limit market and rate --------------------------------------------------------------------------------------------
  const limitMarket = useLimitMarket(isLimit ? pair : null)
  const book = useOrderBook(isLimit ? pair : null)
  const midRate: string | null = book.data?.mid ?? stats.data?.price ?? null
  const [rateTyped, setRateTyped] = useState<string | null>(null)
  const rateText = rateTyped ?? (midRate ? fmtLimitRate(midRate) : "")
  // The tap that set the rate (its timestamp), or null. The note shows while it is set and clears 2 s after the last tap.
  const [bookNoteTap, setBookNoteTap] = useState<number | null>(null)
  const bookNote = bookNoteTap !== null
  // A book row was selected on the Trade page: open Limit with that rate. A mobile tap always opens Buy (N-Limit-BookTap-Mobile).
  const bookTap = useBookTap((s) => s.last)
  const mountedAt = useRef(Date.now())
  const lastTap = useRef(0)
  // The 2 s timer has its own effect keyed on the tap: opening Limit changes `limitOn`/`desktop`, and a development double mount
  // (StrictMode) runs the cleanup of the tap effect once, which would otherwise kill the timer and leave the note on screen.
  useEffect(() => {
    if (bookNoteTap === null) return
    const id = setTimeout(() => setBookNoteTap(null), BOOK_NOTE_MS)
    return () => clearTimeout(id)
  }, [bookNoteTap])
  useEffect(() => {
    if (!bookTap || bookTap.at === lastTap.current || bookTap.at < mountedAt.current - 1000 || lite) return
    lastTap.current = bookTap.at
    if (limitOn) setPrefs.mutate({ orderType: "limit" })
    if (!desktop) {
      setSideState("buy")
      setPayOverride(null)
      setReceiveOverride(null)
    }
    setRateTyped(fmtLimitRate(bookTap.price))
    setBookNoteTap(bookTap.at)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bookTap, lite, limitOn, desktop])
  // Clear the typed rate when the pair changes, never on the first run: on mobile the ticket mounts after the book tap and the reset would wipe the tapped rate.
  const ratePairKey = useRef(pairKey)
  useEffect(() => {
    if (ratePairKey.current === pairKey) return
    ratePairKey.current = pairKey
    setRateTyped(null)
  }, [pairKey])

  const limitRate = cleanAmount(rateText)
  const limitSizeBase = !isLimit
    ? "0"
    : side === "buy"
      ? isPositive(limitRate) && isPositive(amount)
        ? (divDecimal(cleanAmount(amount), limitRate, 18) ?? "0")
        : "0"
      : cleanAmount(amount)
  const limitReceive = !isLimit
    ? "0"
    : side === "buy"
      ? limitSizeBase
      : isPositive(limitRate) && isPositive(amount)
        ? mulDecimal(cleanAmount(amount), limitRate)
        : "0"
  const bestAsk = book.data?.bestAsk ?? null
  const bestBid = book.data?.bestBid ?? null
  const cross: "none" | "buyNow" | "sellNow" =
    isLimit && isPositive(limitRate)
      ? side === "buy" && bestAsk && cmpDecimal(limitRate, bestAsk) >= 0
        ? "buyNow"
        : side === "sell" && bestBid && cmpDecimal(limitRate, bestBid) <= 0
          ? "sellNow"
          : "none"
      : "none"
  const marketStatus: "loading" | "unavailable" | "ready" = limitMarket.isPending
    ? "loading"
    : limitMarket.isError || !limitMarket.data?.available
      ? "unavailable"
      : "ready"
  const limitNote = (() => {
    if (!isLimit || !isPositive(limitRate)) return null
    if (bookNote && cross === "none") return "Rate set from order book"
    if (cross === "buyNow") return "Above market · fills now"
    if (cross === "sellNow") return "Below market · fills now"
    if (!midRate) return null
    const pct = pctFrom(limitRate, midRate)
    if (pct === null) return null
    if (pct === "0.0") return "At market price"
    return cmpDecimal(limitRate, midRate) < 0 ? `${pct}% below market` : `${pct}% above market`
  })()

  // Derived state -----------------------------------------------------------------------------------------------------
  const runnerBusyRef = useRef(false)
  const [crashed, setCrashed] = useState(false)

  // Orders (runner) ---------------------------------------------------------------------------------------------------
  const fetchQuote = useFetchSwapQuote()
  const toastId = useRef<string | null>(null)
  const orderCopy = useRef<OrderCopy | null>(null)
  const lastParams = useRef<SwapPlanParams | null>(null)
  const retryingRef = useRef(false)
  // An order that was sent but did not confirm in time ("pending"). It may still land, so the same order is never sent again:
  // the next press of the button (and the "Check status" action) waits on the known hash, with no new signature.
  const heldSwap = useRef<{ tokenIn: Address; tokenOut: Address; amountIn: string } | null>(null)
  const heldLimit = useRef<string | null>(null)
  const checkSwapRef = useRef<() => Promise<void>>(async () => undefined)
  const checkLimitRef = useRef<() => Promise<void>>(async () => undefined)
  const [orderError, setOrderError] = useState<string | null>(null)
  const closeToast = () => {
    if (toastId.current) toast.dismiss(toastId.current)
    toastId.current = null
  }
  /** Move the progress toast to its result. A toast that the user closed (mobile can) gets a new one. */
  const settleToast = (id: string | null, kind: ToastKind, input: ToastInput) => {
    if (id && getToasts().some((t) => t.id === id)) {
      toast.update(id, { kind, ...input })
      return
    }
    if (kind === "success") toast.success(input)
    else if (kind === "error") toast.error(input)
    else toast.progress(input)
  }

  // The toast actions are built while a run is active and outlive the render. They call the latest function through these refs,
  // so a Retry sees `isRunning` false and the current `partial` (a captured `retry()` returned at once).
  const retryRef = useRef<() => Promise<void>>(async () => undefined)
  const placeLimitRef = useRef<() => Promise<void>>(async () => undefined)
  const lastState = useRef<PlanState | null>(null)
  const swapRun = useSwapRun({
    onUpdate: (state, plan) => {
      lastState.current = state
      if (state.slow && toastId.current && state.status === "running") {
        const base = stillConfirmingCopy(layout)
        const hash = [...state.steps].reverse().find((s) => s.txHash)?.txHash
        toast.update(toastId.current, { kind: "progress", ...base, actions: explorerAction(hash ? explorer.txUrl(hash) : null) })
      }
      void plan
    },
    onSettled: (outcome, plan) => handleSettled(outcome, plan),
  })

  const placeRun = usePlaceLimit({
    onSettled: (outcome) => handlePlaced(outcome),
  })

  const isRunning = swapRun.isRunning || placeRun.isRunning
  useEffect(() => {
    submittingFlag.current = isRunning
    setLockedState(isRunning)
    useTicketLockStore.getState().setLocked(isRunning)
    return () => useTicketLockStore.getState().setLocked(false)
  }, [isRunning])

  function hashOf(outcome: TxOutcome): string | null {
    if (outcome.kind === "success") return outcome.txHashes[outcome.txHashes.length - 1] ?? null
    if (outcome.kind === "pending") return outcome.txHash
    if (outcome.kind === "failed") return outcome.txHash ?? null
    return null
  }

  function handleSettled(outcome: TxOutcome, plan: TxPlan) {
    const copy = orderCopy.current
    const id = toastId.current
    if (!copy) return
    const receives = typeof plan.meta.receives === "string" ? (plan.meta.receives as string) : copy.symbolOut
    const final: OrderCopy = { ...copy, symbolOut: receives }
    const href = (h: string | null) => (h ? explorer.txUrl(h) : null)
    retryingRef.current = false
    heldSwap.current = null
    if (outcome.kind === "success") {
      const swapOut = (outcome.outputs.swap as { amountOut?: string | null } | undefined)?.amountOut ?? null
      const q = plan.meta.quote as SwapQuote | undefined
      const base = successCopy(final, final.kind === "swap" ? (swapOut ?? q?.amountOut ?? null) : null)
      settleToast(id, "success", { ...base, actions: explorerAction(href(hashOf(outcome))) })
      toastId.current = null
      // A run that paid from the held WMON used it up (or part of it).
      const spent = lastParams.current && sameAddress(lastParams.current.tokenIn, wmonAddress) ? lastParams.current.amountIn : null
      setWrappedHeld((h) => {
        if (!h || spent === null) return h
        const left = subDecimal(h.amount, spent)
        return cmpDecimal(left, "0") > 0 ? { amount: left } : null
      })
      setPartial(null)
      setAmount("")
      setOrderError(null)
      return
    }
    if (outcome.kind === "rejected") {
      settleToast(id, "error", { ...cancelledCopy(final), duration: 5000 })
      toastId.current = null
      recordWrapped(outcome.stepId)
      return
    }
    if (outcome.kind === "pending") {
      const sent = lastParams.current
      if (sent) heldSwap.current = { tokenIn: sent.tokenIn, tokenOut: sent.tokenOut, amountIn: sent.amountIn }
      settleToast(id, "progress", {
        ...stillConfirmingCopy(layout),
        actions: [{ label: "Check status", onClick: () => void checkSwapRef.current(), variant: "button" as const }, ...explorerAction(href(outcome.txHash))],
      })
      return
    }
    // Failed.
    const info = failedCopy(final, { code: outcome.error.code, feeSpent: outcome.feeSpent, slippageBps: lastParams.current?.slippageBps ?? slippageBps, stepId: outcome.stepId }, layout)
    const actions = [
      ...(info.deposit
        ? [{ label: "Deposit MON", onClick: () => openDeposit({ token: NATIVE_ADDRESS as Address }), variant: "button" as const }]
        : [{ label: "Retry", onClick: () => void retryRef.current(), variant: "button" as const }]),
      ...(info.slippageAction ? [{ label: "Slippage", onClick: () => openSlippage("icon"), variant: "link" as const }] : []),
    ]
    const line =
      info.lead && info.link
        ? createElement(
            Fragment,
            null,
            info.lead,
            createElement(LinkButton, { type: "button", tone: "muted", onClick: () => openSlippage("icon") }, info.link),
          )
        : info.line
    settleToast(id, "error", { title: info.title, line, actions })
    toastId.current = null
    setOrderError(outcome.error.code)
    // A wrap that confirmed before a later step failed leaves the user with WMON (Pro and Lite).
    recordWrapped(outcome.stepId)
    if (lite && (lastState.current?.steps.length ?? 0) > 1) {
      setFailedBlock(true)
      setTimeout(() => setFailedBlock(false), FAILED_BLOCK_MS)
    }
  }

  /** The wallet holds the WMON of a wrap that confirmed when a later step stopped the plan. Returns true when it records that. */
  function recordWrapped(stoppedAt: string): boolean {
    const wrapped = lastState.current?.steps.some((s) => s.id === "wrap" && s.status === "confirmed")
    if (!wrapped || !lastParams.current || stoppedAt === "wrap") return false
    const amount = lastParams.current.amountIn
    setWrappedHeld({ amount })
    // The Lite card shows the WMON note and pays from WMON.
    if (lite) {
      setPartial({ amount })
      setPayOverride(null)
    }
    return true
  }

  function handlePlaced(outcome: TxOutcome) {
    const p = placeCopyRef.current
    if (!p) return
    const id = limitToast.PLACE_ID
    if (outcome.kind !== "pending") heldLimit.current = null
    if (outcome.kind === "success") {
      const orderId = (outcome.outputs.place as { orderId?: string } | undefined)?.orderId ?? `local-${Date.now()}`
      const hash = hashOf(outcome)
      limitToast.placed({ id: orderId, side: p.side, size: toastSize(p.size), rate: p.rate, pairLabel: `${p.baseSymbol} / ${quoteSymbol}` }, hash ? explorer.txUrl(hash) : undefined, id)
      setLimitAmount("")
      return
    }
    if (outcome.kind === "rejected") {
      settleToast(id, "error", { title: "Limit order cancelled", line: "Signing was cancelled. Nothing was sent.", duration: 5000 })
      return
    }
    if (outcome.kind === "pending") {
      heldLimit.current = limitKey(p.side, p.rate, p.size)
      settleToast(id, "progress", {
        ...stillConfirmingCopy(layout),
        actions: [{ label: "Check status", onClick: () => void checkLimitRef.current(), variant: "button" as const }, ...explorerAction(explorer.txUrl(outcome.txHash))],
      })
      return
    }
    limitToast.placeFailed(
      { code: outcome.error.code, layout, max: limitMarket.data?.maxSize ?? null, min: limitMarket.data?.minSize ?? null, base: p.baseSymbol, onRetry: () => void placeLimitRef.current() },
      id,
    )
  }

  /** The size in the "Limit order placed" line: 2 decimals from 1 up (the order keeps its 8 decimals). */
  function toastSize(size: string): string {
    return cmpDecimal(size, "1") >= 0 ? truncateDecimal(size, 2) : size
  }
  /** The identity of a limit order for the held check: the same pair, side, rate and size. */
  function limitKey(s: Side, rate: string, size: string): string {
    return `${baseAddr}|${quoteAddr}|${s}|${rate}|${size}`
  }
  const placeCopyRef = useRef<{ side: Side; size: string; baseSymbol: string; rate: string } | null>(null)

  // The state of the ticket -----------------------------------------------------------------------------------------
  const input: DeriveInput = {
    variant,
    side: lite ? "buy" : side,
    layout,
    crashed,
    submitting: isRunning,
    loggedIn,
    balancesLoaded,
    pairLoading,
    paySymbol: pay.symbol,
    receiveSymbol: receive.symbol,
    payIsNative: pay.isNative,
    amount,
    payBalance,
    monBalance,
    feeMon,
    pairKind,
    quote: { status: quoteStatus, amountOut: quote?.amountOut ?? null, priceImpactBps: quote?.priceImpactBps ?? null, priceImpactSource: quote?.priceImpactSource ?? null },
    maxImpactBps,
    needsApproval,
    limit: isLimit
      ? { market: marketStatus, rate: limitRate, minSize: limitMarket.data?.minSize ?? null, size: limitSizeBase, cross }
      : undefined,
  }
  const state: TicketState = deriveTicketState(input)

  // Actions ---------------------------------------------------------------------------------------------------------------
  function openSlippage(from: "icon" | "adjust") {
    if (desktop) openSlippagePopover(from === "adjust")
    else overlays.open("slippage", { from, slippageBps, maxImpactBps, onChange: (v) => setSlipOverride(v) })
  }

  function paramsFor(q: SwapQuote, tokenIn: Address = pay.address, tokenOut: Address = receive.address): SwapPlanParams {
    return { tokenIn, tokenOut, amountIn: q.amountIn, slippageBps, maxPriceImpactBps: maxImpactBps, quote: q }
  }

  /** A new quote whose route impact is above the max is not sent: the same block as the button (`impactOverMax`). */
  function blockedByImpact(q: SwapQuote): boolean {
    if (!impactOverMax(q, maxImpactBps)) return false
    toast.error({ title: `Price impact above ${fmtPercentFromBps(maxImpactBps)}% max`, line: "The new quote moved past your max. Nothing was sent." })
    return true
  }

  function startRun(params: SwapPlanParams, copy: OrderCopy, opts: { retrying?: boolean } = {}) {
    lastParams.current = params
    orderCopy.current = copy
    heldSwap.current = null
    retryingRef.current = !!opts.retrying
    setOrderError(null)
    closeToast()
    toastId.current = toast.progress({ ...pendingCopy(copy) })
    void swapRun.start(params).then((outcome) => {
      // A plan that could not be built (no balance, no network) ends here, before any transaction.
      if (outcome === null) {
        const err = swapRun.buildError
        void err
      }
    })
  }

  // The build error of a plan that never started shows as a failed toast.
  useEffect(() => {
    const e = swapRun.buildError
    if (!e) return
    const copy = orderCopy.current
    const id = toastId.current
    const msg =
      e.code === "insufficient_balance" ? "Not enough balance for this order" : e.code === "insufficient_gas" ? "Not enough MON for the amount and the network fee" : e.code === "unsupported_network" ? "Swaps are not available on this network" : e.code === "unauthenticated" ? "Log in to continue" : "Could not prepare the order. Nothing was sent."
    settleToast(id, "error", { title: copy ? `${orderNoun(copy)} failed` : "Swap failed", line: msg })
    toastId.current = null
  }, [swapRun.buildError])

  async function submit() {
    if (state.action === "login") return openLogin({ reason: lite ? "swap" : "trade" })
    if (state.action === "useMarket") return setOrderType("market")
    if (!state.enabled || isRunning) return
    if (state.action === "limit") return placeLimit()
    // Paying with MON after a wrap that a later step left behind: the WMON is already in the wallet, so the order pays from it
    // (a plan from MON would wrap the same amount again).
    const fromHeld = pay.isNative && pairKind === "swap" && !!wrappedHeld && cmpDecimal(wrappedHeld.amount, cleanAmount(amount)) >= 0
    const tokenIn: Address = fromHeld ? wmonAddress : pay.address
    // The same order is still confirming: wait on its hash instead of sending a second one.
    const held = heldSwap.current
    if (
      held &&
      sameAddress(held.tokenIn, tokenIn) &&
      sameAddress(held.tokenOut, pairKind === "unwrap" ? (NATIVE_ADDRESS as Address) : receive.address) &&
      cmpDecimal(held.amountIn, cleanAmount(amount)) === 0
    ) {
      return checkSwap()
    }
    let q = fromHeld ? null : quote
    // A quote that is older than the refresh window (a hidden tab does not refetch) sets minAmountOut from an old price. Get a new one first.
    if (q && pairKind === "swap" && Date.now() - q.quotedAt > QUOTE_MAX_AGE_MS) q = null
    if (!q) {
      try {
        q = await fetchQuote({ tokenIn, tokenOut: receive.address, amountIn: cleanAmount(amount), slippageBps, maxPriceImpactBps: maxImpactBps })
      } catch {
        toast.error({ title: "Quote unavailable", line: "Could not get a new quote. Nothing was sent." })
        return
      }
      if (blockedByImpact(q)) return
    }
    const copy: OrderCopy = { kind: pairKind, mode, side: lite ? "buy" : side, layout, amountIn: q.amountIn, symbolIn: fromHeld ? "WMON" : pay.symbol, symbolOut: receive.symbol }
    // The tokens of the plan: native MON stays MON, the plan adds the wrap.
    startRun(paramsFor(q, tokenIn, pairKind === "unwrap" ? (NATIVE_ADDRESS as Address) : receive.address), copy)
  }

  /** "Check status": resume the pending run on its known hash. No new signature, no new quote. */
  async function checkSwap() {
    const copy = orderCopy.current
    if (!copy || isRunning) return
    closeToast()
    toastId.current = toast.progress({ ...pendingCopy(copy) })
    const outcome = await swapRun.retry()
    // Nothing to resume (the run was reset): do not leave the progress toast and the hold behind.
    if (outcome === null) {
      heldSwap.current = null
      closeToast()
    }
  }

  /** Retry gets a new quote first and runs only the steps that remain (a new plan drops a step that is done). */
  async function retry() {
    const last = lastParams.current
    const copy = orderCopy.current
    if (!last || !copy || isRunning) return
    const params: { tokenIn: Address; tokenOut: Address; amountIn: string; slippageBps: number; maxPriceImpactBps: number } = {
      tokenIn: wrappedHeld || partialRaw ? wmonAddress : last.tokenIn,
      tokenOut: last.tokenOut,
      amountIn: last.amountIn,
      slippageBps,
      maxPriceImpactBps: maxImpactBps,
    }
    try {
      const fresh = await fetchQuote(params)
      if (blockedByImpact(fresh)) return
      const symbolIn = wrappedHeld || partialRaw ? "WMON" : copy.symbolIn
      startRun({ ...params, quote: fresh }, { ...copy, symbolIn }, { retrying: true })
    } catch {
      toast.error({ title: `${orderNoun(copy)} failed`, line: "Could not get a new quote. Try again in a moment." })
    }
  }

  /** "Unwrap to MON" on the Lite partial note. One 1:1 plan. */
  async function unwrapPartial() {
    if (!partial || isRunning) return
    const params = { tokenIn: wmonAddress, tokenOut: NATIVE_ADDRESS as Address, amountIn: partial.amount, slippageBps, maxPriceImpactBps: maxImpactBps }
    try {
      const q = await fetchQuote(params)
      const copy: OrderCopy = { kind: "unwrap", mode, side: "buy", layout, amountIn: partial.amount, symbolIn: "WMON", symbolOut: "MON" }
      startRun({ ...params, quote: q }, copy)
    } catch {
      toast.error({ title: "Unwrap failed", line: "Could not prepare the order. Nothing was sent." })
    }
  }

  async function placeLimit() {
    if (!state.enabled || isRunning) return
    const rate = limitRate
    const size = limitSizeBase
    const sized = truncateDecimal(size, 8)
    if (heldLimit.current === limitKey(side, rate, sized)) return checkLimit()
    placeCopyRef.current = { side, size: sized, baseSymbol, rate }
    closeToast()
    limitToast.placing()
    void placeRun.start({ pair, side, rate, size: sized })
  }

  async function checkLimit() {
    if (isRunning) return
    limitToast.placing()
    const outcome = await placeRun.retry()
    if (outcome === null) {
      heldLimit.current = null
      toast.dismiss(limitToast.PLACE_ID)
    }
  }

  useEffect(() => {
    const e = placeRun.buildError
    if (!e) return
    limitToast.placeFailed({ code: e.code, layout, max: limitMarket.data?.maxSize ?? null, min: limitMarket.data?.minSize ?? null, base: baseSymbol, onRetry: () => void placeLimitRef.current() })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [placeRun.buildError])

  const onShortcut = (key: "25" | "50" | "75" | "max" | "half") => {
    if (state.kind === "submitting" || payBalance === null) return
    let v: string
    let kept = false
    if (key === "max") {
      if (pay.isNative) {
        // Keep the board reserve, or twice the estimated fee of the whole plan when that is more (a wrap, an approve and a swap).
        const reserve = feeMon && cmpDecimal(mulDecimal(feeMon, "2"), MON_FEE_RESERVE) > 0 ? mulDecimal(feeMon, "2") : MON_FEE_RESERVE
        const left = subDecimal(payBalance, reserve)
        v = cmpDecimal(left, "0") > 0 ? left : "0"
        kept = cmpDecimal(left, "0") > 0
      } else v = payBalance
    } else v = portionOf(payBalance, key === "half" ? 50 : Number(key), pay.decimals)
    if (isLimit) setLimitAmount(v === "0" ? "" : v)
    else setMarketAmount(v === "0" ? "" : v)
    setKeptMon(kept)
  }

  /** A market token chosen for one side. The token select and the pasted address both land here. */
  const pickToken = (which: "pay" | "receive", a: Address) => {
    const next = a.toLowerCase() as Address
    setPartial(null)
    setWrappedHeld(null)
    if (which === "pay") setPayOverride(next)
    else setReceiveOverride(next)
    if (lite) {
      // Lite keeps two different tokens: choosing the other side's token flips them.
      if (which === "pay" && sameAddress(next, receiveAddr)) setReceiveOverride(payAddress)
      if (which === "receive" && sameAddress(next, payAddress)) setPayOverride(receiveAddr)
    }
  }

  /** Opens Trade on another pair. A USDC quote leaves the `quote` parameter out, as the pair links do. */
  const openPair = (b: Address, q: Address) => {
    const qa = q.toLowerCase() as Address
    carriedSide = side
    router.push(tradePath(b.toLowerCase() as Address, { quote: sameAddress(qa, usdcAddress(network)) ? null : qa }))
  }

  const chooseToken = (which: "pay" | "receive") => {
    if (isRunning) return
    const selected = which === "pay" ? pay.address : chosenReceive.address
    if (lite) {
      // Lite lists every token: choosing the other side's token flips the sides in `pickToken`.
      overlays.open("tokenSelect", { side: which, selected, onSelect: (a) => pickToken(which, a) })
      return
    }
    // Pro: both boxes pick any token (the pair list is deprecated). Buy receives the base token, Sell pays it.
    // The base box opens that token's pair with the same quote. In Limit the other box opens the base token's pair with that quote:
    // a limit order belongs to a pair. Market keeps its quote box free, because the swap routes any token.
    // Picking the token of the other box turns the pair round.
    const baseBox: "pay" | "receive" = side === "buy" ? "receive" : "pay"
    const onBase = which === baseBox
    overlays.open("tokenSelect", {
      side: which,
      selected,
      ...(onBase || isLimit ? {} : { exclude: [baseAddr] }),
      onSelect: (a) => {
        if (onBase) {
          if (sameAddress(a, quoteAddr)) openPair(quoteAddr, baseAddr)
          else if (!sameAddress(a, baseAddr)) openPair(a, quoteAddr)
          return
        }
        if (isLimit) {
          if (sameAddress(a, baseAddr)) openPair(quoteAddr, baseAddr)
          else if (!sameAddress(a, quoteAddr)) openPair(baseAddr, a)
          return
        }
        pickToken(which, a)
      },
    })
  }

  const queryClient = useQueryClient()
  const marketService = useService("market")
  /**
   * "Paste address" on the Lite receive well. An address that the market knows becomes the receive token, as if the token select chose
   * it. Other text, an unknown address or a blocked clipboard opens the token select.
   */
  async function pasteReceive() {
    if (isRunning) return
    let text = ""
    try {
      text = (await navigator.clipboard.readText()).trim()
    } catch {
      // The browser blocked the clipboard: the token select opens below.
    }
    const found = isAddress(text)
      ? await queryClient
          .fetchQuery({ queryKey: keys.market.token(text), queryFn: () => marketService.getToken(text), staleTime: 30_000 })
          .catch(() => null)
      : null
    if (found) pickToken("receive", found.address)
    else chooseToken("receive")
  }

  const flip = () => {
    if (isRunning) return
    setPartial(null)
    setWrappedHeld(null)
    setPayOverride(receiveAddr)
    setReceiveOverride(payAddress)
  }

  // Display values ----------------------------------------------------------------------------------------------------------
  const now = useNow(1000)
  const ageSeconds = quoteFresh ? secondsSince(quoteFresh, now) : 0
  const lockedQuote = isRunning
  const quoteAgeText = lockedQuote ? "Quote locked" : `Quote updated ${ageSeconds}s ago`
  const quoteAgeShort = lockedQuote ? "Quote locked" : `Updated ${ageSeconds}s ago`
  const baseRate = quote && pairKind === "swap" ? (lite ? quote.rate : side === "buy" ? invert(quote.rate) : quote.rate) : null
  const rateRow = !baseRate
    ? null
    : lite
      ? `1 ${pay.symbol} = ${fmtRate(baseRate)} ${receive.symbol}`
      : `1 ${baseSymbol} = ${fmtRate(baseRate)} ${side === "buy" ? pay.symbol : receive.symbol}`
  // A swap always shows the impact. "Unknown" tells the trader that neither the warning nor the max impact block can fire.
  // An estimate is not price impact: it reads as the gap to the market value of what you pay, signed ("Vs market price −12.41%").
  const gapBps = quote?.priceImpactSource === "estimate" ? quote.priceImpactBps : null
  const impactText =
    quote && pairKind === "swap" ? (quote.priceImpactBps === null ? "Unknown" : gapBps !== null ? formatPct(-gapBps / 100) : fmtImpact(quote.priceImpactBps)) : null
  const minReceived = quote && pairKind === "swap" ? `${fmtOut(quote.minAmountOut)} ${receive.symbol}` : null
  const routePath = quote?.route?.path.join(" → ") ?? null
  const splits = quote?.route?.splits ?? []
  const inverseRate = lite && baseRate ? invert(baseRate) : null

  // The market amount the receive well shows: 1:1 for a wrap or an unwrap, else the ready quote. Its USD line reads the same amount.
  const receiveAmount =
    isLimit || !isPositive(amount) ? null : pairKind !== "swap" ? cleanAmount(amount) : quote && quoteStatus === "ready" ? quote.amountOut : null
  const receiveValue = isLimit
    ? isPositive(limitReceive)
      ? fmtOut(limitReceive)
      : ""
    : pairKind === "swap" && state.kind === "noRoute"
      ? MISSING
      : receiveAmount
        ? fmtOut(receiveAmount)
        : ""
  /** "$100.00" under a Lite amount, "$0.00" with no amount. `null` hides the line: no price, or the amount is still unknown. */
  const usdText = (value: string | null, price: string | null | undefined): string | null =>
    !isPositive(amount) ? formatUsd(0) : value && price ? formatUsd(mulDecimal(value, price)) : null
  const quoteImpactBps = quote && quoteStatus === "ready" && pairKind === "swap" ? quote.priceImpactBps : null
  // The Lite receive well shows the signed gap of the impact row: red where the ticket warns or blocks, amber from 1%.
  const gap: { text: string; tone: "muted" | "caution" | "down" } | null =
    quoteImpactBps === null
      ? null
      : { text: formatPct(-quoteImpactBps / 100), tone: state.impact !== "none" ? "down" : Math.abs(quoteImpactBps) >= 100 ? "caution" : "muted" }

  const stepsFailed = !!swapRun.state && swapRun.state.outcome?.kind === "failed"
  // The words of the swap step come from the order that runs (or ran last), so a flip or a token change cannot rename it.
  const runCopy = orderCopy.current
  const swapText = swapStepText(
    runCopy ?? { mode, side: lite ? "buy" : side, symbolIn: pay.symbol, symbolOut: receive.symbol },
  )
  const steps: StepRow[] | null = isRunning
    ? swapRun.isRunning && swapRun.state
      ? stepRows(swapRun.state, false, swapText)
      : placeRun.state
        ? stepRows(placeRun.state, false)
        : null
    : failedBlock && swapRun.state
      ? stepRows(swapRun.state, stepsFailed, swapText)
      : null

  retryRef.current = retry
  checkSwapRef.current = checkSwap
  checkLimitRef.current = checkLimit
  placeLimitRef.current = placeLimit

  // The balance line is a skeleton while the pair or the wallet loads, and the amount chips wait with it: a zero balance has nothing to take a share of.
  const balanceLoading = pairLoading || (loggedIn && !balancesLoaded)
  const chipsOff = balanceLoading || (loggedIn && payBalance !== null && !isPositive(payBalance))

  const payBalanceText = hide.hidden ? "••••" : payBalance === null ? MISSING : fmtBalance(payBalance)

  return {
    mode,
    layout,
    desktop,
    lite,
    loggedIn,
    pairLoading,
    balanceLoading,
    chipsOff,
    variant,
    state,
    side,
    setSide,
    orderType,
    setOrderType,
    limitOn,
    isLimit,
    pair,
    baseSymbol,
    quoteSymbol,
    quoteTokenLogo: quoteView?.logoUrl ?? null,
    slippageText: fmtPercentFromBps(slippageBps),
    baseRateShort: baseRate ? fmtRate(baseRate) : null,
    pay,
    receive,
    chosenReceive,
    pairKind,
    amount,
    setAmount,
    onShortcut,
    keptMon,
    payBalance,
    payBalanceText,
    receiveBalance,
    receiveBalanceText: hide.hidden ? "••••" : receiveBalance === null ? MISSING : fmtBalance(receiveBalance),
    receiveValue,
    payMarket,
    receiveMarket,
    payUsdText: usdText(cleanAmount(amount), payMarket?.price),
    receiveUsdText: usdText(receiveAmount, receiveMarket?.price),
    gap,
    chooseToken,
    pasteReceive,
    flip,
    /** The Trade page of a token in the Pro view. MON opens WMON, as the balance rows do. */
    proHref: (t: TokenView) => tradePath(t.isNative ? wmonAddress : t.address, { view: "pro" }),
    // quote
    quote,
    quoteStatus,
    quoteWanted,
    /** The receive well shows its skeleton: a quote loads, also for a visitor who is logged out. */
    receiveQuoting: state.kind === "quoting" || state.kind === "limitFindingMarket" || (state.kind === "loggedOut" && quoteStatus === "loading"),
    // With no quote to ask for, the query has no params: a refetch would call the service without them.
    refreshQuote: () => {
      if (quoteWanted) void quoteQuery.refetch()
    },
    quoteRefreshing: quoteQuery.isFetching,
    quoteAgeText,
    quoteAgeShort,
    rateRow,
    /** Lite: the rate the other way round, "1 WMON = 0.03434 USDC". */
    rateRowInverse: inverseRate ? `1 ${receive.symbol} = ${fmtRate(inverseRate)} ${pay.symbol}` : null,
    impactText,
    impactLabel: gapBps !== null ? "Vs market price" : "Price impact",
    /** The mobile Pro line: "Impact 0.02% · Rate", "Vs market −0.48% · Rate". */
    impactLabelShort: gapBps !== null ? "Vs market" : "Impact",
    /** The warning headline of an estimate above the max (`state.impact === "gap"`). */
    impactNote: state.impact === "gap" && gapBps !== null ? `You get about ${formatPct(gapBps / 100, { decimals: 1, sign: false })} less than the market price` : null,
    minReceived,
    routePath,
    splits,
    feeText,
    feeMon,
    maxImpactBps,
    slippageBps,
    setSlippage: (v: { slippageBps: number; maxImpactBps: number }) => setSlipOverride(v),
    openSlippage,
    // limit
    rateText,
    setRate: (v: string) => setRateTyped(v),
    /** On blur: a typed rate takes the 6 decimals of the boards ("0.033" gives "0.033000"). */
    commitRate: () => {
      const v = cleanAmount(rateTyped ?? "")
      if (rateTyped !== null && isPositive(v)) setRateTyped(fmtLimitRate(v))
    },
    useMarketRate: () => midRate && setRateTyped(fmtLimitRate(midRate)),
    /** The market rate as the price box shows it, or null. */
    marketRateText: midRate ? fmtLimitRate(midRate) : null,
    /** Market and three steps away from it: below the market for Buy, above for Sell (Jupiter's quick picks). */
    ratePresets: (side === "buy" ? [0, -1, -5, -10] : [0, 1, 5, 10]).map((pct) => ({
      label: pct === 0 ? "Market" : `${pct > 0 ? "+" : "−"}${Math.abs(pct)}%`,
      value: midRate ? fmtLimitRate(pct === 0 ? midRate : mulDecimal(midRate, String(1 + pct / 100))) : null,
    })),
    /** Limit: the arrow between the boxes turns the order round (Buy to Sell). The pair stays. */
    flipSide: () => {
      if (isRunning) return
      setSide(side === "buy" ? "sell" : "buy")
    },
    limitNote,
    limitMarket: limitMarket.data ?? null,
    limitReceive,
    // flow
    submit,
    retry,
    unwrapPartial,
    partial,
    steps,
    stepsFailed: failedBlock && stepsFailed,
    locked: isRunning,
    // misc
    crashed,
    setCrashed,
    setTradeView,
    midRate,
    runnerBusyRef,
    orderError,
    addDecimal,
  }
}

export type TicketModel = ReturnType<typeof useTicket>
