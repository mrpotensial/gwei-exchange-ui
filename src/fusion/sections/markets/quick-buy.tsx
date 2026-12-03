"use client"

/**
 * Quick buy: the controller (amount, balance, one buy at a time, result toasts), the toolbar chip, the row button, the amount popover
 * and sheet, and the "Not enough MON" popover and sheet. No confirm step: one select of "Buy" sends the buy (BRIEF-NOCONFIRM).
 *
 * Amber: the lightning glyph only. The "Deposit" and "Done" buttons are the one amber button of their popover or sheet.
 */
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react"

import {
  useExplorer,
  useIsLoggedIn,
  useMonUsd,
  usePortfolioBalances,
  useQuickBuyAmount,
  useQuickBuyRun,
  type Address,
  type MarketToken,
  type TxOutcome,
} from "@/fusion/data"
import { cmpDec } from "@/fusion/data/decimal-math"
import { QUICK_BUY_MAX_PRICE_IMPACT_BPS, QUICK_BUY_PRESETS, QUICK_BUY_SLIPPAGE_BPS } from "@/fusion/lib/constants"
import { cn } from "@/fusion/lib/cn"
import { formatAmount, formatFixed, MISSING, shortAddress } from "@/fusion/lib/format"
import { openDeposit, openLogin } from "@/fusion/state/overlays"
import {
  Button,
  IconButton,
  IconClose,
  IconInfo,
  IconLightning,
  Popover,
  PopoverAnchor,
  PopoverContent,
  PopoverTrigger,
  Sheet,
  Spinner,
  TokenIcon,
  toast,
} from "@/fusion/ui"

import { amountLabel, canQuickBuy, cleanAmountText, exceedsBalance, isValidAmount, normaliseAmount, perBuyUsd } from "./helpers"

const SLIPPAGE_TEXT = `${QUICK_BUY_SLIPPAGE_BPS / 100}%`
const IMPACT_TEXT = `${QUICK_BUY_MAX_PRICE_IMPACT_BPS / 100}%`
const MON_LOGO = "/coins/MON.png"

// ---------------------------------------------------------------------------------------------------------------
// Controller
// ---------------------------------------------------------------------------------------------------------------
export interface QuickBuyApi {
  /** The saved quick buy amount in MON. */
  amount: string
  setAmount: (amount: string) => void
  loggedIn: boolean
  /** MON the wallet can spend. `null` while it loads or when logged out. */
  balance: string | null
  /** The amount is more than the MON balance. The row buttons read "Low balance". */
  low: boolean
  /** The token that a buy runs for. One buy runs at a time. */
  busy: Address | null
  buy: (token: MarketToken) => void
  amountOpen: boolean
  setAmountOpen: (open: boolean) => void
  /** The token whose "Not enough MON" popover or sheet is open. */
  lowFor: Address | null
  openLow: (token: MarketToken) => void
  closeLow: () => void
}

const QuickBuyContext = createContext<QuickBuyApi | null>(null)

export function QuickBuyProvider({ value, children }: { value: QuickBuyApi; children: ReactNode }) {
  return <QuickBuyContext.Provider value={value}>{children}</QuickBuyContext.Provider>
}

export function useQuickBuy(): QuickBuyApi {
  const value = useContext(QuickBuyContext)
  if (!value) throw new Error("useQuickBuy() needs <QuickBuyProvider>.")
  return value
}

function buildErrorLine(code: string, message: string): string {
  if (code === "no_route") return "No route found for this token."
  if (code === "price_impact") return `Price impact is above the ${IMPACT_TEXT} quick buy max.`
  if (code === "insufficient_balance" || code === "insufficient_gas") return "Not enough MON for this buy and the network fee."
  if (code === "unsupported_network") return "Quick buy does not work on this network."
  return message
}

function failureLine(outcome: Exclude<TxOutcome, { kind: "success" }>): string {
  if (outcome.kind === "rejected") return "You cancelled the passkey request. Nothing was sent."
  if (outcome.kind === "pending") return "The network has not confirmed it yet. Check the transaction on the explorer."
  if (outcome.error.code === "reverted") {
    const fee = outcome.feeSpent ? ` Only the network fee (≈ ${formatAmount(outcome.feeSpent, { maxDecimals: 4 })} MON) was spent.` : ""
    return `Price moved past the ${SLIPPAGE_TEXT} quick buy slippage.${fee}`
  }
  return outcome.error.message
}

/** Mount once on the page. `desktop` picks the toast layout: one line on desktop, "Paid ..." on a second line on mobile. */
export function useQuickBuyController(desktop: boolean): QuickBuyApi {
  const { amount, set: setAmount } = useQuickBuyAmount()
  const loggedIn = useIsLoggedIn()
  const balances = usePortfolioBalances()
  const explorer = useExplorer()
  const [busy, setBusy] = useState<Address | null>(null)
  const [amountOpen, setAmountOpen] = useState(false)
  const [lowFor, setLowFor] = useState<Address | null>(null)

  const mon = balances.data?.rows.find((r) => r.token.isNative)
  const balance = loggedIn && mon ? mon.available : null
  const low = exceedsBalance(amount, balance)

  // What the run in flight needs when it ends. The run lives in a hook that keeps the latest options, so refs avoid stale closures.
  const active = useRef<{ token: MarketToken; amount: string } | null>(null)
  const buyRef = useRef<(token: MarketToken) => void>(() => undefined)
  const desktopRef = useRef(desktop)
  desktopRef.current = desktop
  const explorerRef = useRef(explorer)
  explorerRef.current = explorer

  const run = useQuickBuyRun({
    onSettled: (outcome) => {
      const ctx = active.current
      active.current = null
      setBusy(null)
      if (!ctx) return
      const { token, amount: spent } = ctx
      if (outcome.kind === "success") {
        const received = (outcome.outputs.swap as { amountOut?: string | null } | undefined)?.amountOut ?? null
        const got = received ? `${formatAmount(received, { maxDecimals: 4 })} ${token.symbol}` : token.symbol
        const hash = outcome.txHashes[outcome.txHashes.length - 1]
        toast.success({
          title: desktopRef.current ? `Bought ${got} for ${amountLabel(spent)} MON` : `Bought ${got}`,
          line: desktopRef.current ? "Quick buy" : `Paid ${amountLabel(spent)} MON`,
          actions: hash ? [{ label: "View on explorer", href: explorerRef.current.txUrl(hash), external: true }] : [],
          // T-QuickBuy: centred, the link and the short hash on one row, a close icon and the countdown bar. Mobile keeps the card.
          ...(desktopRef.current ? { layout: "stacked" as const, placement: "top-centre" as const, dismissible: true, detail: hash ? shortAddress(hash) : undefined, detailMono: true } : {}),
        })
        return
      }
      const hash = outcome.kind === "pending" ? outcome.txHash : undefined
      toast.error({
        title: outcome.kind === "pending" ? "Quick buy is still confirming" : outcome.kind === "rejected" ? "Quick buy cancelled" : "Quick buy failed",
        line: failureLine(outcome),
        lines: 3,
        actions: [
          ...(hash ? [{ label: "View on explorer", href: explorerRef.current.txUrl(hash), external: true }] : []),
          ...(outcome.kind === "pending" ? [] : [{ label: "Retry", onClick: () => buyRef.current(token) }]),
        ],
      })
    },
  })

  // The quote or the plan failed before any transaction.
  const buildError = run.buildError
  useEffect(() => {
    if (!buildError) return
    const ctx = active.current
    active.current = null
    setBusy(null)
    if (!ctx) return
    toast.error({
      title: "Quick buy failed",
      line: buildErrorLine(buildError.code, buildError.message),
      lines: 3,
      actions: [{ label: "Retry", onClick: () => buyRef.current(ctx.token) }],
    })
  }, [buildError])

  const buy = useCallback(
    (token: MarketToken) => {
      if (!canQuickBuy(token)) return
      if (!loggedIn) {
        openLogin({ reason: "quickBuy" })
        return
      }
      if (active.current) return
      if (!isValidAmount(amount)) return
      if (low) {
        setLowFor(token.address)
        return
      }
      active.current = { token, amount }
      setBusy(token.address)
      void run.start({ token: token.address, amount: normaliseAmount(amount) })
    },
    [amount, loggedIn, low, run]
  )
  buyRef.current = buy

  const openLow = useCallback((token: MarketToken) => setLowFor(token.address), [])
  const closeLow = useCallback(() => setLowFor(null), [])

  return { amount, setAmount, loggedIn, balance, low, busy, buy, amountOpen, setAmountOpen, lowFor, openLow, closeLow }
}

// ---------------------------------------------------------------------------------------------------------------
// The toolbar chip
// ---------------------------------------------------------------------------------------------------------------
/** "Quick buy" and the amount chip. Desktop toolbar: the chip opens the amount popover. */
export function QuickBuyBar() {
  const qb = useQuickBuy()
  return (
    <Popover open={qb.amountOpen} onOpenChange={qb.setAmountOpen}>
      <PopoverAnchor asChild>
        <div className="flex h-10 flex-none items-center gap-2 rounded-fu-pill bg-fu-chip-faint pl-3 pr-1.5">
          <IconLightning size={20} />
          <span className="text-fu-14 font-semibold text-fu-text">Quick buy</span>
          <PopoverTrigger asChild>
            <button
              type="button"
              aria-label={`Change quick buy amount, ${amountLabel(qb.amount)} MON`}
              aria-haspopup="dialog"
              aria-expanded={qb.amountOpen}
              className="flex h-7 items-center gap-2 rounded-fu-pill bg-fu-chip pl-1 pr-3 text-fu-14 font-semibold text-fu-text hover:bg-fu-hover aria-expanded:bg-fu-hover"
            >
              <TokenIcon src={MON_LOGO} symbol="MON" size={20} />
              {amountLabel(qb.amount)}
              <span className="font-medium text-fu-text-2">MON</span>
            </button>
          </PopoverTrigger>
        </div>
      </PopoverAnchor>
      <PopoverContent
        width={320}
        padding={16}
        align="end"
        sideOffset={8}
        elevation="pop"
        className="bg-fu-panel"
        aria-label="Quick buy amount"
        // The amount field takes the focus (its `autoFocus`), not the close button.
        onOpenAutoFocus={(e) => e.preventDefault()}
      >
        <AmountForm layout="desktop" onClose={() => qb.setAmountOpen(false)} header={<AmountPopoverHeader onClose={() => qb.setAmountOpen(false)} />} />
      </PopoverContent>
    </Popover>
  )
}

/** Mobile quick buy bar: opens the amount sheet. */
export function QuickBuyBarMobile() {
  const qb = useQuickBuy()
  return (
    <button
      type="button"
      onClick={() => qb.setAmountOpen(true)}
      aria-label={`Quick buy amount, ${amountLabel(qb.amount)} MON`}
      aria-haspopup="dialog"
      className="flex h-11 flex-none items-center gap-2 rounded-fu-pill bg-fu-chip pl-3 pr-4 text-fu-15 font-semibold text-fu-text hover:bg-fu-hover"
    >
      <IconLightning size={18} />
      <span>Quick buy</span>
      <TokenIcon src={MON_LOGO} symbol="MON" size={20} />
      <span>{amountLabel(qb.amount)} MON</span>
    </button>
  )
}

// ---------------------------------------------------------------------------------------------------------------
// The amount form (popover and sheet share it)
// ---------------------------------------------------------------------------------------------------------------
function SummaryRow({ label, value, layout }: { label: string; value: string; layout: "desktop" | "mobile" }) {
  return (
    <div className={cn("flex items-center justify-between", layout === "desktop" ? "h-7 text-fu-13" : "h-8 text-fu-14")}>
      <span className="text-fu-text-2">{label}</span>
      <span className="font-semibold text-fu-text">{value}</span>
    </div>
  )
}

function balanceText(balance: string | null): string {
  return balance === null ? MISSING : `${formatFixed(balance, 2)} MON`
}

/**
 * The amount field, the helper line, the presets and the rows. The amount saves as the user types. An empty or zero field does not
 * save: the chip keeps the last good amount. The sheet adds a "Done" button around it.
 */
export function AmountForm({ layout, onClose, header }: { layout: "desktop" | "mobile"; onClose: () => void; header?: ReactNode }) {
  const qb = useQuickBuy()
  const monUsd = useMonUsd().data
  const [text, setText] = useState(qb.amount)
  const valid = isValidAmount(text)
  const over = valid && exceedsBalance(text, qb.balance)

  const change = (raw: string) => {
    const cleaned = cleanAmountText(raw)
    setText(cleaned)
    if (isValidAmount(cleaned)) qb.setAmount(normaliseAmount(cleaned))
  }
  const choose = (preset: string) => {
    setText(preset)
    qb.setAmount(preset)
  }

  const usd = perBuyUsd(text, monUsd)
  const helper = !valid
    ? "Enter amount above 0"
    : over && qb.balance
      ? `More than your ${formatFixed(qb.balance, 2)} MON balance. Quick buy will show Low balance.`
      : usd
        ? `≈ ${usd} per buy`
        : ""

  const desktop = layout === "desktop"
  return (
    <div className={cn("flex flex-col", desktop ? "gap-3" : "gap-2")}>
      {header}
      {desktop ? (
        <label className="fu-well flex h-14 cursor-text items-center gap-2 rounded-fu-block bg-fu-chip pl-4 pr-2">
          <input
            type="text"
            inputMode="decimal"
            autoComplete="off"
            data-no-ring=""
            value={text}
            onChange={(e) => change(e.target.value)}
            autoFocus
            placeholder="0"
            aria-label="Quick buy amount in MON"
            aria-describedby="qb-amount-help"
            className="h-[52px] min-w-0 flex-1 border-0 bg-transparent p-0 text-fu-24 font-bold text-fu-text outline-none"
          />
          <span className="flex h-9 flex-none items-center gap-2 rounded-fu-pill bg-fu-hover pl-1.5 pr-3 text-fu-14 font-bold text-fu-text">
            <TokenIcon src={MON_LOGO} symbol="MON" size={24} />
            MON
          </span>
        </label>
      ) : (
        <div className="fu-well flex flex-col rounded-fu-block bg-fu-chip px-4 pb-3 pt-2">
          <div className="flex h-14 items-center gap-2">
            <input
              type="text"
              inputMode="decimal"
              autoComplete="off"
              data-no-ring=""
              value={text}
              onChange={(e) => change(e.target.value)}
              // The field takes the focus when the sheet opens: the well shows its focus ring (board default state) and the system keyboard
              // comes up. The sheet (vaul) lifts itself above the keyboard, so "Done" stays in reach.
              autoFocus
              placeholder="0"
              aria-label="Quick buy amount in MON"
              aria-describedby="qb-amount-help"
              className="h-14 min-w-0 flex-1 border-0 bg-transparent p-0 text-fu-36 font-bold text-fu-text outline-none"
            />
            <span className="flex h-11 flex-none items-center gap-2 rounded-fu-pill bg-fu-hover pl-2 pr-3 text-fu-16 font-bold text-fu-text">
              <TokenIcon src={MON_LOGO} symbol="MON" size={28} />
              MON
            </span>
          </div>
          <p id="qb-amount-help" role="status" className="m-0 min-h-5 text-fu-14 text-fu-text-2">
            {helper}
          </p>
        </div>
      )}
      {desktop && (
        <p id="qb-amount-help" role="status" className="m-0 -mt-1 min-h-5 text-fu-13 leading-5 text-fu-text-2">
          {helper}
        </p>
      )}
      <div role="group" aria-label="Amount presets" className="flex gap-2">
        {QUICK_BUY_PRESETS.map((p) => {
          const on = valid && cmpDec(normaliseAmount(text), p) === 0
          return (
            <button
              key={p}
              type="button"
              aria-pressed={on}
              aria-label={`${p} MON`}
              onClick={() => choose(p)}
              className={cn(
                "flex-1 rounded-fu-pill border-0 bg-fu-chip font-semibold hover:bg-fu-hover",
                desktop ? "h-8 text-fu-13" : "h-11 text-fu-15",
                on ? "text-fu-text shadow-fu-ring-well" : "text-fu-text-2"
              )}
            >
              {p}
            </button>
          )
        })}
      </div>
      <div className="flex flex-col">
        {qb.loggedIn && <SummaryRow label="Balance" value={balanceText(qb.balance)} layout={layout} />}
        <SummaryRow label="Slippage" value={SLIPPAGE_TEXT} layout={layout} />
        <SummaryRow label="Max price impact" value={IMPACT_TEXT} layout={layout} />
      </div>
      {!desktop && (
        <Button variant="primary" size="2xl" fullWidth disabled={!valid} onClick={onClose}>
          Done
        </Button>
      )}
    </div>
  )
}

/** The popover header of the desktop form: title and close. Used by the popover only. */
export function AmountPopoverHeader({ onClose }: { onClose: () => void }) {
  return (
    <div className="flex h-8 items-center justify-between">
      <span className="text-fu-16 font-bold leading-6 text-fu-text">Quick buy amount</span>
      <IconButton aria-label="Close" size={32} tone="ghost" className="bg-fu-chip hover:bg-fu-hover" onClick={onClose}>
        <IconClose size={18} />
      </IconButton>
    </div>
  )
}

/** Mobile amount sheet. */
export function AmountSheet() {
  const qb = useQuickBuy()
  return (
    <Sheet open={qb.amountOpen} onOpenChange={qb.setAmountOpen} title="Quick buy amount">
      <AmountForm layout="mobile" onClose={() => qb.setAmountOpen(false)} />
    </Sheet>
  )
}

// ---------------------------------------------------------------------------------------------------------------
// "Not enough MON"
// ---------------------------------------------------------------------------------------------------------------
function deposit(qb: QuickBuyApi): void {
  qb.closeLow()
  openDeposit({})
}

function changeAmount(qb: QuickBuyApi): void {
  qb.closeLow()
  qb.setAmountOpen(true)
}

function NotEnoughRows({ layout }: { layout: "desktop" | "mobile" }) {
  const qb = useQuickBuy()
  return (
    <div className="flex flex-col">
      <SummaryRow label="Quick buy" value={`${amountLabel(qb.amount)} MON`} layout={layout} />
      <SummaryRow label="Balance" value={balanceText(qb.balance)} layout={layout} />
    </div>
  )
}

/** The popover under a row (desktop). */
export function NotEnoughMonPopoverBody() {
  const qb = useQuickBuy()
  return (
    <div className="flex flex-col gap-3">
      <div className="flex h-8 items-center justify-between">
        <span className="text-fu-16 font-bold leading-6 text-fu-text">Not enough MON</span>
        <IconButton aria-label="Close" size={32} tone="ghost" className="bg-fu-chip hover:bg-fu-hover" onClick={qb.closeLow}>
          <IconClose size={18} />
        </IconButton>
      </div>
      <NotEnoughRows layout="desktop" />
      <div className="flex gap-2">
        <Button variant="primary" size="md" className="flex-1 px-0" onClick={() => deposit(qb)}>
          Deposit
        </Button>
        <Button variant="secondary" size="md" className="flex-1 px-0" onClick={() => changeAmount(qb)}>
          Change amount
        </Button>
      </div>
    </div>
  )
}

/** The sheet (mobile). */
export function NotEnoughMonSheet() {
  const qb = useQuickBuy()
  return (
    <Sheet open={qb.lowFor !== null} onOpenChange={(open) => !open && qb.closeLow()} title="Not enough MON">
      <NotEnoughRows layout="mobile" />
      <Button variant="primary" size="2xl" fullWidth onClick={() => deposit(qb)}>
        Deposit
      </Button>
      <Button variant="secondary" size="2xl" fullWidth className="font-bold" onClick={() => changeAmount(qb)}>
        Change amount
      </Button>
    </Sheet>
  )
}

// ---------------------------------------------------------------------------------------------------------------
// The row button
// ---------------------------------------------------------------------------------------------------------------
const CHIP_BASE = "flex h-8 flex-none items-center justify-center gap-1 whitespace-nowrap rounded-fu-pill border-0 text-fu-13 font-semibold"

/**
 * The quick buy button of a row. States: "Buy" (logged out it opens Log in), "Buying" with a spinner, "Low balance" (it opens the
 * "Not enough MON" popover or sheet). MON and WMON have no button. `layout` desktop is a chip, mobile is a 44px circle with the glyph.
 */
export function QuickBuyButton({ token, layout }: { token: MarketToken; layout: "desktop" | "mobile" }) {
  const qb = useQuickBuy()
  if (!canQuickBuy(token)) return layout === "mobile" ? <span className="h-11 w-11 flex-none" /> : null
  const buying = qb.busy === token.address
  const other = qb.busy !== null && !buying
  const label = `${amountLabel(qb.amount)} MON`

  if (buying) {
    return layout === "desktop" ? (
      <button type="button" aria-disabled="true" aria-busy="true" aria-label={`Buying ${token.symbol}`} className={cn(CHIP_BASE, "cursor-progress bg-fu-hover pl-3 pr-4 text-fu-text")}>
        <Spinner size={14} ring="var(--radio-ring)" />
        Buying
      </button>
    ) : (
      <button
        type="button"
        aria-disabled="true"
        aria-busy="true"
        aria-label={`Buying ${token.symbol}`}
        className="flex h-11 w-11 flex-none cursor-progress items-center justify-center rounded-fu-round border-0 bg-fu-hover"
      >
        <Spinner size={20} ring="var(--radio-ring)" />
      </button>
    )
  }

  if (qb.loggedIn && qb.low) {
    return layout === "desktop" ? (
      <Popover open={qb.lowFor === token.address} onOpenChange={(open) => (open ? qb.openLow(token) : qb.closeLow())}>
        <PopoverTrigger asChild>
          <button
            type="button"
            aria-label={`Quick buy ${token.symbol} unavailable, low balance`}
            className={cn(CHIP_BASE, "bg-fu-chip px-3 text-fu-text-2 hover:bg-fu-hover")}
          >
            Low balance
          </button>
        </PopoverTrigger>
        <PopoverContent width={320} padding={16} align="end" sideOffset={8} elevation="pop" className="bg-fu-panel" aria-label="Not enough MON">
          <NotEnoughMonPopoverBody />
        </PopoverContent>
      </Popover>
    ) : (
      <button
        type="button"
        onClick={() => qb.openLow(token)}
        aria-haspopup="dialog"
        aria-label={`Quick buy ${token.symbol} unavailable, low balance`}
        className="flex h-11 w-11 flex-none items-center justify-center rounded-fu-round border-0 bg-fu-chip"
      >
        <IconLightning size={20} color="var(--text-2)" />
      </button>
    )
  }

  const ariaLabel = qb.loggedIn ? `Quick buy ${token.symbol} with ${label}` : `Log in to quick buy ${token.symbol}`
  return layout === "desktop" ? (
    <button
      type="button"
      aria-label={ariaLabel}
      aria-disabled={other || undefined}
      onClick={() => qb.buy(token)}
      className={cn(CHIP_BASE, "bg-fu-chip pl-3 pr-4 text-fu-text hover:bg-fu-hover")}
    >
      <IconLightning size={16} />
      Buy
    </button>
  ) : (
    <button
      type="button"
      aria-label={ariaLabel}
      aria-disabled={other || undefined}
      onClick={() => qb.buy(token)}
      className="flex h-11 w-11 flex-none items-center justify-center rounded-fu-round border-0 bg-fu-chip hover:bg-fu-hover"
    >
      <IconLightning size={20} />
    </button>
  )
}

/** "Low balance: 2,480.00 MON available" under the mobile quick buy bar. */
export function LowBalanceStatus() {
  const qb = useQuickBuy()
  if (!qb.loggedIn || !qb.low) return null
  return (
    <div role="status" className="mt-2 flex h-5 flex-none items-center gap-2 text-fu-13 leading-5 text-fu-text-2">
      <IconInfo size={16} />
      Low balance: {balanceText(qb.balance)} available
    </div>
  )
}
