"use client"

/**
 * The Pro order ticket: market and limit, Buy and Sell, desktop and mobile. `useTicket` holds the logic.
 * Boards: T-Buy-1-Ready, T-Sell-Ready, T-Limit-1-Form, N-Limit-Sell, TM-Buy-Submitting, TM-Limit and the catalogue cards.
 */
import * as React from "react"

import { cn } from "@/fusion/lib/cn"
import {
  Button,
  IconArrowDown,
  IconArrowUp,
  LinkButton,
  Segmented,
  Tabs,
  TokenChip,
} from "@/fusion/ui"
import { IconWarning } from "@/fusion/ui"

import type { PairRef } from "@/fusion/data"
import {
  BalanceSkeleton,
  DepositLink,
  DesktopDetails,
  DetailsSkeleton,
  HintLine,
  LimitRows,
  LoadingRows,
  MiniChip,
  PayAmountField,
  PlacingStrip,
  PrimaryAction,
  ReceiveText,
  SlippageGear,
  StepsBlock,
  TicketTokenChip,
  ViewSwitch,
  formatNeed,
} from "./parts"
import { useTicket, type TicketLayout, type TicketModel } from "./useTicket"
import { RouteBar } from "./parts"

// Crash card ------------------------------------------------------------------------------------------------------------

/** Replaces the ticket after a render error. It never shows error details. */
export function CrashCard({ layout, onRetry }: { layout: TicketLayout; onRetry: () => void }) {
  const mobile = layout === "mobile"
  // Sizes from N-Order-States-More (desktop: title 16, line 13) and N-Order-States-Mobile (title 18, line 15).
  return (
    <section
      aria-label="Order"
      className={cn("flex flex-col gap-2 rounded-fu-panel bg-fu-panel", mobile ? "min-h-[356px] p-4" : "h-[556px] flex-none px-4 py-3")}
    >
      <div role="alert" className="flex min-h-0 flex-1 flex-col items-center justify-center gap-2 px-2 text-center">
        <span aria-hidden="true" className="flex h-12 w-12 items-center justify-center rounded-fu-round text-fu-text">
          <IconWarning size={22} />
        </span>
        <h2 className={cn("m-0 mt-1 font-bold text-fu-text", mobile ? "text-fu-18 leading-6" : "text-fu-16 leading-[22px]")}>The order form hit a problem</h2>
        <p className={cn("m-0 text-fu-text-2", mobile ? "text-fu-15 leading-5" : "text-fu-13 leading-[18px]")}>Your funds are safe. Reload the form to keep trading.</p>
      </div>
      <Button variant="primary" size={mobile ? "3xl" : "xl"} fullWidth onClick={onRetry}>
        Try again
      </Button>
      <Button variant="secondary" size={mobile ? "lg" : "md"} fullWidth onClick={() => window.location.reload()}>
        Reload page
      </Button>
    </section>
  )
}

interface BoundaryProps {
  layout: TicketLayout
  children: React.ReactNode
}
export class TicketBoundary extends React.Component<BoundaryProps, { crashed: boolean }> {
  state = { crashed: false }
  static getDerivedStateFromError() {
    return { crashed: true }
  }
  componentDidCatch(error: unknown) {
    // The card shows no detail. The console keeps it for a developer.
    // eslint-disable-next-line no-console
    console.error("Order form crashed", error)
  }
  render() {
    if (this.state.crashed) return <CrashCard layout={this.props.layout} onRetry={() => this.setState({ crashed: false })} />
    return this.props.children
  }
}

// Shared bits -------------------------------------------------------------------------------------------------------------------

function balanceString(m: TicketModel): string | undefined {
  if (!m.loggedIn || m.payBalance === null) return undefined
  return `${m.payBalanceText} ${m.pay.symbol}`
}

function lockClass(locked: boolean): string {
  return locked ? "pointer-events-none opacity-55" : ""
}

const SIDE_OPTIONS_DESKTOP = [
  { value: "buy", label: "Buy", tone: "up", icon: <IconArrowUp size={14} /> },
  { value: "sell", label: "Sell", tone: "down", icon: <IconArrowDown size={14} /> },
] as const

/** The Lite button, the Market/Limit tabs and the gear. */
function DesktopHeader({ m }: { m: TicketModel }) {
  return (
    <div className="flex h-8 flex-none items-center justify-between gap-1">
      {/* Limit placing keeps the tabs at full opacity (T-Limit-2-Processing); `inert` still blocks input. Market fades them (T-Buy-3-Submitting). */}
      <div className="flex-none" inert={m.locked || undefined}>
        <ViewSwitch m={m} to="lite" disabled={m.locked && !m.isLimit} />
      </div>
      {m.limitOn ? (
        <div className="flex-none" inert={m.locked || undefined}>
          <Tabs
            aria-label="Order type"
            size={32}
            value={m.orderType}
            onValueChange={(v) => m.setOrderType(v)}
            items={[
              { value: "market", label: "Market" },
              { value: "limit", label: "Limit" },
            ]}
          />
        </div>
      ) : (
        <span aria-hidden="true" />
      )}
      {/* 56 px are left beside the tabs: the 24 px gear leaves 32 for the value, so "0.5%" fits and a long custom value truncates. */}
      <div className="flex min-w-0 items-center">
        <SlippageGear m={m} size={24} withValue={!m.isLimit} />
      </div>
    </div>
  )
}

// Desktop ----------------------------------------------------------------------------------------------------------------------

/**
 * Limit: your price, under the two token boxes (the Jupiter and Raydium order). "Buy CHOG at" the rate "WMON per CHOG", the market rate
 * and Market / −1% / −5% / −10% (Sell: +). With no pool for the two tokens the rate is the dash and the main button says "Use Market".
 */
function LimitPriceBox({ m, mobile }: { m: TicketModel; mobile?: boolean }) {
  const unavailable = m.state.kind === "limitUnavailable"
  const loading = m.state.kind === "limitFindingMarket"
  const fillsNow = m.limitNote !== null && m.limitNote.includes("fills now")
  const note = unavailable
    ? `No pool for ${m.baseSymbol} / ${m.quoteSymbol}`
    : fillsNow
      ? m.limitNote
      : m.marketRateText
        ? `Market ${m.marketRateText}`
        : m.limitNote
  return (
    <div
      className={cn(
        // The right padding matches the pay and receive wells (mobile 10 px, desktop 16 px): the quick prices end where the token chips end.
        "fu-well flex flex-none flex-col rounded-fu-block bg-fu-chip pl-4",
        mobile ? "mt-2 gap-1 py-2.5 pr-2.5" : "gap-0.5 py-2.5 pr-4",
        loading && "opacity-55",
        m.locked && "pointer-events-none",
      )}
      inert={m.locked || undefined}
    >
      {/* Desktop is narrow: the note sits beside the label, and the quick prices take their own row. */}
      <div className={cn("flex items-center justify-between gap-2 text-fu-13 leading-4 text-fu-text-2", mobile && "pr-1.5")}>
        <label htmlFor="limit-rate">
          {m.side === "buy" ? "Buy" : "Sell"} {m.baseSymbol} at
        </label>
        {mobile ? null : <span className="min-w-0 truncate">{note}</span>}
      </div>
      <div className="flex h-9 items-center gap-2">
        <input
          id="limit-rate"
          type="text"
          inputMode="decimal"
          autoComplete="off"
          data-no-ring=""
          placeholder="0"
          disabled={unavailable || m.locked}
          value={unavailable ? "–" : m.rateText}
          onChange={(e) => m.setRate(e.target.value.replace(/[^\d.]/g, ""))}
          onBlur={m.commitRate}
          className={cn(
            "h-9 min-w-0 flex-1 border-0 bg-transparent p-0 font-bold tabular-nums text-fu-text outline-none placeholder:text-fu-text-2 disabled:text-fu-text-2",
            mobile ? "text-fu-24" : "text-fu-20",
          )}
        />
        <span className={cn("flex-none whitespace-nowrap text-fu-14 font-bold text-fu-text-2", mobile && "pr-1.5")}>
          {m.quoteSymbol} per {m.baseSymbol}
        </span>
      </div>
      <div className={cn("flex h-7 items-center gap-2 text-fu-13 text-fu-text-2", mobile ? "justify-between" : "justify-end", !mobile && unavailable && "hidden")}>
        {mobile ? <span className="min-w-0 truncate">{note}</span> : null}
        {unavailable ? null : (
          <div role="group" aria-label="Quick price" className="flex flex-none gap-1.5">
            {m.ratePresets.map((p) => {
              const on = p.value !== null && p.value === m.rateText
              return (
                <button
                  key={p.label}
                  type="button"
                  aria-pressed={on}
                  disabled={p.value === null || m.locked || loading}
                  onClick={() => p.value && m.setRate(p.value)}
                  className={cn(
                    "relative h-7 rounded-fu-pill border-0 px-2.5 text-fu-12 font-semibold before:absolute before:inset-x-0 before:-inset-y-2 before:content-[''] disabled:opacity-40",
                    on ? "bg-fu-text text-fu-ground" : "bg-fu-hover text-fu-text-2 enabled:hover:text-fu-text",
                  )}
                >
                  {p.label}
                </button>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}

/** Limit: the arrow between "You pay" and "You receive". It turns the order round (Buy to Sell) on the same pair, as on Raydium. */
function FlipButton({ m, small }: { m: TicketModel; small?: boolean }) {
  return (
    <div className="relative z-[1] h-0 flex-none">
      <button
        type="button"
        aria-label={m.side === "buy" ? `Sell ${m.baseSymbol} instead` : `Buy ${m.baseSymbol} instead`}
        onClick={m.flipSide}
        disabled={m.locked}
        className={cn(
          "absolute left-1/2 top-1/2 flex -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-fu-round border-solid border-fu-panel bg-fu-hover p-0 text-fu-text enabled:hover:bg-fu-press disabled:opacity-40",
          small ? "h-8 w-8 border-[3px]" : "h-10 w-10 border-4",
        )}
      >
        <IconArrowDown size={small ? 14 : 16} />
      </button>
    </div>
  )
}

function IconInfoSmall() {
  return <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="flex-none"><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8h.01" /></svg>
}

function ReceiveWellDesktop({ m }: { m: TicketModel }) {
  const quoting = m.receiveQuoting
  return (
    <div className="flex h-[76px] flex-col rounded-fu-block bg-fu-chip px-4 pb-3 pt-2">
      <div className="flex h-5 items-center text-fu-13 text-fu-text-2">{m.state.receiveLabel}</div>
      <div className="flex h-9 items-center justify-between gap-2">
        <ReceiveText value={m.receiveValue} quoting={quoting} className="text-fu-24" />
        <TicketTokenChip token={m.receive} plain={m.pairLoading} onClick={() => m.chooseToken("receive")} aria-label={`Choose ${m.receive.symbol}`} />
      </div>
    </div>
  )
}

function DesktopPro({ m, className }: { m: TicketModel; className?: string }) {
  const s = m.state
  const sell = m.side === "sell"
  // Both boxes pick any token: the base box opens that token's pair (the pair list is deprecated).
  return (
    <section
      aria-label="Order"
      aria-busy={m.locked || undefined}
      className={cn("flex h-[556px] flex-none flex-col gap-2 rounded-fu-panel bg-fu-panel p-4", className)}
    >
      <DesktopHeader m={m} />
      {/* Limit has no Buy / Sell: the two boxes say which way you trade, and the arrow between them turns the order round. */}
      <div className={cn("flex-none", m.isLimit && "hidden")} inert={m.locked || undefined}>
        <Segmented
          aria-label="Side"
          size="md"
          stretch
          value={m.side}
          disabled={m.locked && !m.isLimit}
          onValueChange={(v) => m.setSide(v)}
          options={SIDE_OPTIONS_DESKTOP as never}
        />
      </div>
      <div className={cn("flex flex-none flex-col gap-1", m.isLimit ? undefined : lockClass(m.locked))} aria-disabled={m.locked || undefined} inert={m.locked || undefined}>
        <PayAmountField
          size="sm"
          className="bg-fu-chip"
          label="You pay"
          id="pay-amount"
          placeholder="0"
          value={m.amount}
          onValueChange={m.setAmount}
          maxDecimals={m.pay.decimals}
          balance={m.balanceLoading ? <BalanceSkeleton /> : balanceString(m)}
          balanceLabel={`Use full balance, ${balanceString(m) ?? ""}`}
          onBalanceClick={() => m.onShortcut("max")}
          token={
            <TicketTokenChip token={m.pay} onClick={() => m.chooseToken("pay")} aria-label={`Choose ${m.pay.symbol}`} />
          }
          shortcuts="percent"
          onShortcut={m.onShortcut}
          chipsOff={m.chipsOff}
          locked={(m.locked && !m.isLimit) || m.pairLoading}
        />
        {m.keptMon ? <HintLine className="px-1 text-fu-text-2">0.01 MON kept for network fees</HintLine> : null}
        {m.isLimit ? <FlipButton m={m} small /> : null}
        {sell ? (
          <SellReceiveWell m={m} />
        ) : (
          <ReceiveWellDesktop m={m} />
        )}
      </div>
      {m.isLimit ? <LimitPriceBox m={m} /> : null}
      {m.isLimit ? <LimitRows m={m} /> : <DesktopDetails m={m} />}
      <div className="min-h-0 flex-1" />
      {m.isLimit && s.kind === "submitting" ? (
        <PlacingStrip />
      ) : m.steps !== null || s.kind === "submitting" ? (
        <StepsBlock steps={m.steps} size="pro" />
      ) : s.kind === "crash" ? null : (
        <div className="flex flex-none flex-col gap-2">
          <PrimaryAction m={m} size="xl" />
          {s.secondary === "reload" ? (
            <Button variant="secondary" size="md" fullWidth onClick={() => window.location.reload()}>
              Reload page
            </Button>
          ) : null}
        </div>
      )}
    </section>
  )
}

/** Sell: the receive token is chosen. */
function SellReceiveWell({ m }: { m: TicketModel }) {
  const quoting = m.receiveQuoting
  const unwrap = m.pairKind === "unwrap"
  return (
    <div className="flex h-[76px] flex-col rounded-fu-block bg-fu-chip px-4 pb-3 pt-2">
      <div className="flex h-5 items-center text-fu-13 text-fu-text-2">{m.state.receiveLabel}</div>
      <div className="flex h-9 items-center justify-between gap-2">
        <ReceiveText value={m.receiveValue} quoting={quoting} className="text-fu-24" />
        <TokenChip
          symbol={m.chosenReceive.symbol}
          src={m.chosenReceive.logoUrl}
          size="sm"
          tone="chip"
          onClick={() => m.chooseToken("receive")}
          aria-label={`Choose ${m.chosenReceive.symbol}`}
        />
      </div>
      {unwrap ? null : null}
    </div>
  )
}

// Mobile -------------------------------------------------------------------------------------------------------------------------

function MobilePro({ m, className }: { m: TicketModel; className?: string }) {
  const s = m.state
  const sell = m.side === "sell"
  // Both boxes pick any token: the base box opens that token's pair (the pair list is deprecated).
  const quoting = m.receiveQuoting
  const tabsOff = m.locked
  return (
    <section aria-label="Order" aria-busy={m.locked || undefined} className={cn("flex flex-1 flex-col", className)}>
      <div className={cn("mt-2 flex h-10 flex-none gap-2", tabsOff && "pointer-events-none opacity-55")} aria-disabled={tabsOff || undefined}>
        {/* Limit has no Buy / Sell: the two boxes say which way you trade, and the arrow between them turns the order round. */}
        <Segmented
          aria-label="Side"
          size="mobile-sm"
          stretch
          className={cn("w-[168px] flex-none", m.isLimit && "hidden")}
          value={m.side}
          disabled={tabsOff}
          onValueChange={(v) => m.setSide(v)}
          options={[
            { value: "buy", label: "Buy", tone: "up" },
            { value: "sell", label: "Sell", tone: "down" },
          ]}
        />
        {m.limitOn ? (
          <Segmented
            aria-label="Order type"
            size="mobile-sm"
            stretch
            className="flex-1"
            value={m.orderType}
            disabled={tabsOff}
            onValueChange={(v) => m.setOrderType(v)}
            options={[
              { value: "market", label: "Market" },
              { value: "limit", label: "Limit" },
            ]}
          />
        ) : null}
      </div>
      <div className={cn("mt-2 flex flex-col", lockClass(m.locked))} aria-disabled={m.locked || undefined}>
        <PayAmountField
          size="compact"
          className="bg-fu-chip"
          label="You pay"
          id="pay-amount"
          value={m.amount}
          onValueChange={m.setAmount}
          maxDecimals={m.pay.decimals}
          shortcuts="half-max"
          onShortcut={m.onShortcut}
          chipsOff={m.chipsOff}
          locked={m.locked || m.pairLoading}
          token={<MiniChip token={m.pay} label={`Pay token, ${m.pay.symbol}`} disabled={m.locked} onClick={() => m.chooseToken("pay")} />}
        />
        <div className="relative mt-1 flex h-5 flex-none items-center justify-between text-fu-13 text-fu-text-2">
          {m.isLimit ? (
            <div className="absolute inset-x-0 top-1/2">
              <FlipButton m={m} />
            </div>
          ) : null}
          {s.need ? (
            <span className="flex items-center gap-1.5 font-semibold text-fu-text">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8h.01" /></svg>
              You need {formatNeed(s.need)} {m.pay.symbol} more
            </span>
          ) : m.keptMon ? (
            <span className="flex items-center gap-1.5">
              <IconInfoSmall />
              0.01 MON kept for network fees
            </span>
          ) : m.balanceLoading ? (
            <BalanceSkeleton w={128} />
          ) : balanceString(m) ? (
            <button
              type="button"
              aria-label={`Use max balance, Balance ${balanceString(m)}`}
              onClick={() => m.onShortcut("max")}
              disabled={m.locked}
              className="-my-3 flex h-11 items-center border-0 bg-transparent p-0 text-fu-13 text-fu-text-2"
            >
              Balance {balanceString(m)}
            </button>
          ) : (
            <span />
          )}
          {!m.isLimit ? (
            <button
              type="button"
              onClick={() => m.openSlippage("icon")}
              className="-my-3 flex h-11 items-center border-0 bg-transparent p-0 text-fu-13 text-fu-text-2 underline underline-offset-[3px]"
            >
              Slippage {m.slippageText}%
            </button>
          ) : null}
        </div>
        <div className="mt-1 flex h-14 flex-none items-center justify-between gap-2 rounded-fu-block bg-fu-chip pl-4 pr-2.5">
          <div className="flex min-w-0 flex-col">
            <span className="text-fu-13 leading-4 text-fu-text-2">{s.receiveLabel}</span>
            <ReceiveText value={m.receiveValue} quoting={quoting} className="text-fu-20 leading-6" prefix={m.receiveValue && m.receiveValue !== "–" && m.pairKind === "swap" ? "≈ " : undefined} />
          </div>
          <MiniChip
            token={sell ? m.chosenReceive : m.receive}
            label={`Receive token, ${m.receive.symbol}`}
            disabled={m.locked}
            onClick={() => m.chooseToken("receive")}
          />
        </div>
      </div>
      {m.isLimit ? <LimitPriceBox m={m} mobile /> : null}
      {m.isLimit ? <MobileLimitFoot m={m} /> : <MobileMarketDetails m={m} />}
      {/* The button sits at the bottom of the card, 8 px under the last row at least (N-Order-States-Mobile, N-Trade-EmptyWallet-Mobile). */}
      <div aria-hidden="true" className="min-h-2 flex-1" />
      <div className="flex-none">
        {m.isLimit && s.kind === "submitting" ? (
          <PlacingStrip mobile />
        ) : m.steps !== null || s.kind === "submitting" ? (
          <StepsBlock steps={m.steps} size="mobile" />
        ) : (
          <div className="flex flex-col gap-2">
            <PrimaryAction m={m} size="3xl" />
            {s.secondary === "reload" ? (
              <Button variant="secondary" size="xl" fullWidth onClick={() => window.location.reload()}>
                Reload page
              </Button>
            ) : null}
          </div>
        )}
      </div>
    </section>
  )
}

function MobileLimitFoot({ m }: { m: TicketModel }) {
  const s = m.state
  if (s.kind === "limitBelowMin") {
    return <p className="m-0 mt-2 flex-none text-fu-13 leading-5 text-fu-text-2">Limit orders need at least {m.limitMarket?.minSize ?? "[min]"} {m.baseSymbol}</p>
  }
  const dash = s.details === "limitDash"
  return (
    <div className="mt-2 flex h-5 flex-none items-center justify-between gap-2 text-fu-13 text-fu-text-2">
      {s.noMon ? (
        <>
          <span className="flex items-center gap-1.5">
            Fee <b className="font-semibold text-fu-text">{m.feeText}</b> · You have {s.monHave ?? "0.00"} MON
          </span>
          <DepositLink />
        </>
      ) : (
        <>
          <span>
            Expires <b className="font-semibold text-fu-text">{dash ? "–" : "Until cancelled"}</b>
          </span>
          <span>
            Fee <b className="font-semibold text-fu-text">{dash ? "–" : m.feeText}</b>
          </span>
        </>
      )}
    </div>
  )
}

/** The refresh button and the quote age at the right of the last mobile detail row. */
function QuoteAge({ m }: { m: TicketModel }) {
  return (
    <span className="flex items-center gap-1">
      <button type="button" aria-label="Refresh quote" onClick={m.refreshQuote} disabled={m.locked} className="-m-3 flex h-11 w-11 items-center justify-center border-0 bg-transparent p-0 text-fu-text-2">
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 12a8 8 0 11-2.5-5.8M20 4v5h-5" /></svg>
      </button>
      {m.quoteAgeShort}
    </span>
  )
}

function MobileMarketDetails({ m }: { m: TicketModel }) {
  const s = m.state
  if (s.details === "none") {
    if (s.kind === "loadingPair") return <LoadingRows />
    return s.hint ? <p className="m-0 mt-2 flex-none text-fu-13 leading-5 text-fu-text-2">{s.hint}</p> : null
  }
  if (s.details === "skeleton") return <div className="mt-2"><DetailsSkeleton mobile withRoute rows={2} /></div>
  if (s.details === "wrap") {
    return (
      <div className="mt-2 flex h-11 flex-none flex-col justify-between text-fu-13 leading-5 text-fu-text-2">
        <div className="flex h-5 items-center justify-between">
          <span>
            Type <b className="font-semibold text-fu-text">{m.pairKind === "wrap" ? "Wrap, 1:1" : "Unwrap, 1:1"}</b>
          </span>
          <span>
            Fee <b className="font-semibold text-fu-text">{m.feeText}</b>
          </span>
        </div>
        <span>Same value, so there is no route</span>
      </div>
    )
  }
  return (
    <>
      {s.details === "quote" && m.splits.length > 0 ? (
        <div className="mt-2 flex h-7 flex-none flex-col justify-between">
          <RouteBar m={m} mobile />
        </div>
      ) : null}
      <div className="mt-2 flex flex-none flex-col text-fu-13 leading-5 text-fu-text-2">
        <div className="flex h-5 items-center justify-between">
          {s.details === "fee" ? (
            <span />
          ) : (
            <span>
              Min. received <b className="font-semibold text-fu-text">{m.minReceived}</b>
            </span>
          )}
          <span>
            Fee <b className="font-semibold text-fu-text">{m.feeText}</b>
          </span>
        </div>
        {s.noMon ? (
          <div className="flex h-5 items-center justify-between">
            <span className="flex items-center gap-1.5 font-semibold text-fu-text">
              <IconInfoSmall />
              You have {s.monHave ?? "0.00"} MON
            </span>
            <DepositLink />
          </div>
        ) : null}
        {s.impact !== "none" && m.impactText ? (
          // The warning row takes the place of the "Impact · Rate" line, so the card keeps its height (N-Order-States-Mobile).
          <div className="flex h-5 items-center justify-between">
            <span className="flex min-w-0 items-center gap-1.5 font-bold text-fu-text">
              <IconWarning size={14} className="flex-none" />
              <span className="truncate">{m.impactLabel} {m.impactText}</span>
            </span>
            {s.impact === "block" ? (
              <LinkButton type="button" tone="muted" className="flex-none text-fu-13" onClick={() => m.openSlippage("adjust")}>
                Adjust
              </LinkButton>
            ) : (
              <QuoteAge m={m} />
            )}
          </div>
        ) : (
          <div className="flex h-5 items-center justify-between">
            <span>
              {m.impactText ? (
                <>
                  {m.impactLabelShort} <b className="font-semibold text-fu-text">{m.impactText}</b> ·{" "}
                </>
              ) : null}
              {m.baseRateShort ? (
                <>
                  Rate <b className="font-semibold text-fu-text">{m.baseRateShort}</b>
                </>
              ) : null}
            </span>
            <QuoteAge m={m} />
          </div>
        )}
        {/* Only the note of an estimate above the max adds lines. */}
        {m.impactNote ? <p className="m-0">{m.impactNote}</p> : null}
      </div>
    </>
  )
}

// Entry --------------------------------------------------------------------------------------------------------------------------------

function ProInner({ pair, layout, className }: { pair: PairRef; layout: TicketLayout; className?: string }) {
  const m = useTicket({ pair, layout, mode: "pro" })
  return layout === "desktop" ? <DesktopPro m={m} className={className} /> : <MobilePro m={m} className={className} />
}

/** The Pro order ticket. The Trade section mounts it in the right column (desktop) and in the Trade tab (mobile). */
export function OrderTicket({ pair, layout, className }: { pair: PairRef; layout: TicketLayout; className?: string }) {
  return (
    <TicketBoundary layout={layout}>
      <ProInner pair={pair} layout={layout} className={className} />
    </TicketBoundary>
  )
}
